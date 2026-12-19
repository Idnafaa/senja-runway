// Senja Runway scene renderer (chase camera).
// World axes: x runs east, y runs north, altitude points up.
// A tiny perspective projector turns that flat map into the dusk
// picture: banded sky, glittering sea, green isles, lit gates and
// the home strip waiting at the end of the course.

const TAU = Math.PI + Math.PI;

export const wrapAngle = (aRad) => Math.atan2(Math.sin(aRad), Math.cos(aRad));

/**
 * Build the camera for one frame. Heading zero faces north and
 * increases toward east. The eye sits behind and above the plane;
 * pitch slides the horizon, while bank roll is applied by callers.
 */
export function makeCamera(plane, vw, vh) {
  const aheadX = Math.sin(plane.heading);
  const aheadY = Math.cos(plane.heading);
  const rightX = Math.cos(plane.heading);
  const rightY = -Math.sin(plane.heading);
  const camX = plane.x - aheadX * 42;
  const camY = plane.y - aheadY * 42;
  const camAlt = plane.alt + 13;
  const focalPx = vh * 1.02;
  const horizonY = vh * 0.455 + plane.pitch * focalPx * 0.62;
  const centreX = vw / 2;

  const toCam = (worldX, worldY, worldAlt) => {
    const deltaX = worldX - camX;
    const deltaY = worldY - camY;
    return {
      fwd: deltaX * aheadX + deltaY * aheadY,
      right: deltaX * rightX + deltaY * rightY,
      up: worldAlt - camAlt,
    };
  };

  const project = (worldX, worldY, worldAlt) => {
    const camPt = toCam(worldX, worldY, worldAlt);
    if (camPt.fwd < 6) return null;
    return {
      x: centreX + (camPt.right / camPt.fwd) * focalPx,
      y: horizonY - (camPt.up / camPt.fwd) * focalPx,
      fwd: camPt.fwd,
      scale: focalPx / camPt.fwd,
    };
  };

  // Project a polygon, clipping it against the near plane first
  // (Sutherland style) so shapes crossing the camera stay sane.
  const projectPoly = (verts) => {
    const camPts = verts.map((v) => toCam(v.x, v.y, v.alt ?? 0));
    const nearDist = 14;
    const clipped = [];
    camPts.forEach((here, i) => {
      const nextPt = camPts[(i + 1) % camPts.length];
      const hereIn = here.fwd >= nearDist;
      if (hereIn) clipped.push(here);
      if (hereIn !== (nextPt.fwd >= nearDist)) {
        const blend = (nearDist - here.fwd) / (nextPt.fwd - here.fwd);
        clipped.push({
          fwd: nearDist,
          right: here.right + (nextPt.right - here.right) * blend,
          up: here.up + (nextPt.up - here.up) * blend,
        });
      }
    });
    if (clipped.length < 3) return null;
    return clipped.map((camPt) => ({
      x: centreX + (camPt.right / camPt.fwd) * focalPx,
      y: horizonY - (camPt.up / camPt.fwd) * focalPx,
    }));
  };

  return {
    project,
    projectPoly,
    toCam,
    focal: focalPx,
    horizon: horizonY,
    cx: centreX,
    dirX: aheadX,
    dirY: aheadY,
  };
}

function traceOutline(ctx, pts) {
  ctx.beginPath();
  pts.forEach((p, i) => {
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
}

function fillPoly(ctx, pts, fill) {
  if (!pts || pts.length < 3) return;
  traceOutline(ctx, pts);
  ctx.fillStyle = fill;
  ctx.fill();
}

function strokePoly(ctx, pts, stroke, widthPx) {
  if (!pts || pts.length < 2) return;
  traceOutline(ctx, pts);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = widthPx;
  ctx.stroke();
}

function applyStops(grad, stopList) {
  for (const [offset, fill] of stopList) grad.addColorStop(offset, fill);
  return grad;
}

// Sky bands, early stars, the western sun and distant ridges.
function drawSky(ctx, cam, plane, vw, vh, tSec) {
  const skyFill = applyStops(
    ctx.createLinearGradient(0, 0, 0, cam.horizon + vh * 0.12),
    [
      [0, '#241a4d'], [0.34, '#5b2a63'], [0.62, '#b84a5e'],
      [0.85, '#f2762e'], [1, '#ffc46b'],
    ],
  );
  ctx.fillStyle = skyFill;
  ctx.fillRect(0, -vh * 0.4, vw, cam.horizon + vh * 0.55);

  ctx.save();
  for (let i = 0; i < 70; i++) {
    const sx =
      (((i * 173.3 + plane.heading * -260) % (vw + 80)) + vw + 80) %
        (vw + 80) -
      40;
    const sy = (i * 97.7) % (vh * 0.3);
    const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(tSec * 0.9 + i * 1.7));
    ctx.globalAlpha = twinkle * Math.max(0, 1 - sy / (vh * 0.32)) * 0.85;
    ctx.fillStyle = '#ffeedd';
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.restore();

  // The sun sits west-northwest; banking the nose sweeps it sideways.
  const sunAzimuth = -1.92;
  const sunOffset = wrapAngle(sunAzimuth - plane.heading);
  if (Math.abs(sunOffset) < 1.35) {
    const sunCx = cam.cx + Math.tan(sunOffset) * cam.focal;
    const sunCy = cam.horizon - vh * 0.115;
    const haloFill = applyStops(
      ctx.createRadialGradient(sunCx, sunCy, 0, sunCx, sunCy, vh * 0.42),
      [
        [0, 'rgba(255,214,140,0.95)'], [0.16, 'rgba(255,160,80,0.55)'],
        [0.5, 'rgba(242,118,46,0.16)'], [1, 'rgba(242,118,46,0)'],
      ],
    );
    ctx.fillStyle = haloFill;
    ctx.fillRect(sunCx - vh * 0.45, sunCy - vh * 0.45, vh * 0.9, vh * 0.9);
    for (const [discFrac, discFill] of [[0.052, '#fff0c0'], [0.04, '#fffbe8']]) {
      ctx.beginPath();
      ctx.arc(sunCx, sunCy, vh * discFrac, 0, TAU);
      ctx.fillStyle = discFill;
      ctx.fill();
    }
  }

  ctx.save();
  ctx.fillStyle = 'rgba(58,32,74,0.5)';
  for (const sideSign of [-1, 1]) {
    const ridgeFootY = cam.horizon + 2;
    const ridgeFromX = sideSign < 0 ? -60 : vw * 0.62;
    ctx.beginPath();
    ctx.moveTo(ridgeFromX, ridgeFootY);
    for (let stepI = 0; stepI <= 6; stepI++) {
      const rx = ridgeFromX + stepI * vw * 0.075;
      const ry =
        ridgeFootY -
        (Math.sin(stepI * 2.3 + sideSign * 4 + plane.heading * 2) * 0.5 +
          0.72) *
          vh *
          0.045;
      ctx.lineTo(rx, ry);
    }
    ctx.lineTo(sideSign < 0 ? vw * 0.4 : vw + 60, ridgeFootY);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// Sea wash, the sun-glitter lane and shimmering wave dashes.
function drawOcean(ctx, cam, plane, world, vw, vh, tSec) {
  const seaFill = applyStops(
    ctx.createLinearGradient(0, cam.horizon, 0, vh * 1.25),
    [
      [0, '#c96a63'], [0.12, '#8a5578'],
      [0.38, '#3d4a7d'], [1, '#17294d'],
    ],
  );
  ctx.fillStyle = seaFill;
  ctx.fillRect(-vw * 0.3, cam.horizon, vw * 1.6, vh * 1.1);

  const sunOffset = wrapAngle(-1.92 - plane.heading);
  if (Math.abs(sunOffset) < 1.1) {
    const laneCx = cam.cx + Math.tan(sunOffset) * cam.focal;
    const laneFill = applyStops(
      ctx.createLinearGradient(0, cam.horizon, 0, vh),
      [[0, 'rgba(255,196,107,0.5)'], [1, 'rgba(255,150,70,0.05)']],
    );
    ctx.fillStyle = laneFill;
    ctx.beginPath();
    ctx.moveTo(laneCx - 26, cam.horizon);
    ctx.lineTo(laneCx + 26, cam.horizon);
    ctx.lineTo(laneCx + vw * 0.17, vh * 1.05);
    ctx.lineTo(laneCx - vw * 0.17, vh * 1.05);
    ctx.closePath();
    ctx.fill();
  }

  ctx.save();
  ctx.lineCap = 'round';
  for (const glint of world.sparkles) {
    const at = cam.project(glint.x, glint.y, 0);
    if (!at || at.fwd > 4200 || at.x < -80 || at.x > vw + 80 || at.y > vh + 30) {
      continue;
    }
    const shimmerAmt = 0.5 + 0.5 * Math.sin(tSec * 2.4 + glint.phase);
    const dashW = Math.max(2, glint.len * at.scale * 0.55);
    ctx.globalAlpha = 0.12 + shimmerAmt * 0.4 * Math.min(1, 900 / at.fwd);
    ctx.strokeStyle = at.fwd < 1400 ? '#ffd9a0' : '#ffb98a';
    ctx.lineWidth = Math.max(1, 2.4 * at.scale);
    ctx.beginPath();
    ctx.moveTo(at.x - dashW / 2, at.y);
    ctx.lineTo(at.x + dashW / 2, at.y);
    ctx.stroke();
  }
  ctx.restore();
}

const ISLE_GREENS = [
  ['#2e7d46', '#256b3a', '#3c9455'],
  ['#35854a', '#2a7040', '#47a35e'],
  ['#2a7a52', '#216644', '#3a9668'],
];
const FIELD_TONES = ['#8fce62', '#c9d95e', '#6fb84e', '#a8d86a', '#e0cf6a'];

// Grow/shrink a coastline about the island centre, lifted to an altitude.
function coastAt(isle, growBy, liftAlt) {
  return isle.coast.map((p) => ({
    x: isle.x + (p.x - isle.x) * growBy,
    y: isle.y + (p.y - isle.y) * growBy,
    alt: liftAlt,
  }));
}

// One island, back to front: reef, beach, plateau, fields, volcano,
// canopy blobs and the evening town lights.
function drawIsland(ctx, cam, isle, tSec) {
  const centreCam = cam.toCam(isle.x, isle.y, 0);
  if (centreCam.fwd < -isle.r * 1.6 || centreCam.fwd > 5600) return;
  if (Math.abs(centreCam.right) > centreCam.fwd * 1.9 + isle.r * 2) return;
  const greens = ISLE_GREENS[isle.tint % 3];

  fillPoly(ctx, cam.projectPoly(coastAt(isle, 1.14, 0)), 'rgba(64,190,178,0.4)');
  fillPoly(
    ctx,
    cam.projectPoly(isle.coast.map((p) => ({ ...p, alt: 2 }))),
    '#e8cf9a',
  );
  fillPoly(ctx, cam.projectPoly(coastAt(isle, 0.93, 20)), greens[1]);
  fillPoly(ctx, cam.projectPoly(coastAt(isle, 0.78, 26)), greens[0]);

  // Rice-terrace rectangles, each rotated a little.
  for (const plot of isle.patches) {
    const rotCos = Math.cos(plot.rot);
    const rotSin = Math.sin(plot.rot);
    const plotVerts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(
      ([uSign, vSign]) => ({
        x: plot.x + ((uSign * plot.w) / 2) * rotCos - ((vSign * plot.h) / 2) * rotSin,
        y: plot.y + ((uSign * plot.w) / 2) * rotSin + ((vSign * plot.h) / 2) * rotCos,
        alt: 28,
      }),
    );
    fillPoly(
      ctx,
      cam.projectPoly(plotVerts),
      FIELD_TONES[(plot.tone * FIELD_TONES.length) | 0],
    );
  }

  // Volcano cone, pale summit cap and slow smoke puffs.
  if (isle.volcano > 0) {
    const coneHalfW = isle.r * 0.52;
    const peak = cam.project(isle.x, isle.y, isle.volcano);
    if (peak) {
      const footL = cam.project(isle.x - coneHalfW, isle.y - coneHalfW * 0.3, 18);
      const footR = cam.project(isle.x + coneHalfW, isle.y - coneHalfW * 0.3, 18);
      const footM = cam.project(isle.x, isle.y - coneHalfW * 0.55, 18);
      if (footL && footR && footM) {
        fillPoly(ctx, [footL, peak, footM], '#4a5d4e');
        fillPoly(ctx, [footM, peak, footR], '#6d7f5e');
        const capL = {
          x: peak.x + (footL.x - peak.x) * 0.3,
          y: peak.y + (footL.y - peak.y) * 0.3,
        };
        const capR = {
          x: peak.x + (footR.x - peak.x) * 0.3,
          y: peak.y + (footR.y - peak.y) * 0.3,
        };
        const capM = { x: peak.x, y: peak.y + (footM.y - peak.y) * 0.34 };
        fillPoly(ctx, [capL, peak, capM], '#f6ead8');
        fillPoly(ctx, [capM, peak, capR], '#fffaf0');
        ctx.save();
        for (let puffI = 0; puffI < 4; puffI++) {
          const driftAmt = (tSec * 9 + puffI * 17) % 68;
          ctx.globalAlpha = 0.32 * (1 - driftAmt / 68);
          ctx.fillStyle = '#f2e4e0';
          ctx.beginPath();
          ctx.ellipse(
            peak.x + driftAmt * 0.8,
            peak.y - 8 - driftAmt * 0.55,
            7 + driftAmt * 0.32,
            4.5 + driftAmt * 0.18,
            0,
            0,
            TAU,
          );
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  // Tree canopy, drawn only when near enough to read as blobs.
  if (centreCam.fwd < 2600) {
    for (const tree of isle.trees) {
      const at = cam.project(tree.x, tree.y, 34);
      if (!at) continue;
      const blobR = Math.max(1.2, 13 * tree.s * at.scale);
      if (blobR > 42) continue;
      ctx.fillStyle = greens[2];
      ctx.beginPath();
      ctx.ellipse(at.x, at.y, blobR, blobR * 0.72, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,190,110,0.35)';
      ctx.beginPath();
      ctx.ellipse(
        at.x + blobR * 0.3,
        at.y - blobR * 0.28,
        blobR * 0.55,
        blobR * 0.36,
        0,
        0,
        TAU,
      );
      ctx.fill();
    }
  }

  // Town lights coming on for the evening.
  for (const bulb of isle.lights) {
    const at = cam.project(bulb.x, bulb.y, 30);
    if (!at || at.fwd > 3400) continue;
    const flickerAmt = 0.65 + 0.35 * Math.sin(tSec * 3 + bulb.warm * 20);
    ctx.save();
    ctx.globalAlpha = flickerAmt * Math.min(1, 1600 / Math.max(at.fwd, 1));
    ctx.fillStyle = bulb.warm > 0.5 ? '#ffd27a' : '#fff3c4';
    const bulbR = Math.max(1, 3.2 * at.scale);
    ctx.beginPath();
    ctx.arc(at.x, at.y, Math.min(bulbR, 4), 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

// Axis-aligned painted rectangle lying on the strip plane (alt 25).
function stripRect(cam, midX, yNear, halfW, yFar) {
  return cam.projectPoly([
    { x: midX - halfW, y: yNear, alt: 25 },
    { x: midX + halfW, y: yNear, alt: 25 },
    { x: midX + halfW, y: yFar, alt: 25 },
    { x: midX - halfW, y: yFar, alt: 25 },
  ]);
}

// Home strip: asphalt, piano keys, centreline dashes, edge lights,
// the painted 36, plus approach strobes and PAPI on final.
function drawRunway(ctx, cam, strip, tSec, onFinal) {
  const baseX = strip.x;
  const baseY = strip.y;
  const stripLen = strip.length;
  const stripWid = strip.width;
  const halfWid = stripWid / 2;
  const tarmac = cam.projectPoly([
    { x: baseX - halfWid, y: baseY, alt: 24 },
    { x: baseX + halfWid, y: baseY, alt: 24 },
    { x: baseX + halfWid, y: baseY + stripLen, alt: 24 },
    { x: baseX - halfWid, y: baseY + stripLen, alt: 24 },
  ]);
  if (!tarmac) return;
  fillPoly(ctx, tarmac, '#2c3138');
  strokePoly(ctx, tarmac, 'rgba(255,248,234,0.85)', 2);

  for (let keyI = 0; keyI < 6; keyI++) {
    const keyMidX = baseX - halfWid + 7 + keyI * ((stripWid - 14) / 5);
    fillPoly(ctx, stripRect(cam, keyMidX, baseY + 8, 2.2, baseY + 52), '#f5f2e8');
  }
  for (const barGap of [120, 190]) {
    for (const sideSign of [-1, 1]) {
      fillPoly(
        ctx,
        stripRect(cam, baseX + sideSign * 13, baseY + barGap, 3, baseY + barGap + 42),
        '#e8e4d8',
      );
    }
  }
  for (let dashGap = 80; dashGap < stripLen - 40; dashGap += 74) {
    fillPoly(
      ctx,
      stripRect(cam, baseX, baseY + dashGap, 1.6, baseY + dashGap + 36),
      '#f5f2e8',
    );
  }

  // Runway designator, squashed by perspective on short final.
  const digitsNearPt = cam.project(baseX, baseY + 86, 25);
  const digitsFarPt = cam.project(baseX, baseY + 150, 25);
  if (digitsNearPt && digitsFarPt && digitsNearPt.fwd < 1600) {
    ctx.save();
    ctx.translate(digitsNearPt.x, digitsNearPt.y);
    ctx.scale(1, Math.max(0.24, (digitsNearPt.y - digitsFarPt.y) / 64));
    ctx.fillStyle = '#f5f2e8';
    ctx.font = `800 ${Math.min(64, 900 * digitsNearPt.scale)}px "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('36', 0, 0);
    ctx.restore();
  }

  for (let lampGap = 0; lampGap <= stripLen; lampGap += 76) {
    for (const sideSign of [-1, 1]) {
      const at = cam.project(baseX + sideSign * (halfWid + 5), baseY + lampGap, 27);
      if (!at) continue;
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = lampGap > stripLen - 160 ? '#ffcf5e' : '#ffe9a8';
      ctx.beginPath();
      ctx.arc(at.x, at.y, Math.max(1.2, Math.min(4.5, 4 * at.scale)), 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  if (!onFinal) return;
  // Sequenced strobes chasing toward the threshold.
  for (let strobeI = 1; strobeI <= 7; strobeI++) {
    const at = cam.project(baseX, baseY - strobeI * 62, 26);
    if (!at) continue;
    const chasePhase = (((tSec * 2.2 - strobeI * 0.16) % 1) + 1) % 1;
    ctx.save();
    ctx.globalAlpha = chasePhase < 0.16 ? 1 : 0.28;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(at.x, at.y, Math.max(1.6, Math.min(6, 5.5 * at.scale)), 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  // PAPI boxes beside the touchdown zone: two white, two red.
  for (let papiI = 0; papiI < 4; papiI++) {
    const at = cam.project(baseX - halfWid - 22 - papiI * 9, baseY + 130, 27);
    if (!at) continue;
    ctx.fillStyle = papiI < 2 ? '#ffffff' : '#ff4444';
    ctx.beginPath();
    ctx.arc(at.x, at.y, Math.max(1.6, Math.min(5, 4.6 * at.scale)), 0, TAU);
    ctx.fill();
  }
}

// One mission gate: glowing hoop; the next gate also gets a beacon
// pillar, orbiting chevrons and its number, cleared gates a tick.
function drawRing(ctx, cam, gate, gateState, tSec, gateI) {
  const centre = cam.project(gate.x, gate.y, gate.alt);
  if (!centre || centre.fwd > 5200) return;
  const rimPts = [];
  for (let segI = 0; segI <= 40; segI++) {
    const segA = (segI / 40) * TAU;
    const rimPt = cam.project(
      gate.x + Math.cos(segA) * gate.r,
      gate.y,
      gate.alt + Math.sin(segA) * gate.r,
    );
    if (!rimPt) return;
    rimPts.push(rimPt);
  }
  const pulseAmt = 0.5 + 0.5 * Math.sin(tSec * 3.2);
  const styleByState = {
    next: {
      core: '#ffd94d',
      glow: `rgba(255,180,40,${0.34 + pulseAmt * 0.3})`,
      width: 7,
    },
    later: { core: 'rgba(94,234,212,0.85)', glow: 'rgba(45,212,191,0.2)', width: 4 },
    done: { core: 'rgba(110,231,140,0.5)', glow: 'rgba(74,222,128,0.12)', width: 3.5 },
  };
  const gateLook = styleByState[gateState];

  if (gateState === 'next') {
    const pillarTopPt = cam.project(gate.x, gate.y, gate.alt + 420);
    const pillarFootPt = cam.project(gate.x, gate.y, 0);
    if (pillarTopPt && pillarFootPt) {
      const pillarFill = applyStops(
        ctx.createLinearGradient(0, pillarTopPt.y, 0, pillarFootPt.y),
        [
          [0, 'rgba(255,210,80,0)'], [0.55, 'rgba(255,210,80,0.3)'],
          [1, 'rgba(255,210,80,0.02)'],
        ],
      );
      ctx.fillStyle = pillarFill;
      const pillarHalfW = Math.max(3, gate.r * 0.24 * centre.scale);
      ctx.fillRect(
        centre.x - pillarHalfW,
        pillarTopPt.y,
        pillarHalfW + pillarHalfW,
        pillarFootPt.y - pillarTopPt.y,
      );
    }
  }

  ctx.save();
  ctx.lineJoin = 'round';
  const strokeRim = (stroke, widthPx) => {
    ctx.beginPath();
    rimPts.forEach((rimPt, i) => {
      if (i === 0) ctx.moveTo(rimPt.x, rimPt.y);
      else ctx.lineTo(rimPt.x, rimPt.y);
    });
    ctx.closePath();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = widthPx;
    ctx.stroke();
  };
  const rimScale = Math.max(0.5, Math.min(1.6, centre.scale));
  strokeRim(gateLook.glow, gateLook.width * 3.1 * rimScale);
  strokeRim(gateLook.core, gateLook.width * rimScale);

  if (gateState === 'next') {
    ctx.fillStyle = '#fff3c4';
    for (let chevI = 0; chevI < 4; chevI++) {
      const chevA = tSec * 1.6 + (chevI * Math.PI) / 2;
      const chevCx = centre.x + Math.cos(chevA) * gate.r * centre.scale;
      const chevCy = centre.y - Math.sin(chevA) * gate.r * centre.scale;
      const chevSize = Math.max(3, 9 * centre.scale);
      ctx.beginPath();
      ctx.moveTo(chevCx, chevCy - chevSize);
      ctx.lineTo(chevCx + chevSize * 0.8, chevCy + chevSize * 0.7);
      ctx.lineTo(chevCx - chevSize * 0.8, chevCy + chevSize * 0.7);
      ctx.closePath();
      ctx.fill();
    }
    ctx.font = `800 ${Math.max(13, Math.min(30, 34 * centre.scale))}px "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff8ea';
    ctx.strokeStyle = 'rgba(90,50,0,0.65)';
    ctx.lineWidth = 4;
    const gateText = String(gateI + 1);
    ctx.strokeText(gateText, centre.x, centre.y + 8);
    ctx.fillText(gateText, centre.x, centre.y + 8);
  }

  if (gateState === 'done') {
    ctx.strokeStyle = 'rgba(190,255,205,0.85)';
    ctx.lineWidth = Math.max(2, 5 * centre.scale);
    ctx.beginPath();
    const tickSize = gate.r * 0.42 * centre.scale;
    ctx.moveTo(centre.x - tickSize, centre.y);
    ctx.lineTo(centre.x - tickSize * 0.25, centre.y + tickSize * 0.75);
    ctx.lineTo(centre.x + tickSize, centre.y - tickSize * 0.8);
    ctx.stroke();
  }
  ctx.restore();
}

// Sunset puffball clouds, far ones first, drifting slowly east.
function drawClouds(ctx, cam, world, vw, vh, tSec) {
  const driftAmt = (tSec * 6) % 400;
  const farFirst = world.clouds
    .map((cloud) => ({ cloud, local: cam.toCam(cloud.x + driftAmt, cloud.y, cloud.alt) }))
    .filter(({ local }) => local.fwd > 60 && local.fwd < 6500)
    .sort((a, b) => b.local.fwd - a.local.fwd);

  for (const { cloud } of farFirst) {
    const at = cam.project(cloud.x + driftAmt, cloud.y, cloud.alt);
    if (
      !at || at.x < -vw * 0.4 || at.x > vw * 1.4 ||
      at.y < -vh * 0.3 || at.y > vh * 1.1
    ) {
      continue;
    }
    const cloudR = cloud.scale * at.scale;
    if (cloudR < 4) continue;
    for (let puffI = 0; puffI < cloud.puffs; puffI++) {
      const puffSide = (puffI / (cloud.puffs - 1) - 0.5) * cloudR * 1.7;
      const puffRise = Math.sin(puffI * 2.1 + cloud.seed) * cloudR * 0.16;
      const puffR =
        cloudR * (0.42 + 0.3 * Math.sin(puffI * 1.3 + cloud.seed) ** 2);
      const puffFill = applyStops(
        ctx.createRadialGradient(
          at.x + puffSide,
          at.y - puffRise - puffR * 0.35,
          puffR * 0.1,
          at.x + puffSide,
          at.y - puffRise,
          puffR,
        ),
        [
          [0, 'rgba(255,226,196,0.78)'], [0.55, 'rgba(244,164,140,0.52)'],
          [1, 'rgba(150,90,130,0)'],
        ],
      );
      ctx.fillStyle = puffFill;
      ctx.beginPath();
      ctx.ellipse(at.x + puffSide, at.y - puffRise, puffR, puffR * 0.58, 0, 0, TAU);
      ctx.fill();
    }
  }
}

// Little flapping birds crossing the course.
function drawBirds(ctx, cam, world, tSec) {
  ctx.save();
  ctx.strokeStyle = 'rgba(38,26,48,0.85)';
  ctx.lineCap = 'round';
  for (const bird of world.birds) {
    const birdWorldX =
      bird.x + Math.sin(tSec * 0.11 + bird.phase) * 160 + ((tSec * bird.drift) % 300);
    const at = cam.project(
      birdWorldX,
      bird.y,
      bird.alt + Math.sin(tSec * 0.7 + bird.phase) * 9,
    );
    if (!at || at.fwd > 2400) continue;
    const spanPx = Math.max(2.5, 15 * at.scale);
    if (spanPx > 26) continue;
    const flapRise = Math.sin(tSec * 7 + bird.phase * 3) * spanPx * 0.55;
    ctx.lineWidth = Math.max(1.1, 2.2 * at.scale);
    ctx.beginPath();
    ctx.moveTo(at.x - spanPx, at.y - flapRise);
    ctx.quadraticCurveTo(at.x - spanPx * 0.4, at.y + spanPx * 0.16, at.x, at.y);
    ctx.quadraticCurveTo(
      at.x + spanPx * 0.4,
      at.y + spanPx * 0.16,
      at.x + spanPx,
      at.y - flapRise,
    );
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Paint one whole-world frame. Scenery rolls gently against bank so
 * turns read as turns; the caller draws the aircraft afterwards,
 * banked on its own. Hands back the camera used for this frame.
 */
export function drawWorld(ctx, plane, world, vw, vh, tSec) {
  const cam = makeCamera(plane, vw, vh);
  ctx.save();
  ctx.translate(vw / 2, vh * 0.52);
  ctx.rotate(-plane.bank * 0.52);
  ctx.translate(-vw / 2, -vh * 0.52);

  const clipPad = Math.max(vw, vh) * 0.45;
  ctx.save();
  ctx.beginPath();
  ctx.rect(-clipPad, -clipPad, vw + clipPad * 2, vh + clipPad * 2);
  ctx.clip();

  drawSky(ctx, cam, plane, vw, vh, tSec);
  drawOcean(ctx, cam, plane, world, vw, vh, tSec);

  const islesFarFirst = [...world.islands].sort((isleA, isleB) => {
    const distSqA = (isleA.x - plane.x) ** 2 + (isleA.y - plane.y) ** 2;
    const distSqB = (isleB.x - plane.x) ** 2 + (isleB.y - plane.y) ** 2;
    return distSqB - distSqA;
  });
  for (const isle of islesFarFirst) drawIsland(ctx, cam, isle, tSec);
  drawRunway(
    ctx,
    cam,
    world.runway,
    tSec,
    plane.phase === 'landing' || plane.phase === 'landed',
  );

  // Soft shadow blob travelling under the aircraft.
  const shadowAt = cam.project(plane.x, plane.y, 4);
  if (shadowAt && plane.alt < 520) {
    ctx.save();
    ctx.globalAlpha = 0.34 * (1 - plane.alt / 560);
    ctx.fillStyle = '#10182e';
    ctx.beginPath();
    ctx.ellipse(
      shadowAt.x,
      shadowAt.y,
      Math.max(6, 46 * shadowAt.scale),
      Math.max(2.5, 13 * shadowAt.scale),
      0,
      0,
      TAU,
    );
    ctx.fill();
    ctx.restore();
  }

  world.rings.forEach((gate, gateI) => {
    const gateState =
      gateI < plane.ringIndex ? 'done' : gateI === plane.ringIndex ? 'next' : 'later';
    const onFinal = plane.phase === 'landing' || plane.phase === 'landed';
    if (onFinal && gateState !== 'done') return;
    drawRing(ctx, cam, gate, gateState, tSec, gateI);
  });

  drawBirds(ctx, cam, world, tSec);
  drawClouds(ctx, cam, world, vw, vh, tSec);
  ctx.restore();
  ctx.restore();
  return cam;
}
