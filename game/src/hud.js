// Senja Runway instruments, painted like lit glass: a heading strip up
// top, speed/altitude tapes flanking the view, vertical-speed needle,
// attitude ball, engine/fuel/hull meters, gear/flap/brake lamps, the
// course map, mission tally and flashing warnings. Amber + green ink
// sits on smoked panels throughout.

const HUE_AMBER = '#ffb84d';
const HUE_GREEN = '#5eeaa0';
const HUE_CYAN = '#6ee7e0';
const HUE_RED = '#ff5a4d';
const HUE_PAPER = '#fff6e6';

// One smoked-glass rounded rectangle with a thin amber rim.
function glassPanel(g, left, top, width, height, corner = 12) {
  g.save();
  g.beginPath();
  g.roundRect(left, top, width, height, corner);
  g.fillStyle = 'rgba(10,16,28,0.62)';
  g.fill();
  g.strokeStyle = 'rgba(255,184,77,0.4)';
  g.lineWidth = 1.4;
  g.stroke();
  g.restore();
}

// Centred-by-default label helper; every HUD caption goes through here.
function inkText(g, caption, cx, cy, px, colour = HUE_PAPER, align = 'center', weight = 700) {
  g.save();
  g.font = `${weight} ${px}px "Segoe UI", system-ui, sans-serif`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillStyle = colour;
  g.fillText(caption, cx, cy);
  g.restore();
}

const threeDigits = (value) => String(Math.round(value)).padStart(3, '0');

// Nearest of the eight compass points for a bearing in degrees.
export function compassLabel(deg) {
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const wrapped = ((deg % 360) + 360) % 360;
  return points[Math.round(wrapped / 45) % 8];
}

// Scrolling heading strip: cardinal letters, decade ticks, target bug.
function headingStrip(g, st, viewW, bugBearing) {
  const stripW = Math.min(520, viewW * 0.46);
  const stripX = viewW / 2 - stripW / 2;
  const stripY = 16;
  glassPanel(g, stripX, stripY, stripW, 52, 12);
  const hdgDeg = ((st.heading * 180 / Math.PI) % 360 + 360) % 360;
  g.save();
  g.beginPath();
  g.roundRect(stripX + 4, stripY + 4, stripW - 8, 44, 9);
  g.clip();
  const pxEachDeg = stripW / 110;
  for (let delta = -70; delta <= 70; delta += 5) {
    const tickDeg = Math.round((hdgDeg + delta) / 5) * 5;
    const offset = ((tickDeg - hdgDeg + 540) % 360) - 180;
    const tickX = viewW / 2 + offset * pxEachDeg;
    if (tickX < stripX + 8 || tickX > stripX + stripW - 8) continue;
    const normDeg = ((tickDeg % 360) + 360) % 360;
    const isCardinal = normDeg % 45 === 0;
    g.strokeStyle = isCardinal ? HUE_AMBER : 'rgba(255,246,230,0.55)';
    g.lineWidth = isCardinal ? 2.4 : 1.4;
    g.beginPath();
    g.moveTo(tickX, stripY + 40);
    g.lineTo(tickX, stripY + (isCardinal ? 28 : 34));
    g.stroke();
    if (isCardinal) {
      inkText(g, compassLabel(normDeg), tickX, stripY + 17, 15, HUE_AMBER);
    } else if (normDeg % 30 === 0) {
      inkText(g, String(normDeg / 10), tickX, stripY + 18, 11, 'rgba(255,246,230,0.8)');
    }
  }
  // Cyan triangle marking where the next objective sits.
  if (bugBearing !== null) {
    const bugOffset = ((bugBearing - hdgDeg + 540) % 360) - 180;
    const clamped = Math.max(-stripW / 2 + 14, Math.min(stripW / 2 - 14, bugOffset * pxEachDeg));
    const bugX = viewW / 2 + clamped;
    g.fillStyle = HUE_CYAN;
    g.beginPath();
    g.moveTo(bugX, stripY + 42);
    g.lineTo(bugX + 7, stripY + 50);
    g.lineTo(bugX - 7, stripY + 50);
    g.closePath();
    g.fill();
  }
  g.restore();
  // Fixed caret plus the digital heading readout beneath it.
  g.fillStyle = HUE_PAPER;
  g.beginPath();
  g.moveTo(viewW / 2 - 8, stripY + 52);
  g.lineTo(viewW / 2 + 8, stripY + 52);
  g.lineTo(viewW / 2, stripY + 64);
  g.closePath();
  g.fill();
  glassPanel(g, viewW / 2 - 46, stripY + 66, 92, 30, 8);
  inkText(g, `${threeDigits(hdgDeg)}° ${compassLabel(hdgDeg)}`, viewW / 2, stripY + 82, 17, HUE_GREEN);
}

// Shared vertical tape: airspeed on the left, altitude on the right.
function verticalTape(g, left, top, height, reading, stepSize, caption, unit, dangerBelow = null) {
  glassPanel(g, left, top, 92, height, 12);
  inkText(g, caption, left + 46, top + 18, 12, HUE_AMBER);
  g.save();
  g.beginPath();
  g.roundRect(left + 5, top + 30, 82, height - 78, 8);
  g.clip();
  const centreY = top + 30 + (height - 78) / 2;
  const pxEachUnit = (height - 78) / (stepSize * 7);
  const lowestTick = Math.floor((reading - stepSize * 3.5) / stepSize) * stepSize;
  for (let tickVal = lowestTick; tickVal <= reading + stepSize * 4; tickVal += stepSize) {
    if (tickVal < 0) continue;
    const tickY = centreY - (tickVal - reading) * pxEachUnit;
    const inDanger = dangerBelow !== null && tickVal < dangerBelow;
    g.strokeStyle = inDanger ? HUE_RED : 'rgba(255,246,230,0.6)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(left + 14, tickY);
    g.lineTo(left + 30, tickY);
    g.stroke();
    inkText(g, String(tickVal), left + 56, tickY, 13, inDanger ? HUE_RED : HUE_PAPER);
  }
  if (dangerBelow !== null) {
    const dangerY = centreY - (dangerBelow - reading) * pxEachUnit;
    g.fillStyle = 'rgba(255,90,77,0.22)';
    g.fillRect(left + 5, dangerY, 82, top + height - 48 - dangerY);
  }
  g.restore();
  // Digital box pinned under the moving scale.
  const readingDanger = dangerBelow !== null && reading < dangerBelow;
  g.save();
  g.beginPath();
  g.roundRect(left + 8, top + height - 44, 76, 34, 8);
  g.fillStyle = readingDanger ? 'rgba(120,20,16,0.85)' : 'rgba(8,26,22,0.9)';
  g.fill();
  g.strokeStyle = readingDanger ? HUE_RED : HUE_GREEN;
  g.lineWidth = 1.6;
  g.stroke();
  g.restore();
  inkText(g, `${Math.round(reading)}`, left + 40, top + height - 27, 21, readingDanger ? '#ffd9d4' : HUE_GREEN);
  inkText(g, unit, left + 68, top + height - 24, 11, 'rgba(255,246,230,0.75)');
}

// Attitude ball: sky/ground split, pitch ladder, fixed aircraft symbol.
function attitudeBall(g, centreX, centreY, radius, st) {
  g.save();
  g.beginPath();
  g.arc(centreX, centreY, radius, 0, Math.PI * 2);
  g.clip();
  g.translate(centreX, centreY);
  g.rotate(-st.bank);
  const pitchShift = st.pitch * radius * 1.7;
  g.fillStyle = '#3d7ab8';
  g.fillRect(-radius * 1.6, -radius * 1.6 + pitchShift, radius * 3.2, radius * 1.6);
  g.fillStyle = '#8a5a33';
  g.fillRect(-radius * 1.6, pitchShift, radius * 3.2, radius * 1.6);
  g.fillStyle = '#fff6e6';
  g.fillRect(-radius * 1.6, pitchShift - 1.4, radius * 3.2, 2.8);
  g.strokeStyle = 'rgba(255,246,230,0.85)';
  g.lineWidth = 1.6;
  for (const ladderDeg of [-20, -10, 10, 20]) {
    const rungY = pitchShift - ladderDeg * radius * 0.03;
    const halfSpan = ladderDeg % 20 === 0 ? radius * 0.34 : radius * 0.22;
    g.beginPath();
    g.moveTo(-halfSpan, rungY);
    g.lineTo(halfSpan, rungY);
    g.stroke();
  }
  g.restore();
  g.save();
  g.beginPath();
  g.arc(centreX, centreY, radius, 0, Math.PI * 2);
  g.strokeStyle = 'rgba(255,184,77,0.55)';
  g.lineWidth = 2;
  g.stroke();
  // Amber wings-and-dot that never moves with the ball.
  g.strokeStyle = HUE_AMBER;
  g.lineWidth = 3.4;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(centreX - radius * 0.62, centreY);
  g.lineTo(centreX - radius * 0.2, centreY);
  g.lineTo(centreX - radius * 0.2, centreY + radius * 0.14);
  g.moveTo(centreX + radius * 0.62, centreY);
  g.lineTo(centreX + radius * 0.2, centreY);
  g.lineTo(centreX + radius * 0.2, centreY + radius * 0.14);
  g.stroke();
  g.fillStyle = HUE_AMBER;
  g.beginPath();
  g.arc(centreX, centreY, 3.4, 0, Math.PI * 2);
  g.fill();
  // Bank pointer riding the top rim.
  const bankAngle = -Math.PI / 2 + st.bank;
  g.fillStyle = HUE_PAPER;
  g.beginPath();
  g.moveTo(centreX + Math.cos(bankAngle) * (radius - 3), centreY + Math.sin(bankAngle) * (radius - 3));
  g.lineTo(centreX + Math.cos(bankAngle + 0.16) * (radius - 13), centreY + Math.sin(bankAngle + 0.16) * (radius - 13));
  g.lineTo(centreX + Math.cos(bankAngle - 0.16) * (radius - 13), centreY + Math.sin(bankAngle - 0.16) * (radius - 13));
  g.closePath();
  g.fill();
  g.restore();
}

// Horizontal meter with a left caption and a right-hand value.
function labelledMeter(g, left, midY, trackW, fraction, caption, fillColour, valueCaption) {
  inkText(g, caption, left, midY, 12, HUE_AMBER, 'left');
  const filledW = Math.max(10, trackW * Math.max(0, Math.min(1, fraction)));
  g.save();
  g.beginPath();
  g.roundRect(left + 62, midY - 8, trackW, 16, 8);
  g.fillStyle = 'rgba(255,246,230,0.14)';
  g.fill();
  g.beginPath();
  g.roundRect(left + 62, midY - 8, filledW, 16, 8);
  g.fillStyle = fillColour;
  g.fill();
  g.strokeStyle = 'rgba(255,184,77,0.35)';
  g.lineWidth = 1.2;
  g.beginPath();
  g.roundRect(left + 62, midY - 8, trackW, 16, 8);
  g.stroke();
  g.restore();
  inkText(g, valueCaption, left + 70 + trackW, midY, 13, HUE_PAPER, 'left');
}

// Course map: island blobs, dashed route, ring dots, runway, own arrow.
function courseMap(g, st, worldData, left, top, boxSize) {
  glassPanel(g, left, top, boxSize, boxSize + 26, 12);
  inkText(g, 'COURSE', left + boxSize / 2, top + 14, 12, HUE_AMBER);
  const mapTop = top + 26;
  g.save();
  g.beginPath();
  g.roundRect(left + 6, mapTop + 4, boxSize - 12, boxSize - 10, 9);
  g.clip();
  const seaWash = g.createLinearGradient(0, mapTop, 0, mapTop + boxSize);
  seaWash.addColorStop(0, '#2c3d6e');
  seaWash.addColorStop(1, '#1a2a4d');
  g.fillStyle = seaWash;
  g.fillRect(left, mapTop, boxSize, boxSize);
  // World metres -> map pixels (north is up).
  const project = (worldX, worldY) => ({
    x: left + boxSize / 2 + worldX * (boxSize / 3400),
    y: mapTop + boxSize - 14 - (worldY + 500) * ((boxSize - 30) / 7200),
  });
  for (const island of worldData.islands) {
    const spot = project(island.x, island.y);
    g.fillStyle = island.volcano > 0 ? '#7d8f5e' : '#3c9455';
    g.beginPath();
    g.ellipse(spot.x, spot.y, island.r * (boxSize / 4300) * 1.15, island.r * ((boxSize - 30) / 7200) * 0.8, 0, 0, Math.PI * 2);
    g.fill();
    if (island.volcano > 0) {
      g.fillStyle = '#f6ead8';
      g.beginPath();
      g.arc(spot.x, spot.y, 3, 0, Math.PI * 2);
      g.fill();
    }
  }
  // Dashed route: start, through every ring, onto the runway.
  g.strokeStyle = 'rgba(110,231,224,0.55)';
  g.lineWidth = 1.6;
  g.setLineDash([5, 5]);
  g.beginPath();
  const routeStart = project(0, -60);
  g.moveTo(routeStart.x, routeStart.y);
  for (const ringDef of worldData.rings) {
    const ringSpot = project(ringDef.x, ringDef.y);
    g.lineTo(ringSpot.x, ringSpot.y);
  }
  const routeEnd = project(worldData.runway.x, worldData.runway.y + 300);
  g.lineTo(routeEnd.x, routeEnd.y);
  g.stroke();
  g.setLineDash([]);
  worldData.rings.forEach((ringDef, ringNo) => {
    const ringSpot = project(ringDef.x, ringDef.y);
    g.beginPath();
    g.arc(ringSpot.x, ringSpot.y, ringNo === st.ringIndex ? 6 : 4, 0, Math.PI * 2);
    g.fillStyle = ringNo < st.ringIndex ? HUE_GREEN : ringNo === st.ringIndex ? '#ffd94d' : 'rgba(110,231,224,0.8)';
    g.fill();
    g.strokeStyle = 'rgba(10,16,28,0.7)';
    g.lineWidth = 1.2;
    g.stroke();
  });
  // Runway as a short white strip.
  const stripNear = project(worldData.runway.x, worldData.runway.y);
  const stripFar = project(worldData.runway.x, worldData.runway.y + worldData.runway.length);
  g.strokeStyle = HUE_PAPER;
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(stripNear.x, stripNear.y);
  g.lineTo(stripFar.x, stripFar.y);
  g.stroke();
  // Own-ship arrow, rotated to heading.
  const ownSpot = project(st.x, st.y);
  g.save();
  g.translate(ownSpot.x, ownSpot.y);
  g.rotate(st.heading);
  g.fillStyle = '#ffd94d';
  g.strokeStyle = '#7a4a00';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(0, -9);
  g.lineTo(6, 7);
  g.lineTo(0, 3.4);
  g.lineTo(-6, 7);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
  g.restore();
  inkText(g, 'N ↑', left + boxSize - 24, top + 14, 12, HUE_CYAN);
}

/**
 * Paints the whole instrument layer. `objective` carries {label,
 * bearingDeg, distance, relDeg} for the next ring or runway 36;
 * red warnings blink against the supplied clock.
 */
export function drawHud(ctx, state, world, w, h, time, objective) {
  // Mission tally pinned to the top-left corner.
  glassPanel(ctx, 18, 16, 252, 118, 14);
  inkText(ctx, 'SENJA RUNWAY', 36, 40, 17, HUE_AMBER, 'left', 800);
  const onFinal = state.phase === 'landing' || state.phase === 'landed';
  const missionLine = onFinal ? 'LAND ON RUNWAY 36' : `RING ${Math.min(state.ringIndex + 1, 8)} OF 8`;
  inkText(ctx, missionLine, 36, 64, 15, HUE_CYAN, 'left');
  // Eight ring pips: green done, gold current, ghost upcoming.
  for (let pip = 0; pip < 8; pip++) {
    const pipX = 44 + pip * 26;
    ctx.beginPath();
    ctx.arc(pipX, 88, 8.5, 0, Math.PI * 2);
    ctx.fillStyle = pip < state.ringIndex ? HUE_GREEN : pip === state.ringIndex ? '#ffd94d' : 'rgba(255,246,230,0.18)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,184,77,0.6)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    inkText(ctx, String(pip + 1), pipX, 89, 10, pip <= state.ringIndex ? '#14202e' : HUE_PAPER);
  }
  const clockMins = Math.max(0, Math.floor(state.timeLeft / 60));
  const clockSecs = Math.max(0, Math.floor(state.timeLeft % 60));
  inkText(ctx, `SCORE ${state.score}`, 36, 116, 16, HUE_PAPER, 'left');
  inkText(ctx, `⏱ ${clockMins}:${String(clockSecs).padStart(2, '0')}`, 252, 116, 16,
    state.timeLeft < 30 ? HUE_RED : HUE_PAPER, 'right');
  if (state.combo > 1) {
    inkText(ctx, `COMBO ×${state.combo}`, 252, 64, 15, '#ffd94d', 'right', 800);
  }

  headingStrip(ctx, state, w, objective ? objective.bearingDeg : null);

  // Objective card floating just under the heading strip.
  if (objective) {
    glassPanel(ctx, w / 2 - 150, 104, 300, 34, 10);
    const steerGlyph = objective.relDeg > 14 ? '➤' : objective.relDeg < -14 ? '➤' : '▲';
    ctx.save();
    if (objective.relDeg < -14) {
      ctx.translate(w / 2 - 128, 121);
      ctx.scale(-1, 1);
      inkText(ctx, steerGlyph, 0, 0, 16, HUE_CYAN);
    } else {
      inkText(ctx, steerGlyph, w / 2 - 128, 121, 16, HUE_CYAN);
    }
    ctx.restore();
    const rangeCaption = objective.distance >= 1000
      ? `${(objective.distance / 1000).toFixed(1)} km`
      : `${Math.round(objective.distance)} m`;
    inkText(ctx, `${objective.label} · ${rangeCaption}`, w / 2 + 8, 122, 16, HUE_PAPER);
  }

  const tapeHeight = Math.min(330, h * 0.46);
  const tapeTop = h * 0.3;
  const stallFloorKt = state.phase === 'landed' || state.mode === 'title' ? null : 54;
  verticalTape(ctx, 18, tapeTop, tapeHeight, state.speed * 1.944, 20, 'AIRSPEED', 'kt', stallFloorKt);
  verticalTape(ctx, w - 110, tapeTop, tapeHeight, state.alt * 3.281, 200, 'ALTITUDE', 'ft');

  // Vertical-speed needle hugging the altitude tape.
  const vsColumnX = w - 140;
  const vsCentreY = tapeTop + tapeHeight / 2;
  glassPanel(ctx, vsColumnX - 8, vsCentreY - 86, 22, 172, 9);
  ctx.strokeStyle = 'rgba(255,246,230,0.6)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(vsColumnX, vsCentreY - 72);
  ctx.lineTo(vsColumnX + 8, vsCentreY - 72);
  ctx.moveTo(vsColumnX, vsCentreY);
  ctx.lineTo(vsColumnX + 10, vsCentreY);
  ctx.moveTo(vsColumnX, vsCentreY + 72);
  ctx.lineTo(vsColumnX + 8, vsCentreY + 72);
  ctx.stroke();
  const vsForNeedle = Math.max(-14, Math.min(14, state.vs));
  ctx.fillStyle = state.vs < -7 ? HUE_RED : HUE_GREEN;
  ctx.beginPath();
  const vsNeedleY = vsCentreY - vsForNeedle * 5.1;
  ctx.moveTo(vsColumnX - 4, vsNeedleY);
  ctx.lineTo(vsColumnX + 12, vsNeedleY - 6);
  ctx.lineTo(vsColumnX + 12, vsNeedleY + 6);
  ctx.closePath();
  ctx.fill();
  inkText(ctx, 'VS', vsColumnX + 3, vsCentreY - 98, 11, HUE_AMBER);
  inkText(ctx, `${state.vs >= 0 ? '+' : ''}${Math.round(state.vs * 196.85)}`, w - 64, tapeTop + tapeHeight + 22, 13,
    state.vs < -7 ? HUE_RED : HUE_PAPER);
  inkText(ctx, 'ft/min', w - 64, tapeTop + tapeHeight + 40, 10, 'rgba(255,246,230,0.7)');

  // Lower-left cluster: attitude ball beside meters and lamps.
  attitudeBall(ctx, 104, h - 118, 64, state);
  glassPanel(ctx, 186, h - 196, 308, 178, 14);
  labelledMeter(ctx, 204, h - 168, 132, state.throttle, 'THR', '#f2762e', `${Math.round(state.throttle * 100)}%`);
  labelledMeter(ctx, 204, h - 138, 132, state.fuel / 100, 'FUEL', state.fuel < 22 ? HUE_RED : '#ffd94d', `${Math.round(state.fuel)}%`);
  labelledMeter(ctx, 204, h - 108, 132, state.hull / 100, 'HULL', state.hull < 35 ? HUE_RED : HUE_GREEN, `${Math.round(state.hull)}%`);
  // Gear / flaps / brake annunciator lamps.
  const paintLamp = (lampX, caption, lit, litColour) => {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(lampX, h - 88, 86, 30, 8);
    ctx.fillStyle = lit ? litColour : 'rgba(255,246,230,0.1)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,184,77,0.45)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.restore();
    inkText(ctx, caption, lampX + 43, h - 72, 14, lit ? '#14202e' : 'rgba(255,246,230,0.65)', 'center', 800);
  };
  paintLamp(204, state.gear > 0.5 ? 'GEAR ▼' : 'GEAR ▲', state.gear > 0.5, HUE_GREEN);
  paintLamp(302, state.flaps > 0.5 ? 'FLAPS ▼' : 'FLAPS', state.flaps > 0.5, '#ffd94d');
  paintLamp(400, state.brake ? 'BRAKE' : '—', state.brake, '#ffb84d');
  inkText(ctx, 'G gear · F flaps · Space brake', 204, h - 38, 12, 'rgba(255,246,230,0.65)', 'left');

  courseMap(ctx, state, world, w - 218, h - 246, 200);

  // Nose reticle at screen centre.
  const reticleY = h * 0.455;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,246,230,0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(w / 2, reticleY, 17, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w / 2 - 30, reticleY);
  ctx.lineTo(w / 2 - 20, reticleY);
  ctx.moveTo(w / 2 + 20, reticleY);
  ctx.lineTo(w / 2 + 30, reticleY);
  ctx.moveTo(w / 2, reticleY - 30);
  ctx.lineTo(w / 2, reticleY - 20);
  ctx.stroke();
  ctx.restore();

  // Warning stack; red ones flash, amber ones stay lit.
  const activeWarnings = [];
  if (state.stall) activeWarnings.push(['⚠ STALL — NOSE DOWN', HUE_RED]);
  if (state.phase === 'landing' && state.gear < 0.5 && state.alt < 240) activeWarnings.push(['⚠ GEAR UP', '#ffb84d']);
  if (state.fuel < 18 && state.phase !== 'landed') activeWarnings.push(['⚠ LOW FUEL', '#ffb84d']);
  if (state.alt < 90 && state.phase === 'rings' && state.vs < -4) activeWarnings.push(['⚠ PULL UP', HUE_RED]);
  activeWarnings.forEach(([warningText, warningColour], slot) => {
    if ((time * 2 + slot * 0.3) % 1 > 0.72 && warningColour === HUE_RED) return;
    const warningY = h * 0.24 + slot * 44;
    glassPanel(ctx, w / 2 - 150, warningY, 300, 38, 10);
    inkText(ctx, warningText, w / 2, warningY + 20, 19, warningColour, 'center', 800);
  });

  // Fading centre toast (ring scored, gear moved, and so on).
  if (state.message && time < state.messageUntil) {
    const toastAlpha = Math.min(1, (state.messageUntil - time) / 0.5);
    ctx.save();
    ctx.globalAlpha = toastAlpha;
    inkText(ctx, state.message, w / 2, h * 0.205, 29, '#ffd94d', 'center', 800);
    ctx.restore();
  }
}
