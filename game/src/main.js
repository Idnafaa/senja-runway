// Senja Runway: golden-hour archipelago flying from a chase camera.
// Thread eight glowing rings above volcanic islands, watch throttle,
// fuel and hull, then set the Senja-01 down on runway 36 before dark.
// Keyboard plus mouse steering, procedural sound, zero assets/network.

import { buildWorld, terrainHeight, onRunway, RUNWAY } from './world.js';
import { drawWorld, wrapAngle } from './render.js';
import { drawAircraft } from './aircraft.js';
import { drawHud } from './hud.js';
import { FlightAudio } from './audio.js';

const stageCanvas = document.getElementById('game');
const g2d = stageCanvas.getContext('2d');
const statusLine = document.getElementById('status');
const queryParams = new URLSearchParams(location.search);
const worldSeed = Number(queryParams.get('seed') || 7);
const shotName = queryParams.get('shot');
const worldData = buildWorld(worldSeed);
const sound = new FlightAudio();

let viewW = 1280;
let viewH = 800;

// Match the backing store to the window, capped for crispness vs cost.
function fitStage() {
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  stageCanvas.width = Math.round(viewW * pixelRatio);
  stageCanvas.height = Math.round(viewH * pixelRatio);
  g2d.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
}
window.addEventListener('resize', fitStage);
fitStage();

// A brand-new sortie: already airborne south of ring 1, nose north.
function newSortieState() {
  return {
    mode: 'title', // title | flying | paused | win | crashed
    phase: 'rings', // rings | landing | landed
    x: 0, y: -60, alt: 330,
    heading: 0, bank: 0, pitch: 0.02,
    speed: 58, vs: 0, throttle: 0.72,
    gear: 0, gearTarget: 0, flaps: 0, flapsTarget: 0, brake: false,
    ringIndex: 0, score: 0, combo: 0, comboTimer: 0,
    fuel: 100, hull: 100, timeLeft: 260, elapsed: 0,
    stall: false, message: '', messageUntil: 0,
    aileron: 0, elevator: 0, rudder: 0,
    landingGrade: '', touchdownVs: 0, endReason: '',
    shake: 0, stallBeepAt: 0,
  };
}
let sortie = newSortieState();
let elapsedClock = 0;

// Centre toast on the HUD plus the screen-reader status line.
function announce(caption, seconds = 2.2) {
  sortie.message = caption;
  sortie.messageUntil = elapsedClock + seconds;
  statusLine.textContent = caption;
}

// Screenshot staging (?shot=title|rings|landing|win, usually &seed=7):
// park the sortie in a photogenic pose and freeze the simulation.
function stageForShot(poseName) {
  sortie = newSortieState();
  if (poseName === 'title') {
    sortie.mode = 'title';
    sortie.y = 60;
    sortie.bank = 0.14;
    sortie.score = 0;
  } else if (poseName === 'rings') {
    sortie.mode = 'flying';
    sortie.x = 292; sortie.y = 1935; sortie.alt = 408;
    sortie.heading = 0.31; sortie.bank = 0.38; sortie.pitch = 0.06;
    sortie.speed = 64; sortie.throttle = 0.8; sortie.vs = 3.8;
    sortie.ringIndex = 3; sortie.score = 2350; sortie.combo = 3;
    sortie.fuel = 82; sortie.timeLeft = 198;
    announce('RING 3 · +750', 30);
  } else if (poseName === 'landing') {
    sortie.mode = 'flying';
    sortie.phase = 'landing';
    sortie.x = -14; sortie.y = 4920; sortie.alt = 132;
    sortie.heading = 0.03; sortie.bank = -0.07; sortie.pitch = -0.055;
    sortie.speed = 36; sortie.throttle = 0.34; sortie.vs = -2.4;
    sortie.gear = 1; sortie.gearTarget = 1; sortie.flaps = 1; sortie.flapsTarget = 1;
    sortie.ringIndex = 8; sortie.score = 6100; sortie.fuel = 46; sortie.timeLeft = 96;
    announce('RUNWAY 36 · GEAR DOWN', 30);
  } else if (poseName === 'win') {
    sortie.mode = 'win';
    sortie.phase = 'landed';
    sortie.x = 2; sortie.y = 5860; sortie.alt = 24;
    sortie.heading = 0.01; sortie.bank = 0; sortie.pitch = 0;
    sortie.speed = 9; sortie.throttle = 0.08; sortie.vs = 0;
    sortie.gear = 1; sortie.gearTarget = 1; sortie.flaps = 1; sortie.flapsTarget = 1;
    sortie.ringIndex = 8; sortie.score = 8940; sortie.fuel = 41; sortie.hull = 96;
    sortie.timeLeft = 74; sortie.elapsed = 186;
    sortie.landingGrade = 'S — BUTTER';
    sortie.touchdownVs = -1.6;
  }
}
if (shotName) stageForShot(shotName);

// ------------------------------------------------------------- controls
const heldKeys = new Set();
const pointer = { x: 0.5, y: 0.5, active: false };

window.addEventListener('keydown', (event) => {
  const keyName = event.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(keyName)) event.preventDefault();
  sound.ensure();
  if (event.repeat) return;
  heldKeys.add(keyName);
  const onMenuScreen = sortie.mode === 'title' || sortie.mode === 'win' || sortie.mode === 'crashed';
  if (keyName === 'enter' && onMenuScreen) {
    beginSortie();
  } else if (keyName === 'r' && sortie.mode !== 'title') {
    beginSortie();
  } else if ((keyName === 'p' || keyName === 'escape') && (sortie.mode === 'flying' || sortie.mode === 'paused')) {
    sortie.mode = sortie.mode === 'paused' ? 'flying' : 'paused';
    sound.click();
  } else if (keyName === 'g' && sortie.mode === 'flying') {
    sortie.gearTarget = sortie.gearTarget > 0.5 ? 0 : 1;
    sound.gearClunk();
    announce(sortie.gearTarget ? 'GEAR DOWN' : 'GEAR UP', 1.4);
  } else if (keyName === 'f' && sortie.mode === 'flying') {
    sortie.flapsTarget = sortie.flapsTarget > 0.5 ? 0 : 1;
    sound.click();
    announce(sortie.flapsTarget ? 'FLAPS DOWN' : 'FLAPS UP', 1.4);
  } else if (keyName === 'm') {
    announce(sound.toggleMute() ? 'SOUND OFF' : 'SOUND ON', 1.2);
  }
});
window.addEventListener('keyup', (event) => heldKeys.delete(event.key.toLowerCase()));
stageCanvas.addEventListener('mousemove', (event) => {
  pointer.x = event.clientX / viewW;
  pointer.y = event.clientY / viewH;
  pointer.active = true;
});
stageCanvas.addEventListener('mousedown', () => {
  sound.ensure();
  if (sortie.mode === 'title' || sortie.mode === 'win' || sortie.mode === 'crashed') beginSortie();
});
stageCanvas.addEventListener('wheel', (event) => {
  event.preventDefault();
  sound.ensure();
  if (sortie.mode === 'flying') {
    sortie.throttle = clampNum(sortie.throttle - Math.sign(event.deltaY) * 0.06, 0, 1);
  }
}, { passive: false });

const clampNum = (value, low, high) => Math.max(low, Math.min(high, value));
const blend = (from, to, amount) => from + (to - from) * amount;

function beginSortie() {
  sortie = newSortieState();
  sortie.mode = 'flying';
  sound.ensure();
  sound.click();
  announce('FLY THE RINGS · LAND BEFORE DARK', 2.6);
}

// Where to go next: the current ring, else the runway threshold.
function nextObjective() {
  const aimPoint = sortie.phase === 'rings'
    ? worldData.rings[sortie.ringIndex]
    : { x: RUNWAY.x, y: RUNWAY.y + 130, alt: 24 };
  if (!aimPoint) return null;
  const deltaX = aimPoint.x - sortie.x;
  const deltaY = aimPoint.y - sortie.y;
  const bearingRad = Math.atan2(deltaX, deltaY);
  return {
    label: sortie.phase === 'rings' ? `RING ${sortie.ringIndex + 1}` : 'RUNWAY 36',
    bearingDeg: ((bearingRad * 180 / Math.PI) % 360 + 360) % 360,
    relDeg: wrapAngle(bearingRad - sortie.heading) * 180 / Math.PI,
    distance: Math.hypot(deltaX, deltaY, aimPoint.alt - sortie.alt),
    target: aimPoint,
  };
}

// -------------------------------------------------------------- physics
function advanceFlight(dt) {
  const s = sortie;
  s.elapsed += dt;
  s.timeLeft -= dt;
  if (s.timeLeft <= 0 && s.phase !== 'landed') {
    return closeSortie(false, 'Darkness fell over the archipelago.');
  }

  // Stick axes from keys; the mouse takes over when keys are neutral.
  let rollDemand = (heldKeys.has('d') || heldKeys.has('arrowright') ? 1 : 0)
    - (heldKeys.has('a') || heldKeys.has('arrowleft') ? 1 : 0);
  let pitchDemand = (heldKeys.has('w') || heldKeys.has('arrowup') ? 1 : 0)
    - (heldKeys.has('s') || heldKeys.has('arrowdown') ? 1 : 0);
  if (pointer.active && rollDemand === 0 && pitchDemand === 0) {
    rollDemand = clampNum((pointer.x - 0.5) * 2.6, -1, 1);
    pitchDemand = clampNum((0.5 - pointer.y) * 2.4, -1, 1);
    if (Math.abs(rollDemand) < 0.08) rollDemand = 0;
    if (Math.abs(pitchDemand) < 0.08) pitchDemand = 0;
  }
  s.rudder = (heldKeys.has('e') ? 1 : 0) - (heldKeys.has('q') ? 1 : 0);
  s.brake = heldKeys.has(' ');
  if (heldKeys.has('shift')) s.throttle = clampNum(s.throttle + dt * 0.55, 0, 1);
  if (heldKeys.has('control')) s.throttle = clampNum(s.throttle - dt * 0.55, 0, 1);
  if (heldKeys.has('+') || heldKeys.has('=')) s.throttle = clampNum(s.throttle + dt * 0.55, 0, 1);
  if (heldKeys.has('-')) s.throttle = clampNum(s.throttle - dt * 0.55, 0, 1);

  s.aileron = blend(s.aileron, rollDemand, dt * 7);
  s.elevator = blend(s.elevator, pitchDemand, dt * 7);
  const bankGoal = rollDemand * 0.92;
  s.bank = blend(s.bank, bankGoal, dt * (rollDemand === 0 ? 1.7 : 3.1));
  const pitchAuthority = clampNum(s.speed / 46, 0.35, 1.15);
  const pitchGoal = pitchDemand * 0.42 * pitchAuthority;
  s.pitch = blend(s.pitch, pitchGoal, dt * 2.6);

  // Stall: too slow and the nose drops, wings rocking, buzzer sounding.
  const stallThreshold = s.flaps > 0.5 ? 23 : 28;
  s.stall = s.speed < stallThreshold && s.phase !== 'landed';
  if (s.stall) {
    s.pitch = blend(s.pitch, -0.34, dt * 1.8);
    s.bank += Math.sin(elapsedClock * 7) * dt * 0.22;
    if (elapsedClock > s.stallBeepAt) {
      sound.stallWarn();
      s.stallBeepAt = elapsedClock + 0.55;
    }
  }

  // Energy bookkeeping: thrust minus drag minus gravity component.
  const dragTotal = 0.0016 * s.speed * s.speed + s.gear * 1.5 + s.flaps * 2.1 + (s.brake ? 4.6 : 0);
  const acceleration = s.throttle * 13.5 - dragTotal - Math.sin(s.pitch) * 8.6;
  s.speed = clampNum(s.speed + acceleration * dt, 0, 96);
  if (s.fuel <= 0) s.throttle = 0;
  s.fuel = Math.max(0, s.fuel - dt * (0.24 + s.throttle * 0.62));

  // Banked turn plus a whisper of rudder yaw.
  const turnRate = Math.tan(s.bank) * 9.81 / Math.max(s.speed, 26) * 1.85 + s.rudder * 0.14;
  s.heading = wrapAngle(s.heading + turnRate * dt);

  const beforeX = s.x;
  const beforeY = s.y;
  s.vs = Math.sin(s.pitch) * s.speed - (s.stall ? 7.5 : 0);
  s.alt += s.vs * dt;
  const groundSpeed = s.speed * Math.cos(s.pitch);
  s.x += Math.sin(s.heading) * groundSpeed * dt;
  s.y += Math.cos(s.heading) * groundSpeed * dt;
  s.gear = blend(s.gear, s.gearTarget, dt * 2.4);
  s.flaps = blend(s.flaps, s.flapsTarget, dt * 2.4);

  // Over-G and overspeed chew through the hull.
  const gLoad = 1 / Math.max(0.35, Math.cos(s.bank)) + Math.abs(s.elevator) * (s.speed / 70);
  if ((gLoad > 3.1 && s.speed > 62) || s.speed > 90) {
    s.hull -= dt * 3.2;
    s.shake = Math.max(s.shake, 0.35);
    if (s.hull <= 0) return closeSortie(false, 'The airframe gave up under the strain.');
  }
  s.shake = Math.max(0, s.shake - dt * 1.6);

  if (s.comboTimer > 0) {
    s.comboTimer -= dt;
    if (s.comboTimer <= 0) s.combo = 0;
  }

  if (s.phase === 'rings') testRingCrossing(beforeX, beforeY);
  testGroundContact();
}

// Did the flight path thread the current ring this step?
function testRingCrossing(beforeX, beforeY) {
  const s = sortie;
  const ringDef = worldData.rings[s.ringIndex];
  if (!ringDef) return;
  const planeCrossed = (beforeY - ringDef.y) * (s.y - ringDef.y) <= 0 && Math.abs(s.y - ringDef.y) < 90;
  const range3d = Math.hypot(s.x - ringDef.x, s.y - ringDef.y, s.alt - ringDef.alt);
  const lateralMiss = Math.hypot(s.x - ringDef.x, s.alt - ringDef.alt);
  if ((planeCrossed && lateralMiss <= ringDef.r) || range3d < ringDef.r * 0.72) {
    s.combo = s.comboTimer > 0 ? s.combo + 1 : 1;
    s.comboTimer = 26;
    const centreBonus = Math.round(220 * Math.max(0, 1 - lateralMiss / ringDef.r));
    const pointsGained = 500 + (s.combo - 1) * 150 + centreBonus;
    s.score += pointsGained;
    sound.ringChime(s.combo);
    s.ringIndex++;
    if (s.ringIndex >= worldData.rings.length) {
      s.phase = 'landing';
      announce(`ALL RINGS · +${pointsGained} — LAND ON 36`, 3.2);
    } else {
      announce(`RING ${s.ringIndex} · +${pointsGained}${s.combo > 1 ? ` · COMBO ×${s.combo}` : ''}`, 2.2);
    }
  } else if (planeCrossed && lateralMiss > ringDef.r && Math.abs(beforeY - ringDef.y) > 4) {
    s.combo = 0;
    s.comboTimer = 0;
    announce('MISSED — CIRCLE BACK FOR THE RING', 2.4);
  }
}

// Terrain, sea and runway contact, including touchdown judgement.
function testGroundContact() {
  const s = sortie;
  const terrainHere = terrainHeight(worldData, s.x, s.y);
  const overStrip = onRunway(s.x, s.y);
  const floorAlt = overStrip ? 24 : Math.max(terrainHere, 0);

  if (s.phase === 'landed') {
    s.alt = 24;
    s.vs = 0;
    s.speed = Math.max(0, s.speed - rolloutDecel(s));
    s.pitch = blend(s.pitch, 0, 0.08);
    s.bank = blend(s.bank, 0, 0.08);
    if (s.speed <= 2.5) completeLanding();
    return;
  }
  if (s.alt > floorAlt + 1.5) return;

  const alignedNorth = Math.abs(wrapAngle(s.heading)) < 0.38;
  if (overStrip && s.phase === 'landing') {
    if (s.gear < 0.6) return closeSortie(false, 'Belly landing — the gear was still up.');
    if (!alignedNorth) return closeSortie(false, 'Touched down across the runway.');
    if (s.speed > 46) return closeSortie(false, 'Too fast — ran out of runway.');
    if (s.vs < -8.5) return closeSortie(false, 'Slammed in hard enough to fold the gear.');
    if (Math.abs(s.bank) > 0.42) return closeSortie(false, 'A wingtip caught the asphalt.');
    s.phase = 'landed';
    s.alt = 24;
    s.touchdownVs = s.vs;
    s.vs = 0;
    sound.touchdown();
    announce('TOUCHDOWN — ROLL IT OUT', 2.6);
    return;
  }
  if (overStrip && s.phase === 'rings' && s.gear > 0.6 && s.speed < 44 && s.vs > -8) {
    s.alt = floorAlt + 1.6;
    s.vs = Math.abs(s.vs) * 0.4;
    s.hull -= 6;
    announce('NOT YET — FINISH THE RINGS FIRST', 2.2);
    return;
  }
  const struckWhat = floorAlt <= 1 ? 'the sea' : 'the island';
  closeSortie(false, `Flew into ${struckWhat} at ${Math.round(s.speed * 1.944)} knots.`);
}

let rolloutDt = 1 / 60;
function rolloutDecel(s) {
  return (s.brake ? 11 : 4.2) * rolloutDt + s.speed * 0.12 * rolloutDt;
}

// Score the landing once the rollout slows to taxi speed.
function completeLanding() {
  const s = sortie;
  const softnessBonus = Math.round(900 * clampNum(1 - Math.abs(s.touchdownVs) / 8, 0, 1));
  const daylightBonus = Math.round(s.timeLeft * 6);
  const fuelBonus = Math.round(s.fuel * 5);
  const hullBonus = Math.round(s.hull * 4);
  s.score += 1200 + softnessBonus + daylightBonus + fuelBonus + hullBonus;
  s.landingGrade = s.touchdownVs > -2 ? 'S — BUTTER'
    : s.touchdownVs > -4 ? 'A — SMOOTH'
      : s.touchdownVs > -6.5 ? 'B — FIRM' : 'C — ARRIVED';
  s.mode = 'win';
  statusLine.textContent = `Landed. Score ${s.score}.`;
}

function closeSortie(wonFlag, reasonText) {
  sortie.mode = wonFlag ? 'win' : 'crashed';
  sortie.endReason = reasonText;
  sortie.shake = wonFlag ? 0 : 1;
  if (!wonFlag) sound.crash();
  statusLine.textContent = reasonText;
}

// --------------------------------------------------------------- screens
// Deep-indigo card with an amber rim, shared by title/end/pause.
function screenPanel(g, left, top, width, height, corner = 18) {
  g.save();
  g.beginPath();
  g.roundRect(left, top, width, height, corner);
  g.fillStyle = 'rgba(12,14,34,0.78)';
  g.fill();
  g.strokeStyle = 'rgba(255,184,77,0.65)';
  g.lineWidth = 1.8;
  g.stroke();
  g.restore();
}

function paintTitle() {
  const cardW = Math.min(512, viewW * 0.44);
  const cardX = 122;
  const cardY = viewH * 0.185;
  screenPanel(g2d, cardX, cardY, cardW, 392, 22);
  g2d.save();
  g2d.textAlign = 'left';
  g2d.fillStyle = '#ffb84d';
  g2d.font = '800 17px "Segoe UI", sans-serif';
  g2d.fillText('✈  GOLDEN-HOUR ARCHIPELAGO FLIGHT', cardX + 34, cardY + 48);
  const titleWash = g2d.createLinearGradient(cardX, cardY + 60, cardX + cardW, cardY + 150);
  titleWash.addColorStop(0, '#fff3c4');
  titleWash.addColorStop(0.55, '#ffb84d');
  titleWash.addColorStop(1, '#f2762e');
  g2d.fillStyle = titleWash;
  g2d.font = '900 56px "Segoe UI", sans-serif';
  g2d.fillText('SENJA', cardX + 32, cardY + 108);
  g2d.fillText('RUNWAY', cardX + 32, cardY + 166);
  g2d.fillStyle = '#fff6e6';
  g2d.font = '600 18px "Segoe UI", sans-serif';
  g2d.fillText('Thread 8 glowing rings over volcanic islands,', cardX + 34, cardY + 200);
  g2d.fillText('then land on runway 36 before dark.', cardX + 34, cardY + 226);
  g2d.font = '600 15.5px "Segoe UI", sans-serif';
  g2d.fillStyle = '#cfe8e2';
  const controlRows = [
    'Mouse / A D  bank        W S  climb · descend',
    'Shift / Ctrl / wheel  throttle     Q E  rudder',
    'G  gear      F  flaps      Space  air brake',
    'P  pause     R  restart    M  sound',
  ];
  controlRows.forEach((rowText, rowNo) => g2d.fillText(rowText, cardX + 34, cardY + 250 + rowNo * 23));
  // Pulsing take-off button.
  const pulsePhase = 0.5 + 0.5 * Math.sin(elapsedClock * 3.4);
  g2d.beginPath();
  g2d.roundRect(cardX + 34, cardY + 330, 300, 46, 12);
  g2d.fillStyle = `rgba(242,118,46,${0.82 + pulsePhase * 0.18})`;
  g2d.fill();
  g2d.fillStyle = '#fff8ea';
  g2d.font = '800 20px "Segoe UI", sans-serif';
  g2d.textAlign = 'center';
  g2d.fillText('▶  TAKE OFF  (Enter)', cardX + 184, cardY + 360);
  g2d.restore();
}

function paintEndScreen() {
  const s = sortie;
  const didWin = s.mode === 'win';
  const cardW = Math.min(540, viewW * 0.46);
  const cardH = didWin ? 392 : 320;
  const cardX = 122;
  const cardY = viewH * 0.185;
  screenPanel(g2d, cardX, cardY, cardW, cardH, 22);
  g2d.save();
  g2d.textAlign = 'left';
  g2d.fillStyle = didWin ? '#5eeaa0' : '#ff5a4d';
  g2d.font = '800 17px "Segoe UI", sans-serif';
  g2d.fillText(didWin ? '✓  SORTIE COMPLETE' : '✕  SORTIE LOST', cardX + 34, cardY + 48);
  g2d.fillStyle = '#fff3c4';
  g2d.font = '900 52px "Segoe UI", sans-serif';
  g2d.fillText(didWin ? 'HOME FOR' : 'DOWN IN', cardX + 32, cardY + 106);
  g2d.fillText(didWin ? 'DINNER' : 'THE SENJA', cardX + 32, cardY + 162);
  g2d.fillStyle = '#fff6e6';
  g2d.font = '600 18px "Segoe UI", sans-serif';
  if (didWin) {
    g2d.fillText(`Landing grade  ${s.landingGrade}   ·   touchdown ${Math.round(s.touchdownVs * 196.85)} ft/min`, cardX + 34, cardY + 202);
    g2d.fillText(`Rings 8/8 · fuel ${Math.round(s.fuel)}% · hull ${Math.round(s.hull)}% · daylight left ${Math.round(s.timeLeft)}s`, cardX + 34, cardY + 234);
  } else {
    g2d.fillText(s.endReason, cardX + 34, cardY + 204);
    g2d.fillText(`Rings ${s.ringIndex}/8 · score kept for pride only`, cardX + 34, cardY + 236);
  }
  g2d.fillStyle = '#ffd94d';
  g2d.font = '900 40px "Segoe UI", sans-serif';
  g2d.fillText(`SCORE  ${s.score}`, cardX + 34, cardY + (didWin ? 292 : 292));
  g2d.beginPath();
  g2d.roundRect(cardX + 34, cardY + cardH - 66, 300, 44, 12);
  g2d.fillStyle = '#f2762e';
  g2d.fill();
  g2d.fillStyle = '#fff8ea';
  g2d.font = '800 19px "Segoe UI", sans-serif';
  g2d.textAlign = 'center';
  g2d.fillText('↻  FLY AGAIN  (Enter)', cardX + 184, cardY + cardH - 37);
  g2d.restore();
}

function paintPaused() {
  g2d.save();
  g2d.fillStyle = 'rgba(8,8,24,0.45)';
  g2d.fillRect(0, 0, viewW, viewH);
  screenPanel(g2d, viewW / 2 - 240, viewH / 2 - 110, 480, 220, 20);
  g2d.textAlign = 'center';
  g2d.fillStyle = '#fff3c4';
  g2d.font = '900 44px "Segoe UI", sans-serif';
  g2d.fillText('PAUSED', viewW / 2, viewH / 2 - 34);
  g2d.fillStyle = '#fff6e6';
  g2d.font = '600 18px "Segoe UI", sans-serif';
  g2d.fillText('P resume · R restart · M sound', viewW / 2, viewH / 2 + 12);
  g2d.fillText('Mouse steers · Shift/Ctrl throttle · G gear · F flaps', viewW / 2, viewH / 2 + 44);
  g2d.restore();
}

// ------------------------------------------------------------------ loop
let prevStamp = performance.now();
function renderFrame(nowStamp) {
  requestAnimationFrame(renderFrame);
  const dt = clampNum((nowStamp - prevStamp) / 1000, 0, 0.05);
  prevStamp = nowStamp;
  rolloutDt = dt || 1 / 60;
  if (sortie.mode !== 'paused') elapsedClock += dt;

  if (!shotName) {
    if (sortie.mode === 'flying') {
      advanceFlight(dt);
    } else if (sortie.mode === 'title') {
      // Living backdrop behind the title card: drift, sway, loop back.
      sortie.y += dt * 26;
      sortie.bank = Math.sin(elapsedClock * 0.5) * 0.16;
      sortie.alt = 330 + Math.sin(elapsedClock * 0.7) * 14;
      if (sortie.y > 340) sortie.y = -160;
    } else if (sortie.mode === 'win' || sortie.mode === 'crashed') {
      sortie.shake = Math.max(0, sortie.shake - dt * 0.8);
      if (sortie.mode === 'win' && sortie.speed > 0) {
        sortie.speed = Math.max(0, sortie.speed - dt * 3);
        sortie.y += sortie.speed * dt;
      }
    }
  }

  g2d.save();
  if (sortie.shake > 0.01) {
    g2d.translate((Math.random() - 0.5) * sortie.shake * 14, (Math.random() - 0.5) * sortie.shake * 11);
  }
  drawWorld(g2d, sortie, worldData, viewW, viewH, elapsedClock);
  const aircraftScale = clampNum(Math.min(viewW, viewH) / 760, 0.72, 1.28);
  drawAircraft(g2d, viewW / 2, viewH * 0.7, aircraftScale, {
    bank: sortie.bank,
    pitch: sortie.pitch,
    aileron: sortie.aileron,
    elevator: sortie.elevator,
    rudder: sortie.rudder,
    throttle: sortie.mode === 'title' ? 0.62 : sortie.throttle,
    gear: sortie.gear,
    flaps: sortie.flaps,
  }, elapsedClock);
  g2d.restore();

  const showObjective = sortie.mode === 'flying' || shotName === 'rings' || shotName === 'landing';
  const currentObjective = showObjective ? nextObjective() : null;
  if (sortie.mode !== 'title') {
    drawHud(g2d, sortie, worldData, viewW, viewH, elapsedClock, currentObjective);
  } else {
    drawHud(g2d, { ...sortie, ringIndex: 0, score: 0, timeLeft: 260 }, worldData, viewW, viewH, elapsedClock, nextObjective());
  }

  if (sortie.mode === 'title') paintTitle();
  if (sortie.mode === 'win' || sortie.mode === 'crashed') paintEndScreen();
  if (sortie.mode === 'paused') paintPaused();

  sound.update(sortie.throttle, sortie.speed, sortie.mode === 'flying');
}
requestAnimationFrame(renderFrame);

// Handle for automated play-tests.
window.__senja = {
  get state() { return sortie; },
  start: beginSortie,
  stage: stageForShot,
};
statusLine.textContent = 'Senja Runway. Press Enter to take off.';
