// Senja Runway instruments, drawn like lit glass: heading strip
// across the top, speed and altitude tapes flanking the view, a
// vertical-speed needle, attitude ball, engine/fuel/hull meters,
// gear/flap/brake lamps, the course map, mission tally and flashing
// warnings. Amber and green ink on smoked panels throughout.

const INK_AMBER = '#ffb84d';
const INK_GREEN = '#5eeaa0';
const INK_CYAN = '#6ee7e0';
const INK_RED = '#ff5a4d';
const INK_PAPER = '#fff6e6';

// A smoked-glass rounded rectangle edged with a thin amber rim.
function panel(g, left, top, width, height, corner = 12) {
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

// Label helper, centred unless told otherwise; every caption on the
// HUD is painted through here.
function label(g, text, cx, cy, px, colour = INK_PAPER, align = 'center', weight = 700) {
  g.save();
  g.font = `${weight} ${px}px "Segoe UI", system-ui, sans-serif`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillStyle = colour;
  g.fillText(text, cx, cy);
  g.restore();
}

const pad3 = (value) => String(Math.round(value)).padStart(3, '0');

// Nearest of the eight compass points for a bearing in degrees.
export function compassLabel(deg) {
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const wrapped = ((deg % 360) + 360) % 360;
  const index = Math.round(wrapped / 45) % 8;
  return points[index];
}

// Scrolling heading strip: cardinal letters, decade ticks, and a bug
// marking the bearing of the next objective.
function drawHeading(g, st, vw, bugBearing) {
  const stripW = Math.min(520, vw * 0.46);
  const stripX = vw / 2 - stripW / 2;
  const stripY = 16;
  panel(g, stripX, stripY, stripW, 52, 12);

  const hdgDeg = ((st.heading * 180 / Math.PI) % 360 + 360) % 360;

  g.save();
  g.beginPath();
  g.roundRect(stripX + 4, stripY + 4, stripW - 8, 44, 9);
  g.clip();

  const pxPerDeg = stripW / 110;
  for (let delta = -70; delta <= 70; delta += 5) {
    const tickDeg = Math.round((hdgDeg + delta) / 5) * 5;
    const offset = ((tickDeg - hdgDeg + 540) % 360) - 180;
    const tickX = vw / 2 + offset * pxPerDeg;
    if (tickX < stripX + 8 || tickX > stripX + stripW - 8) continue;

    const normDeg = ((tickDeg % 360) + 360) % 360;
    const cardinal = normDeg % 45 === 0;

    g.strokeStyle = cardinal ? INK_AMBER : 'rgba(255,246,230,0.55)';
    g.lineWidth = cardinal ? 2.4 : 1.4;
    g.beginPath();
    g.moveTo(tickX, stripY + 40);
    g.lineTo(tickX, stripY + (cardinal ? 28 : 34));
    g.stroke();

    if (cardinal) {
      label(g, compassLabel(normDeg), tickX, stripY + 17, 15, INK_AMBER);
    } else if (normDeg % 30 === 0) {
      label(g, String(normDeg / 10), tickX, stripY + 18, 11, 'rgba(255,246,230,0.8)');
    }
  }

  // Cyan triangle showing where the next objective sits.
  if (bugBearing !== null) {
    const bugOffset = ((bugBearing - hdgDeg + 540) % 360) - 180;
    const clamped = Math.max(
      -stripW / 2 + 14,
      Math.min(stripW / 2 - 14, bugOffset * pxPerDeg),
    );
    const bugX = vw / 2 + clamped;
    g.fillStyle = INK_CYAN;
    g.beginPath();
    g.moveTo(bugX, stripY + 42);
    g.lineTo(bugX + 7, stripY + 50);
    g.lineTo(bugX - 7, stripY + 50);
    g.closePath();
    g.fill();
  }
  g.restore();

  // Fixed caret, with the digital heading readout beneath it.
  g.fillStyle = INK_PAPER;
  g.beginPath();
  g.moveTo(vw / 2 - 8, stripY + 52);
  g.lineTo(vw / 2 + 8, stripY + 52);
  g.lineTo(vw / 2, stripY + 64);
  g.closePath();
  g.fill();

  panel(g, vw / 2 - 46, stripY + 66, 92, 30, 8);
  label(g, `${pad3(hdgDeg)}° ${compassLabel(hdgDeg)}`, vw / 2, stripY + 82, 17, INK_GREEN);
}

// Shared vertical tape: airspeed on the left, altitude on the right.
function drawTape(g, left, top, height, reading, step, caption, unit, dangerBelow = null) {
  panel(g, left, top, 92, height, 12);
  label(g, caption, left + 46, top + 18, 12, INK_AMBER);

  g.save();
  g.beginPath();
  g.roundRect(left + 5, top + 30, 82, height - 78, 8);
  g.clip();

  const centreY = top + 30 + (height - 78) / 2;
  const pxPerUnit = (height - 78) / (step * 7);
  const firstTick = Math.floor((reading - step * 3.5) / step) * step;

  for (let tick = firstTick; tick <= reading + step * 4; tick += step) {
    if (tick < 0) continue;
    const tickY = centreY - (tick - reading) * pxPerUnit;
    const danger = dangerBelow !== null && tick < dangerBelow;

    g.strokeStyle = danger ? INK_RED : 'rgba(255,246,230,0.6)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(left + 14, tickY);
    g.lineTo(left + 30, tickY);
    g.stroke();

    label(g, String(tick), left + 56, tickY, 13, danger ? INK_RED : INK_PAPER);
  }

  if (dangerBelow !== null) {
    const dangerY = centreY - (dangerBelow - reading) * pxPerUnit;
    g.fillStyle = 'rgba(255,90,77,0.22)';
    g.fillRect(left + 5, dangerY, 82, top + height - 48 - dangerY);
  }
  g.restore();

  // Digital readout box pinned under the moving scale.
  const readingDanger = dangerBelow !== null && reading < dangerBelow;
  g.save();
  g.beginPath();
  g.roundRect(left + 8, top + height - 44, 76, 34, 8);
  g.fillStyle = readingDanger ? 'rgba(120,20,16,0.85)' : 'rgba(8,26,22,0.9)';
  g.fill();
  g.strokeStyle = readingDanger ? INK_RED : INK_GREEN;
  g.lineWidth = 1.6;
  g.stroke();
  g.restore();

  label(
    g,
    `${Math.round(reading)}`,
    left + 40,
    top + height - 27,
    21,
    readingDanger ? '#ffd9d4' : INK_GREEN,
  );
  label(g, unit, left + 68, top + height - 24, 11, 'rgba(255,246,230,0.75)');
}

// Attitude ball: sky/ground split, pitch ladder, and a fixed
// aircraft symbol that never moves with the ball.
function drawAttitude(g, cx, cy, radius, st) {
  g.save();
  g.beginPath();
  g.arc(cx, cy, radius, 0, Math.PI * 2);
  g.clip();
  g.translate(cx, cy);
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
  for (const rung of [-20, -10, 10, 20]) {
    const rungY = pitchShift - rung * radius * 0.03;
    const halfSpan = rung % 20 === 0 ? radius * 0.34 : radius * 0.22;
    g.beginPath();
    g.moveTo(-halfSpan, rungY);
    g.lineTo(halfSpan, rungY);
    g.stroke();
  }
  g.restore();

  g.save();
  g.beginPath();
  g.arc(cx, cy, radius, 0, Math.PI * 2);
  g.strokeStyle = 'rgba(255,184,77,0.55)';
  g.lineWidth = 2;
  g.stroke();

  // Amber wings-and-dot symbol, fixed in place.
  g.strokeStyle = INK_AMBER;
  g.lineWidth = 3.4;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(cx - radius * 0.62, cy);
  g.lineTo(cx - radius * 0.2, cy);
  g.lineTo(cx - radius * 0.2, cy + radius * 0.14);
  g.moveTo(cx + radius * 0.62, cy);
  g.lineTo(cx + radius * 0.2, cy);
  g.lineTo(cx + radius * 0.2, cy + radius * 0.14);
  g.stroke();

  g.fillStyle = INK_AMBER;
  g.beginPath();
  g.arc(cx, cy, 3.4, 0, Math.PI * 2);
  g.fill();

  // Bank pointer riding around the top rim.
  const bankAngle = -Math.PI / 2 + st.bank;
  const rimPoint = (angle, dist) => [
    cx + Math.cos(angle) * dist,
    cy + Math.sin(angle) * dist,
  ];
  const [tipX, tipY] = rimPoint(bankAngle, radius - 3);
  const [leftX, leftY] = rimPoint(bankAngle + 0.16, radius - 13);
  const [rightX, rightY] = rimPoint(bankAngle - 0.16, radius - 13);
  g.fillStyle = INK_PAPER;
  g.beginPath();
  g.moveTo(tipX, tipY);
  g.lineTo(leftX, leftY);
  g.lineTo(rightX, rightY);
  g.closePath();
  g.fill();
  g.restore();
}

// Horizontal meter: caption on the left, value on the right.
function drawMeter(g, left, midY, trackW, fraction, caption, fill, valueText) {
  label(g, caption, left, midY, 12, INK_AMBER, 'left');

  const clampedFraction = Math.max(0, Math.min(1, fraction));
  const filledW = Math.max(10, trackW * clampedFraction);

  g.save();
  g.beginPath();
  g.roundRect(left + 62, midY - 8, trackW, 16, 8);
  g.fillStyle = 'rgba(255,246,230,0.14)';
  g.fill();

  g.beginPath();
  g.roundRect(left + 62, midY - 8, filledW, 16, 8);
  g.fillStyle = fill;
  g.fill();

  g.strokeStyle = 'rgba(255,184,77,0.35)';
  g.lineWidth = 1.2;
  g.beginPath();
  g.roundRect(left + 62, midY - 8, trackW, 16, 8);
  g.stroke();
  g.restore();

  label(g, valueText, left + 70 + trackW, midY, 13, INK_PAPER, 'left');
}

// Course map: island blobs, dashed route, ring dots, the runway
// strip, and an own-ship arrow rotated to heading.
function drawMap(g, st, world, left, top, size) {
  panel(g, left, top, size, size + 26, 12);
  label(g, 'COURSE', left + size / 2, top + 14, 12, INK_AMBER);

  const mapTop = top + 26;

  g.save();
  g.beginPath();
  g.roundRect(left + 6, mapTop + 4, size - 12, size - 10, 9);
  g.clip();

  const sea = g.createLinearGradient(0, mapTop, 0, mapTop + size);
  sea.addColorStop(0, '#2c3d6e');
  sea.addColorStop(1, '#1a2a4d');
  g.fillStyle = sea;
  g.fillRect(left, mapTop, size, size);

  // World metres to map pixels, north up.
  const project = (wx, wy) => ({
    x: left + size / 2 + wx * (size / 3400),
    y: mapTop + size - 14 - (wy + 500) * ((size - 30) / 7200),
  });

  for (const island of world.islands) {
    const spot = project(island.x, island.y);
    g.fillStyle = island.volcano > 0 ? '#7d8f5e' : '#3c9455';
    g.beginPath();
    g.ellipse(
      spot.x,
      spot.y,
      island.r * (size / 4300) * 1.15,
      island.r * ((size - 30) / 7200) * 0.8,
      0,
      0,
      Math.PI * 2,
    );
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
  const start = project(0, -60);
  g.moveTo(start.x, start.y);
  for (const ring of world.rings) {
    const spot = project(ring.x, ring.y);
    g.lineTo(spot.x, spot.y);
  }
  const finish = project(world.runway.x, world.runway.y + 300);
  g.lineTo(finish.x, finish.y);
  g.stroke();
  g.setLineDash([]);

  world.rings.forEach((ring, i) => {
    const spot = project(ring.x, ring.y);
    g.beginPath();
    g.arc(spot.x, spot.y, i === st.ringIndex ? 6 : 4, 0, Math.PI * 2);
    if (i < st.ringIndex) g.fillStyle = INK_GREEN;
    else if (i === st.ringIndex) g.fillStyle = '#ffd94d';
    else g.fillStyle = 'rgba(110,231,224,0.8)';
    g.fill();
    g.strokeStyle = 'rgba(10,16,28,0.7)';
    g.lineWidth = 1.2;
    g.stroke();
  });

  // The runway itself, as a short white strip.
  const stripNear = project(world.runway.x, world.runway.y);
  const stripFar = project(world.runway.x, world.runway.y + world.runway.length);
  g.strokeStyle = INK_PAPER;
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(stripNear.x, stripNear.y);
  g.lineTo(stripFar.x, stripFar.y);
  g.stroke();

  // Own-ship arrow.
  const own = project(st.x, st.y);
  g.save();
  g.translate(own.x, own.y);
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
  label(g, 'N ↑', left + size - 24, top + 14, 12, INK_CYAN);
}

/**
 * Paints the whole instrument layer. `objective` carries {label,
 * bearingDeg, distance, relDeg} for the next ring or runway 36;
 * red warnings blink against the supplied clock.
 */
export function drawHud(g, st, world, w, h, time, objective) {
  // Mission tally pinned to the top-left corner.
  panel(g, 18, 16, 252, 118, 14);
  label(g, 'SENJA RUNWAY', 36, 40, 17, INK_AMBER, 'left', 800);

  const onFinal = st.phase === 'landing' || st.phase === 'landed';
  const mission = onFinal
    ? 'LAND ON RUNWAY 36'
    : `RING ${Math.min(st.ringIndex + 1, 8)} OF 8`;
  label(g, mission, 36, 64, 15, INK_CYAN, 'left');

  // Eight ring pips: green done, gold current, ghost upcoming.
  for (let pip = 0; pip < 8; pip++) {
    const pipX = 44 + pip * 26;
    g.beginPath();
    g.arc(pipX, 88, 8.5, 0, Math.PI * 2);
    if (pip < st.ringIndex) g.fillStyle = INK_GREEN;
    else if (pip === st.ringIndex) g.fillStyle = '#ffd94d';
    else g.fillStyle = 'rgba(255,246,230,0.18)';
    g.fill();
    g.strokeStyle = 'rgba(255,184,77,0.6)';
    g.lineWidth = 1.4;
    g.stroke();
    label(g, String(pip + 1), pipX, 89, 10, pip <= st.ringIndex ? '#14202e' : INK_PAPER);
  }

  const mins = Math.max(0, Math.floor(st.timeLeft / 60));
  const secs = Math.max(0, Math.floor(st.timeLeft % 60));
  label(g, `SCORE ${st.score}`, 36, 116, 16, INK_PAPER, 'left');
  label(
    g,
    `⏱ ${mins}:${String(secs).padStart(2, '0')}`,
    252,
    116,
    16,
    st.timeLeft < 30 ? INK_RED : INK_PAPER,
    'right',
  );

  if (st.combo > 1) {
    label(g, `COMBO ×${st.combo}`, 252, 64, 15, '#ffd94d', 'right', 800);
  }

  drawHeading(g, st, w, objective ? objective.bearingDeg : null);

  // Objective card floating just under the heading strip.
  if (objective) {
    panel(g, w / 2 - 150, 104, 300, 34, 10);

    const glyph = Math.abs(objective.relDeg) > 14 ? '➤' : '▲';
    g.save();
    if (objective.relDeg < -14) {
      g.translate(w / 2 - 128, 121);
      g.scale(-1, 1);
      label(g, glyph, 0, 0, 16, INK_CYAN);
    } else {
      label(g, glyph, w / 2 - 128, 121, 16, INK_CYAN);
    }
    g.restore();

    const range = objective.distance >= 1000
      ? `${(objective.distance / 1000).toFixed(1)} km`
      : `${Math.round(objective.distance)} m`;
    label(g, `${objective.label} · ${range}`, w / 2 + 8, 122, 16, INK_PAPER);
  }

  const tapeH = Math.min(330, h * 0.46);
  const tapeTop = h * 0.3;
  const stallKt = st.phase === 'landed' || st.mode === 'title' ? null : 54;
  drawTape(g, 18, tapeTop, tapeH, st.speed * 1.944, 20, 'AIRSPEED', 'kt', stallKt);
  drawTape(g, w - 110, tapeTop, tapeH, st.alt * 3.281, 200, 'ALTITUDE', 'ft');

  // Vertical-speed needle hugging the altitude tape.
  const vsX = w - 140;
  const vsMidY = tapeTop + tapeH / 2;
  panel(g, vsX - 8, vsMidY - 86, 22, 172, 9);

  g.strokeStyle = 'rgba(255,246,230,0.6)';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(vsX, vsMidY - 72);
  g.lineTo(vsX + 8, vsMidY - 72);
  g.moveTo(vsX, vsMidY);
  g.lineTo(vsX + 10, vsMidY);
  g.moveTo(vsX, vsMidY + 72);
  g.lineTo(vsX + 8, vsMidY + 72);
  g.stroke();

  const needleVs = Math.max(-14, Math.min(14, st.vs));
  const needleY = vsMidY - needleVs * 5.1;
  g.fillStyle = st.vs < -7 ? INK_RED : INK_GREEN;
  g.beginPath();
  g.moveTo(vsX - 4, needleY);
  g.lineTo(vsX + 12, needleY - 6);
  g.lineTo(vsX + 12, needleY + 6);
  g.closePath();
  g.fill();

  label(g, 'VS', vsX + 3, vsMidY - 98, 11, INK_AMBER);
  label(
    g,
    `${st.vs >= 0 ? '+' : ''}${Math.round(st.vs * 196.85)}`,
    w - 64,
    tapeTop + tapeH + 22,
    13,
    st.vs < -7 ? INK_RED : INK_PAPER,
  );
  label(g, 'ft/min', w - 64, tapeTop + tapeH + 40, 10, 'rgba(255,246,230,0.7)');

  // Lower-left cluster: attitude ball beside meters and lamps.
  drawAttitude(g, 104, h - 118, 64, st);
  panel(g, 186, h - 196, 308, 178, 14);

  drawMeter(g, 204, h - 168, 132, st.throttle, 'THR', '#f2762e',
    `${Math.round(st.throttle * 100)}%`);
  drawMeter(g, 204, h - 138, 132, st.fuel / 100, 'FUEL',
    st.fuel < 22 ? INK_RED : '#ffd94d', `${Math.round(st.fuel)}%`);
  drawMeter(g, 204, h - 108, 132, st.hull / 100, 'HULL',
    st.hull < 35 ? INK_RED : INK_GREEN, `${Math.round(st.hull)}%`);

  // Gear / flaps / brake annunciator lamps.
  const lamp = (lampX, caption, lit, litColour) => {
    g.save();
    g.beginPath();
    g.roundRect(lampX, h - 88, 86, 30, 8);
    g.fillStyle = lit ? litColour : 'rgba(255,246,230,0.1)';
    g.fill();
    g.strokeStyle = 'rgba(255,184,77,0.45)';
    g.lineWidth = 1.3;
    g.stroke();
    g.restore();
    label(
      g,
      caption,
      lampX + 43,
      h - 72,
      14,
      lit ? '#14202e' : 'rgba(255,246,230,0.65)',
      'center',
      800,
    );
  };
  lamp(204, st.gear > 0.5 ? 'GEAR ▼' : 'GEAR ▲', st.gear > 0.5, INK_GREEN);
  lamp(302, st.flaps > 0.5 ? 'FLAPS ▼' : 'FLAPS', st.flaps > 0.5, '#ffd94d');
  lamp(400, st.brake ? 'BRAKE' : '—', st.brake, '#ffb84d');

  label(g, 'G gear · F flaps · Space brake', 204, h - 38, 12,
    'rgba(255,246,230,0.65)', 'left');

  drawMap(g, st, world, w - 218, h - 246, 200);

  // Nose reticle at screen centre.
  const reticleY = h * 0.455;
  g.save();
  g.strokeStyle = 'rgba(255,246,230,0.75)';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(w / 2, reticleY, 17, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.moveTo(w / 2 - 30, reticleY);
  g.lineTo(w / 2 - 20, reticleY);
  g.moveTo(w / 2 + 20, reticleY);
  g.lineTo(w / 2 + 30, reticleY);
  g.moveTo(w / 2, reticleY - 30);
  g.lineTo(w / 2, reticleY - 20);
  g.stroke();
  g.restore();

  // Warning stack; red ones flash, amber ones stay lit.
  const warnings = [];
  if (st.stall) warnings.push(['⚠ STALL — NOSE DOWN', INK_RED]);
  if (st.phase === 'landing' && st.gear < 0.5 && st.alt < 240) {
    warnings.push(['⚠ GEAR UP', '#ffb84d']);
  }
  if (st.fuel < 18 && st.phase !== 'landed') warnings.push(['⚠ LOW FUEL', '#ffb84d']);
  if (st.alt < 90 && st.phase === 'rings' && st.vs < -4) {
    warnings.push(['⚠ PULL UP', INK_RED]);
  }

  warnings.forEach(([text, colour], slot) => {
    if ((time * 2 + slot * 0.3) % 1 > 0.72 && colour === INK_RED) return;
    const warnY = h * 0.24 + slot * 44;
    panel(g, w / 2 - 150, warnY, 300, 38, 10);
    label(g, text, w / 2, warnY + 20, 19, colour, 'center', 800);
  });

  // Fading centre toast (ring scored, gear moved, and so on).
  if (st.message && time < st.messageUntil) {
    const alpha = Math.min(1, (st.messageUntil - time) / 0.5);
    g.save();
    g.globalAlpha = alpha;
    label(g, st.message, w / 2, h * 0.205, 29, '#ffd94d', 'center', 800);
    g.restore();
  }
}
