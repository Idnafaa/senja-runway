// Senja Runway — chase-view flying over an archipelago at golden hour.
// Eight glowing rings hang above volcanic islands; thread them all,
// mind throttle, fuel and hull, then put the Senja-01 down on
// runway 36 before the light goes. Keys + mouse, procedural audio,
// and not a single external asset or network request.

import { buildWorld, terrainHeight, onRunway, RUNWAY } from './world.js';
import { drawWorld, wrapAngle } from './render.js';
import { drawAircraft } from './aircraft.js';
import { drawHud } from './hud.js';
import { FlightAudio } from './audio.js';

const canvasEl = document.getElementById('game');
const ctx = canvasEl.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const shot = params.get('shot');

const world = buildWorld(seed);
const audio = new FlightAudio();

let vw = 1280;
let vh = 800;

// Keep the backing store matched to the window; the device-pixel
// ratio is capped so big screens stay crisp without costing frames.
function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  vw = window.innerWidth;
  vh = window.innerHeight;
  canvasEl.width = Math.round(vw * dpr);
  canvasEl.height = Math.round(vh * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// Fresh sortie: already airborne, south of the first ring, nose north.
function freshState() {
  return {
    mode: 'title', // title | flying | paused | win | crashed
    phase: 'rings', // rings | landing | landed
    x: 0,
    y: -60,
    alt: 330,
    heading: 0,
    bank: 0,
    pitch: 0.02,
    speed: 58,
    vs: 0,
    throttle: 0.72,
    gear: 0,
    gearTarget: 0,
    flaps: 0,
    flapsTarget: 0,
    brake: false,
    ringIndex: 0,
    score: 0,
    combo: 0,
    comboTimer: 0,
    fuel: 100,
    hull: 100,
    timeLeft: 260,
    elapsed: 0,
    stall: false,
    message: '',
    messageUntil: 0,
    aileron: 0,
    elevator: 0,
    rudder: 0,
    landingGrade: '',
    touchdownVs: 0,
    endReason: '',
    shake: 0,
    stallBeepAt: 0,
  };
}

let state = freshState();
let clock = 0;

// Show a centred toast on the HUD and mirror it to the status line
// that screen readers announce.
function toast(text, seconds = 2.2) {
  state.message = text;
  state.messageUntil = clock + seconds;
  statusEl.textContent = text;
}

// Screenshot staging (?shot=title|rings|landing|win, usually with
// &seed=7): park the plane in a photogenic pose, simulation frozen.
function applyShotPose(pose) {
  state = freshState();
  if (pose === 'title') {
    state.mode = 'title';
    state.y = 60;
    state.bank = 0.14;
    state.score = 0;
  } else if (pose === 'rings') {
    state.mode = 'flying';
    state.x = 292;
    state.y = 1935;
    state.alt = 408;
    state.heading = 0.31;
    state.bank = 0.38;
    state.pitch = 0.06;
    state.speed = 64;
    state.throttle = 0.8;
    state.vs = 3.8;
    state.ringIndex = 3;
    state.score = 2350;
    state.combo = 3;
    state.fuel = 82;
    state.timeLeft = 198;
    toast('RING 3 · +750', 30);
  } else if (pose === 'landing') {
    state.mode = 'flying';
    state.phase = 'landing';
    state.x = -14;
    state.y = 4920;
    state.alt = 132;
    state.heading = 0.03;
    state.bank = -0.07;
    state.pitch = -0.055;
    state.speed = 36;
    state.throttle = 0.34;
    state.vs = -2.4;
    state.gear = 1;
    state.gearTarget = 1;
    state.flaps = 1;
    state.flapsTarget = 1;
    state.ringIndex = 8;
    state.score = 6100;
    state.fuel = 46;
    state.timeLeft = 96;
    toast('RUNWAY 36 · GEAR DOWN', 30);
  } else if (pose === 'win') {
    state.mode = 'win';
    state.phase = 'landed';
    state.x = 2;
    state.y = 5860;
    state.alt = 24;
    state.heading = 0.01;
    state.bank = 0;
    state.pitch = 0;
    state.speed = 9;
    state.throttle = 0.08;
    state.vs = 0;
    state.gear = 1;
    state.gearTarget = 1;
    state.flaps = 1;
    state.flapsTarget = 1;
    state.ringIndex = 8;
    state.score = 8940;
    state.fuel = 41;
    state.hull = 96;
    state.timeLeft = 74;
    state.elapsed = 186;
    state.landingGrade = 'S — BUTTER';
    state.touchdownVs = -1.6;
  }
}
if (shot) applyShotPose(shot);

// ------------------------------------------------------------ controls
const keysDown = new Set();
const mouse = { x: 0.5, y: 0.5, active: false };

const SCROLL_KEYS = [' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];

window.addEventListener('keydown', (ev) => {
  const key = ev.key.toLowerCase();
  if (SCROLL_KEYS.includes(key)) ev.preventDefault();
  audio.ensure();
  if (ev.repeat) return;
  keysDown.add(key);

  const onMenu = state.mode === 'title'
    || state.mode === 'win'
    || state.mode === 'crashed';

  if (key === 'enter' && onMenu) {
    startFlight();
  } else if (key === 'r' && state.mode !== 'title') {
    startFlight();
  } else if ((key === 'p' || key === 'escape')
    && (state.mode === 'flying' || state.mode === 'paused')) {
    state.mode = state.mode === 'paused' ? 'flying' : 'paused';
    audio.click();
  } else if (key === 'g' && state.mode === 'flying') {
    state.gearTarget = state.gearTarget > 0.5 ? 0 : 1;
    audio.gearClunk();
    toast(state.gearTarget ? 'GEAR DOWN' : 'GEAR UP', 1.4);
  } else if (key === 'f' && state.mode === 'flying') {
    state.flapsTarget = state.flapsTarget > 0.5 ? 0 : 1;
    audio.click();
    toast(state.flapsTarget ? 'FLAPS DOWN' : 'FLAPS UP', 1.4);
  } else if (key === 'm') {
    toast(audio.toggleMute() ? 'SOUND OFF' : 'SOUND ON', 1.2);
  }
});

window.addEventListener('keyup', (ev) => {
  keysDown.delete(ev.key.toLowerCase());
});

canvasEl.addEventListener('mousemove', (ev) => {
  mouse.x = ev.clientX / vw;
  mouse.y = ev.clientY / vh;
  mouse.active = true;
});

canvasEl.addEventListener('mousedown', () => {
  audio.ensure();
  if (state.mode === 'title' || state.mode === 'win' || state.mode === 'crashed') {
    startFlight();
  }
});

canvasEl.addEventListener('wheel', (ev) => {
  ev.preventDefault();
  audio.ensure();
  if (state.mode === 'flying') {
    const step = Math.sign(ev.deltaY) * 0.06;
    state.throttle = clamp(state.throttle - step, 0, 1);
  }
}, { passive: false });

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

function startFlight() {
  state = freshState();
  state.mode = 'flying';
  audio.ensure();
  audio.click();
  toast('FLY THE RINGS · LAND BEFORE DARK', 2.6);
}

// The next thing to aim at: the current ring, or else the threshold
// of runway 36 once every ring is done.
function currentGoal() {
  const aim = state.phase === 'rings'
    ? world.rings[state.ringIndex]
    : { x: RUNWAY.x, y: RUNWAY.y + 130, alt: 24 };
  if (!aim) return null;

  const dx = aim.x - state.x;
  const dy = aim.y - state.y;
  const bearing = Math.atan2(dx, dy);
  const toDeg = 180 / Math.PI;

  return {
    label: state.phase === 'rings' ? `RING ${state.ringIndex + 1}` : 'RUNWAY 36',
    bearingDeg: ((bearing * toDeg) % 360 + 360) % 360,
    relDeg: wrapAngle(bearing - state.heading) * toDeg,
    distance: Math.hypot(dx, dy, aim.alt - state.alt),
    target: aim,
  };
}

// ------------------------------------------------------------- physics
function stepPhysics(dt) {
  const s = state;
  s.elapsed += dt;
  s.timeLeft -= dt;
  if (s.timeLeft <= 0 && s.phase !== 'landed') {
    return endFlight(false, 'Darkness fell over the archipelago.');
  }

  const held = (name) => keysDown.has(name);

  // Stick axes come from the keys; when they sit neutral, the mouse
  // position takes over steering instead.
  let rollIn = (held('d') || held('arrowright') ? 1 : 0)
    - (held('a') || held('arrowleft') ? 1 : 0);
  let pitchIn = (held('w') || held('arrowup') ? 1 : 0)
    - (held('s') || held('arrowdown') ? 1 : 0);

  if (mouse.active && rollIn === 0 && pitchIn === 0) {
    rollIn = clamp((mouse.x - 0.5) * 2.6, -1, 1);
    pitchIn = clamp((0.5 - mouse.y) * 2.4, -1, 1);
    if (Math.abs(rollIn) < 0.08) rollIn = 0;
    if (Math.abs(pitchIn) < 0.08) pitchIn = 0;
  }

  s.rudder = (held('e') ? 1 : 0) - (held('q') ? 1 : 0);
  s.brake = held(' ');

  const throttleRate = dt * 0.55;
  if (held('shift')) s.throttle = clamp(s.throttle + throttleRate, 0, 1);
  if (held('control')) s.throttle = clamp(s.throttle - throttleRate, 0, 1);
  if (held('+') || held('=')) s.throttle = clamp(s.throttle + throttleRate, 0, 1);
  if (held('-')) s.throttle = clamp(s.throttle - throttleRate, 0, 1);

  s.aileron = lerp(s.aileron, rollIn, dt * 7);
  s.elevator = lerp(s.elevator, pitchIn, dt * 7);

  const bankWanted = rollIn * 0.92;
  s.bank = lerp(s.bank, bankWanted, dt * (rollIn === 0 ? 1.7 : 3.1));

  const pitchAuthority = clamp(s.speed / 46, 0.35, 1.15);
  const pitchWanted = pitchIn * 0.42 * pitchAuthority;
  s.pitch = lerp(s.pitch, pitchWanted, dt * 2.6);

  // Stall: fly too slowly and the nose drops, the wings rock and
  // the warning buzzer sounds.
  const stallSpeed = s.flaps > 0.5 ? 23 : 28;
  s.stall = s.speed < stallSpeed && s.phase !== 'landed';
  if (s.stall) {
    s.pitch = lerp(s.pitch, -0.34, dt * 1.8);
    s.bank += Math.sin(clock * 7) * dt * 0.22;
    if (clock > s.stallBeepAt) {
      audio.stallWarn();
      s.stallBeepAt = clock + 0.55;
    }
  }

  // Energy balance: thrust, minus drag, minus the gravity component
  // along the flight path.
  const drag = 0.0016 * s.speed * s.speed
    + s.gear * 1.5
    + s.flaps * 2.1
    + (s.brake ? 4.6 : 0);
  const accel = s.throttle * 13.5 - drag - Math.sin(s.pitch) * 8.6;
  s.speed = clamp(s.speed + accel * dt, 0, 96);

  if (s.fuel <= 0) s.throttle = 0;
  s.fuel = Math.max(0, s.fuel - dt * (0.24 + s.throttle * 0.62));

  // Coordinated banked turn, plus a whisper of rudder yaw.
  const turnRate = Math.tan(s.bank) * 9.81 / Math.max(s.speed, 26) * 1.85
    + s.rudder * 0.14;
  s.heading = wrapAngle(s.heading + turnRate * dt);

  const prevX = s.x;
  const prevY = s.y;

  s.vs = Math.sin(s.pitch) * s.speed - (s.stall ? 7.5 : 0);
  s.alt += s.vs * dt;

  const groundSpeed = s.speed * Math.cos(s.pitch);
  s.x += Math.sin(s.heading) * groundSpeed * dt;
  s.y += Math.cos(s.heading) * groundSpeed * dt;

  s.gear = lerp(s.gear, s.gearTarget, dt * 2.4);
  s.flaps = lerp(s.flaps, s.flapsTarget, dt * 2.4);

  // Pulling hard at speed, or simply going too fast, chews hull.
  const gLoad = 1 / Math.max(0.35, Math.cos(s.bank))
    + Math.abs(s.elevator) * (s.speed / 70);
  if ((gLoad > 3.1 && s.speed > 62) || s.speed > 90) {
    s.hull -= dt * 3.2;
    s.shake = Math.max(s.shake, 0.35);
    if (s.hull <= 0) {
      return endFlight(false, 'The airframe gave up under the strain.');
    }
  }
  s.shake = Math.max(0, s.shake - dt * 1.6);

  if (s.comboTimer > 0) {
    s.comboTimer -= dt;
    if (s.comboTimer <= 0) s.combo = 0;
  }

  if (s.phase === 'rings') checkRing(prevX, prevY);
  checkGround();
}

// Did this step's flight path thread the current ring?
function checkRing(prevX, prevY) {
  const s = state;
  const ring = world.rings[s.ringIndex];
  if (!ring) return;

  const crossedPlane = (prevY - ring.y) * (s.y - ring.y) <= 0
    && Math.abs(s.y - ring.y) < 90;
  const range3d = Math.hypot(s.x - ring.x, s.y - ring.y, s.alt - ring.alt);
  const lateral = Math.hypot(s.x - ring.x, s.alt - ring.alt);

  const threaded = (crossedPlane && lateral <= ring.r)
    || range3d < ring.r * 0.72;

  if (threaded) {
    s.combo = s.comboTimer > 0 ? s.combo + 1 : 1;
    s.comboTimer = 26;

    const centreBonus = Math.round(220 * Math.max(0, 1 - lateral / ring.r));
    const gained = 500 + (s.combo - 1) * 150 + centreBonus;
    s.score += gained;
    audio.ringChime(s.combo);
    s.ringIndex++;

    if (s.ringIndex >= world.rings.length) {
      s.phase = 'landing';
      toast(`ALL RINGS · +${gained} — LAND ON 36`, 3.2);
    } else {
      const comboNote = s.combo > 1 ? ` · COMBO ×${s.combo}` : '';
      toast(`RING ${s.ringIndex} · +${gained}${comboNote}`, 2.2);
    }
  } else if (crossedPlane && lateral > ring.r && Math.abs(prevY - ring.y) > 4) {
    s.combo = 0;
    s.comboTimer = 0;
    toast('MISSED — CIRCLE BACK FOR THE RING', 2.4);
  }
}

// Contact with terrain, sea or runway — touchdown judgement included.
function checkGround() {
  const s = state;
  const groundHere = terrainHeight(world, s.x, s.y);
  const overStrip = onRunway(s.x, s.y);
  const floorAlt = overStrip ? 24 : Math.max(groundHere, 0);

  if (s.phase === 'landed') {
    s.alt = 24;
    s.vs = 0;
    s.speed = Math.max(0, s.speed - rolloutSlowdown(s));
    s.pitch = lerp(s.pitch, 0, 0.08);
    s.bank = lerp(s.bank, 0, 0.08);
    if (s.speed <= 2.5) finishLanding();
    return;
  }

  if (s.alt > floorAlt + 1.5) return;

  const alignedNorth = Math.abs(wrapAngle(s.heading)) < 0.38;

  if (overStrip && s.phase === 'landing') {
    if (s.gear < 0.6) return endFlight(false, 'Belly landing — the gear was still up.');
    if (!alignedNorth) return endFlight(false, 'Touched down across the runway.');
    if (s.speed > 46) return endFlight(false, 'Too fast — ran out of runway.');
    if (s.vs < -8.5) return endFlight(false, 'Slammed in hard enough to fold the gear.');
    if (Math.abs(s.bank) > 0.42) return endFlight(false, 'A wingtip caught the asphalt.');

    s.phase = 'landed';
    s.alt = 24;
    s.touchdownVs = s.vs;
    s.vs = 0;
    audio.touchdown();
    toast('TOUCHDOWN — ROLL IT OUT', 2.6);
    return;
  }

  if (overStrip && s.phase === 'rings'
    && s.gear > 0.6 && s.speed < 44 && s.vs > -8) {
    s.alt = floorAlt + 1.6;
    s.vs = Math.abs(s.vs) * 0.4;
    s.hull -= 6;
    toast('NOT YET — FINISH THE RINGS FIRST', 2.2);
    return;
  }

  const struck = floorAlt <= 1 ? 'the sea' : 'the island';
  endFlight(false, `Flew into ${struck} at ${Math.round(s.speed * 1.944)} knots.`);
}

let rollDt = 1 / 60;
function rolloutSlowdown(s) {
  const braking = s.brake ? 11 : 4.2;
  return braking * rollDt + s.speed * 0.12 * rollDt;
}

// Once the rollout slows to taxi speed, score the landing.
function finishLanding() {
  const s = state;

  const softness = Math.round(900 * clamp(1 - Math.abs(s.touchdownVs) / 8, 0, 1));
  const daylight = Math.round(s.timeLeft * 6);
  const fuelLeft = Math.round(s.fuel * 5);
  const hullLeft = Math.round(s.hull * 4);
  s.score += 1200 + softness + daylight + fuelLeft + hullLeft;

  if (s.touchdownVs > -2) s.landingGrade = 'S — BUTTER';
  else if (s.touchdownVs > -4) s.landingGrade = 'A — SMOOTH';
  else if (s.touchdownVs > -6.5) s.landingGrade = 'B — FIRM';
  else s.landingGrade = 'C — ARRIVED';

  s.mode = 'win';
  statusEl.textContent = `Landed. Score ${s.score}.`;
}

function endFlight(won, reason) {
  state.mode = won ? 'win' : 'crashed';
  state.endReason = reason;
  state.shake = won ? 0 : 1;
  if (!won) audio.crash();
  statusEl.textContent = reason;
}

// -------------------------------------------------------------- screens
// Deep-indigo card with an amber rim, shared by title, end and pause.
function cardPanel(g, left, top, width, height, corner = 18) {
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

function drawTitleCard() {
  const cardW = Math.min(512, vw * 0.44);
  const cardX = 122;
  const cardY = vh * 0.185;

  cardPanel(ctx, cardX, cardY, cardW, 392, 22);
  ctx.save();
  ctx.textAlign = 'left';

  ctx.fillStyle = '#ffb84d';
  ctx.font = '800 17px "Segoe UI", sans-serif';
  ctx.fillText('✈  GOLDEN-HOUR ARCHIPELAGO FLIGHT', cardX + 34, cardY + 48);

  const wash = ctx.createLinearGradient(cardX, cardY + 60, cardX + cardW, cardY + 150);
  wash.addColorStop(0, '#fff3c4');
  wash.addColorStop(0.55, '#ffb84d');
  wash.addColorStop(1, '#f2762e');
  ctx.fillStyle = wash;
  ctx.font = '900 56px "Segoe UI", sans-serif';
  ctx.fillText('SENJA', cardX + 32, cardY + 108);
  ctx.fillText('RUNWAY', cardX + 32, cardY + 166);

  ctx.fillStyle = '#fff6e6';
  ctx.font = '600 18px "Segoe UI", sans-serif';
  ctx.fillText('Thread 8 glowing rings over volcanic islands,', cardX + 34, cardY + 200);
  ctx.fillText('then land on runway 36 before dark.', cardX + 34, cardY + 226);

  ctx.font = '600 15.5px "Segoe UI", sans-serif';
  ctx.fillStyle = '#cfe8e2';
  const controlRows = [
    'Mouse / A D  bank        W S  climb · descend',
    'Shift / Ctrl / wheel  throttle     Q E  rudder',
    'G  gear      F  flaps      Space  air brake',
    'P  pause     R  restart    M  sound',
  ];
  controlRows.forEach((row, i) => {
    ctx.fillText(row, cardX + 34, cardY + 250 + i * 23);
  });

  // Take-off button, gently pulsing.
  const pulse = 0.5 + 0.5 * Math.sin(clock * 3.4);
  ctx.beginPath();
  ctx.roundRect(cardX + 34, cardY + 330, 300, 46, 12);
  ctx.fillStyle = `rgba(242,118,46,${0.82 + pulse * 0.18})`;
  ctx.fill();

  ctx.fillStyle = '#fff8ea';
  ctx.font = '800 20px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('▶  TAKE OFF  (Enter)', cardX + 184, cardY + 360);
  ctx.restore();
}

function drawEndCard() {
  const s = state;
  const won = s.mode === 'win';
  const cardW = Math.min(540, vw * 0.46);
  const cardH = won ? 392 : 320;
  const cardX = 122;
  const cardY = vh * 0.185;

  cardPanel(ctx, cardX, cardY, cardW, cardH, 22);
  ctx.save();
  ctx.textAlign = 'left';

  ctx.fillStyle = won ? '#5eeaa0' : '#ff5a4d';
  ctx.font = '800 17px "Segoe UI", sans-serif';
  ctx.fillText(won ? '✓  SORTIE COMPLETE' : '✕  SORTIE LOST', cardX + 34, cardY + 48);

  ctx.fillStyle = '#fff3c4';
  ctx.font = '900 52px "Segoe UI", sans-serif';
  ctx.fillText(won ? 'HOME FOR' : 'DOWN IN', cardX + 32, cardY + 106);
  ctx.fillText(won ? 'DINNER' : 'THE SENJA', cardX + 32, cardY + 162);

  ctx.fillStyle = '#fff6e6';
  ctx.font = '600 18px "Segoe UI", sans-serif';
  if (won) {
    const sinkFpm = Math.round(s.touchdownVs * 196.85);
    ctx.fillText(`Landing grade  ${s.landingGrade}   ·   touchdown ${sinkFpm} ft/min`, cardX + 34, cardY + 202);
    ctx.fillText(
      `Rings 8/8 · fuel ${Math.round(s.fuel)}% · hull ${Math.round(s.hull)}% · daylight left ${Math.round(s.timeLeft)}s`,
      cardX + 34,
      cardY + 234,
    );
  } else {
    ctx.fillText(s.endReason, cardX + 34, cardY + 204);
    ctx.fillText(`Rings ${s.ringIndex}/8 · score kept for pride only`, cardX + 34, cardY + 236);
  }

  ctx.fillStyle = '#ffd94d';
  ctx.font = '900 40px "Segoe UI", sans-serif';
  ctx.fillText(`SCORE  ${s.score}`, cardX + 34, cardY + 292);

  ctx.beginPath();
  ctx.roundRect(cardX + 34, cardY + cardH - 66, 300, 44, 12);
  ctx.fillStyle = '#f2762e';
  ctx.fill();

  ctx.fillStyle = '#fff8ea';
  ctx.font = '800 19px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('↻  FLY AGAIN  (Enter)', cardX + 184, cardY + cardH - 37);
  ctx.restore();
}

function drawPauseCard() {
  ctx.save();
  ctx.fillStyle = 'rgba(8,8,24,0.45)';
  ctx.fillRect(0, 0, vw, vh);

  cardPanel(ctx, vw / 2 - 240, vh / 2 - 110, 480, 220, 20);
  ctx.textAlign = 'center';

  ctx.fillStyle = '#fff3c4';
  ctx.font = '900 44px "Segoe UI", sans-serif';
  ctx.fillText('PAUSED', vw / 2, vh / 2 - 34);

  ctx.fillStyle = '#fff6e6';
  ctx.font = '600 18px "Segoe UI", sans-serif';
  ctx.fillText('P resume · R restart · M sound', vw / 2, vh / 2 + 12);
  ctx.fillText('Mouse steers · Shift/Ctrl throttle · G gear · F flaps', vw / 2, vh / 2 + 44);
  ctx.restore();
}

// ----------------------------------------------------------------- loop
let lastStamp = performance.now();

function frame(nowStamp) {
  requestAnimationFrame(frame);

  const dt = clamp((nowStamp - lastStamp) / 1000, 0, 0.05);
  lastStamp = nowStamp;
  rollDt = dt || 1 / 60;
  if (state.mode !== 'paused') clock += dt;

  if (!shot) {
    if (state.mode === 'flying') {
      stepPhysics(dt);
    } else if (state.mode === 'title') {
      // Living backdrop behind the title card: drift, sway, loop back.
      state.y += dt * 26;
      state.bank = Math.sin(clock * 0.5) * 0.16;
      state.alt = 330 + Math.sin(clock * 0.7) * 14;
      if (state.y > 340) state.y = -160;
    } else if (state.mode === 'win' || state.mode === 'crashed') {
      state.shake = Math.max(0, state.shake - dt * 0.8);
      if (state.mode === 'win' && state.speed > 0) {
        state.speed = Math.max(0, state.speed - dt * 3);
        state.y += state.speed * dt;
      }
    }
  }

  ctx.save();
  if (state.shake > 0.01) {
    const jitterX = (Math.random() - 0.5) * state.shake * 14;
    const jitterY = (Math.random() - 0.5) * state.shake * 11;
    ctx.translate(jitterX, jitterY);
  }

  drawWorld(ctx, state, world, vw, vh, clock);

  const planeScale = clamp(Math.min(vw, vh) / 760, 0.72, 1.28);
  drawAircraft(ctx, vw / 2, vh * 0.7, planeScale, {
    bank: state.bank,
    pitch: state.pitch,
    aileron: state.aileron,
    elevator: state.elevator,
    rudder: state.rudder,
    throttle: state.mode === 'title' ? 0.62 : state.throttle,
    gear: state.gear,
    flaps: state.flaps,
  }, clock);
  ctx.restore();

  const goalVisible = state.mode === 'flying'
    || shot === 'rings'
    || shot === 'landing';
  const goal = goalVisible ? currentGoal() : null;

  if (state.mode !== 'title') {
    drawHud(ctx, state, world, vw, vh, clock, goal);
  } else {
    const titleState = { ...state, ringIndex: 0, score: 0, timeLeft: 260 };
    drawHud(ctx, titleState, world, vw, vh, clock, currentGoal());
  }

  if (state.mode === 'title') drawTitleCard();
  if (state.mode === 'win' || state.mode === 'crashed') drawEndCard();
  if (state.mode === 'paused') drawPauseCard();

  audio.update(state.throttle, state.speed, state.mode === 'flying');
}
requestAnimationFrame(frame);

// Handle for automated play-tests.
window.__senja = {
  get state() { return state; },
  start: startFlight,
  stage: applyShotPose,
};
statusEl.textContent = 'Senja Runway. Press Enter to take off.';
