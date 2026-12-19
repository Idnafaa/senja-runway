// Senja Runway — chase view rendering.
// A small perspective projector maps the flat island map (x east,
// y north, altitude up) onto a dusk scene: layered sky, ocean glitter,
// green islands, glowing gates and the home strip.

const FULL_TURN = Math.PI * 2;

export const wrapAngle = (angle) =>
  Math.atan2(Math.sin(angle), Math.cos(angle));

/**
 * Camera rig for a single frame. Heading 0 points north and grows
 * toward east; the eye trails behind/above the plane, pitch shifts
 * the horizon line and bank is applied by the caller as a roll.
 */
export function makeCamera(flight, viewW, viewH) {
  const fwdX = Math.sin(flight.heading);
  const fwdY = Math.cos(flight.heading);
  const sideX = Math.cos(flight.heading);
  const sideY = -Math.sin(flight.heading);
  const eyeX = flight.x - fwdX * 42;
  const eyeY = flight.y - fwdY * 42;
  const eyeAlt = flight.alt + 13;
  const focal = viewH * 1.02;
  const horizon = viewH * 0.455 + flight.pitch * focal * 0.62;
  const cx = viewW / 2;

  const toCam = (wx, wy, wAlt) => {
    const relX = wx - eyeX;
    const relY = wy - eyeY;
    return {
      fwd: relX * fwdX + relY * fwdY,
      right: relX * sideX + relY * sideY,
      up: wAlt - eyeAlt,
    };
  };

  const project = (wx, wy, wAlt) => {
    const local = toCam(wx, wy, wAlt);
    if (local.fwd < 6) return null;
    return {
      x: cx + (local.right / local.fwd) * focal,
      y: horizon - (local.up / local.fwd) * focal,
      fwd: local.fwd,
      scale: focal / local.fwd,
    };
  };

  // Polygon projection with Sutherland-style clipping at the near plane.
  const projectPoly = (corners) => {
    const localPts = corners.map((pt) => toCam(pt.x, pt.y, pt.alt ?? 0));
    const nearPlane = 14;
    const kept = [];
    localPts.forEach((curr, idx) => {
      const nxt = localPts[(idx + 1) % localPts.length];
      const currIn = curr.fwd >= nearPlane;
      if (currIn) kept.push(curr);
      if (currIn !== (nxt.fwd >= nearPlane)) {
        const mix = (nearPlane - curr.fwd) / (nxt.fwd - curr.fwd);
        kept.push({
          fwd: nearPlane,
          right: curr.right + (nxt.right - curr.right) * mix,
          up: curr.up + (nxt.up - curr.up) * mix,
        });
      }
    });
    if (kept.length < 3) return null;
    return kept.map((local) => ({
      x: cx + (local.right / local.fwd) * focal,
      y: horizon - (local.up / local.fwd) * focal,
    }));
  };

  return {
    project,
    projectPoly,
    toCam,
    focal,
    horizon,
    cx,
    dirX: fwdX,
    dirY: fwdY,
  };
}

function tracePath(g, screenPts) {
  g.beginPath();
  screenPts.forEach((pt, idx) => {
    if (idx === 0) g.moveTo(pt.x, pt.y);
    else g.lineTo(pt.x, pt.y);
  });
  g.closePath();
}

function paintShape(g, screenPts, colour) {
  if (!screenPts || screenPts.length < 3) return;
  tracePath(g, screenPts);
  g.fillStyle = colour;
  g.fill();
}

function outlineShape(g, screenPts, colour, thickness) {
  if (!screenPts || screenPts.length < 2) return;
  tracePath(g, screenPts);
  g.strokeStyle = colour;
  g.lineWidth = thickness;
  g.stroke();
}

function addStops(gradient, stops) {
  for (const [at, colour] of stops) gradient.addColorStop(at, colour);
  return gradient;
}

// Dusk gradient, first stars, the western sun and far ridge silhouettes.
function paintSky(g, view, flight, viewW, viewH, clock) {
  const skyGrad = addStops(
    g.createLinearGradient(0, 0, 0, view.horizon + viewH * 0.12),
    [
      [0, '#241a4d'],
      [0.34, '#5b2a63'],
      [0.62, '#b84a5e'],
      [0.85, '#f2762e'],
      [1, '#ffc46b'],
    ],
  );
  g.fillStyle = skyGrad;
  g.fillRect(0, -viewH * 0.4, viewW, view.horizon + viewH * 0.55);

  g.save();
  for (let starIdx = 0; starIdx < 70; starIdx++) {
    const starX =
      (((starIdx * 173.3 + flight.heading * -260) % (viewW + 80)) +
        viewW +
        80) %
        (viewW + 80) -
      40;
    const starY = (starIdx * 97.7) % (viewH * 0.3);
    const twinkle =
      0.35 + 0.65 * Math.abs(Math.sin(clock * 0.9 + starIdx * 1.7));
    g.globalAlpha =
      twinkle * Math.max(0, 1 - starY / (viewH * 0.32)) * 0.85;
    g.fillStyle = '#ffeedd';
    g.fillRect(starX, starY, 2, 2);
  }
  g.restore();

  // Sun fixed toward west-northwest; turning sweeps it across frame.
  const sunBearing = -1.92;
  const sunRel = wrapAngle(sunBearing - flight.heading);
  if (Math.abs(sunRel) < 1.35) {
    const sunX = view.cx + Math.tan(sunRel) * view.focal;
    const sunY = view.horizon - viewH * 0.115;
    const haloGrad = addStops(
      g.createRadialGradient(sunX, sunY, 0, sunX, sunY, viewH * 0.42),
      [
        [0, 'rgba(255,214,140,0.95)'],
        [0.16, 'rgba(255,160,80,0.55)'],
        [0.5, 'rgba(242,118,46,0.16)'],
        [1, 'rgba(242,118,46,0)'],
      ],
    );
    g.fillStyle = haloGrad;
    g.fillRect(
      sunX - viewH * 0.45,
      sunY - viewH * 0.45,
      viewH * 0.9,
      viewH * 0.9,
    );
    for (const [radiusFrac, discColour] of [
      [0.052, '#fff0c0'],
      [0.04, '#fffbe8'],
    ]) {
      g.beginPath();
      g.arc(sunX, sunY, viewH * radiusFrac, 0, FULL_TURN);
      g.fillStyle = discColour;
      g.fill();
    }
  }

  g.save();
  g.fillStyle = 'rgba(58,32,74,0.5)';
  for (const flank of [-1, 1]) {
    const ridgeBase = view.horizon + 2;
    const ridgeStartX = flank < 0 ? -60 : viewW * 0.62;
    g.beginPath();
    g.moveTo(ridgeStartX, ridgeBase);
    for (let step = 0; step <= 6; step++) {
      const ridgeX = ridgeStartX + step * viewW * 0.075;
      const ridgeY =
        ridgeBase -
        (Math.sin(step * 2.3 + flank * 4 + flight.heading * 2) * 0.5 +
          0.72) *
          viewH *
          0.045;
      g.lineTo(ridgeX, ridgeY);
    }
    g.lineTo(flank < 0 ? viewW * 0.4 : viewW + 60, ridgeBase);
    g.closePath();
    g.fill();
  }
  g.restore();
}

// Sea surface, sun glitter lane and shimmering wave dashes.
function paintOcean(g, view, flight, world, viewW, viewH, clock) {
  const seaGrad = addStops(
    g.createLinearGradient(0, view.horizon, 0, viewH * 1.25),
    [
      [0, '#c96a63'],
      [0.12, '#8a5578'],
      [0.38, '#3d4a7d'],
      [1, '#17294d'],
    ],
  );
  g.fillStyle = seaGrad;
  g.fillRect(-viewW * 0.3, view.horizon, viewW * 1.6, viewH * 1.1);

  const sunRel = wrapAngle(-1.92 - flight.heading);
  if (Math.abs(sunRel) < 1.1) {
    const glitterX = view.cx + Math.tan(sunRel) * view.focal;
    const glitterGrad = addStops(
      g.createLinearGradient(0, view.horizon, 0, viewH),
      [
        [0, 'rgba(255,196,107,0.5)'],
        [1, 'rgba(255,150,70,0.05)'],
      ],
    );
    g.fillStyle = glitterGrad;
    g.beginPath();
    g.moveTo(glitterX - 26, view.horizon);
    g.lineTo(glitterX + 26, view.horizon);
    g.lineTo(glitterX + viewW * 0.17, viewH * 1.05);
    g.lineTo(glitterX - viewW * 0.17, viewH * 1.05);
    g.closePath();
    g.fill();
  }

  g.save();
  g.lineCap = 'round';
  for (const sparkle of world.sparkles) {
    const spot = view.project(sparkle.x, sparkle.y, 0);
    if (
      !spot ||
      spot.fwd > 4200 ||
      spot.x < -80 ||
      spot.x > viewW + 80 ||
      spot.y > viewH + 30
    ) {
      continue;
    }
    const shimmer = 0.5 + 0.5 * Math.sin(clock * 2.4 + sparkle.phase);
    const dashLen = Math.max(2, sparkle.len * spot.scale * 0.55);
    g.globalAlpha =
      0.12 + shimmer * 0.4 * Math.min(1, 900 / spot.fwd);
    g.strokeStyle = spot.fwd < 1400 ? '#ffd9a0' : '#ffb98a';
    g.lineWidth = Math.max(1, 2.4 * spot.scale);
    g.beginPath();
    g.moveTo(spot.x - dashLen / 2, spot.y);
    g.lineTo(spot.x + dashLen / 2, spot.y);
    g.stroke();
  }
  g.restore();
}

const GREENERY = [
  ['#2e7d46', '#256b3a', '#3c9455'],
  ['#35854a', '#2a7040', '#47a35e'],
  ['#2a7a52', '#216644', '#3a9668'],
];
const PADDY_COLOURS = [
  '#8fce62',
  '#c9d95e',
  '#6fb84e',
  '#a8d86a',
  '#e0cf6a',
];

// Scale a coastline toward/away from its centre at a fixed altitude.
function scaledCoast(island, factor, altitude) {
  return island.coast.map((pt) => ({
    x: island.x + (pt.x - island.x) * factor,
    y: island.y + (pt.y - island.y) * factor,
    alt: altitude,
  }));
}

// Single island: reef, beach, plateau, paddies, volcano, trees, lights.
function paintIsland(g, view, island, clock) {
  const middle = view.toCam(island.x, island.y, 0);
  if (middle.fwd < -island.r * 1.6 || middle.fwd > 5600) return;
  if (Math.abs(middle.right) > middle.fwd * 1.9 + island.r * 2) return;
  const palette = GREENERY[island.tint % 3];

  paintShape(
    g,
    view.projectPoly(scaledCoast(island, 1.14, 0)),
    'rgba(64,190,178,0.4)',
  );
  paintShape(
    g,
    view.projectPoly(island.coast.map((pt) => ({ ...pt, alt: 2 }))),
    '#e8cf9a',
  );
  paintShape(
    g,
    view.projectPoly(scaledCoast(island, 0.93, 20)),
    palette[1],
  );
  paintShape(
    g,
    view.projectPoly(scaledCoast(island, 0.78, 26)),
    palette[0],
  );

  // Rotated rice-terrace rectangles.
  for (const field of island.patches) {
    const cosR = Math.cos(field.rot);
    const sinR = Math.sin(field.rot);
    const fieldCorners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([uSign, vSign]) => ({
      x:
        field.x +
        ((uSign * field.w) / 2) * cosR -
        ((vSign * field.h) / 2) * sinR,
      y:
        field.y +
        ((uSign * field.w) / 2) * sinR +
        ((vSign * field.h) / 2) * cosR,
      alt: 28,
    }));
    paintShape(
      g,
      view.projectPoly(fieldCorners),
      PADDY_COLOURS[(field.tone * PADDY_COLOURS.length) | 0],
    );
  }

  // Volcanic cone with pale cap and drifting smoke puffs.
  if (island.volcano > 0) {
    const coneRadius = island.r * 0.52;
    const summit = view.project(island.x, island.y, island.volcano);
    if (summit) {
      const coneLeft = view.project(
        island.x - coneRadius,
        island.y - coneRadius * 0.3,
        18,
      );
      const coneRight = view.project(
        island.x + coneRadius,
        island.y - coneRadius * 0.3,
        18,
      );
      const coneMid = view.project(
        island.x,
        island.y - coneRadius * 0.55,
        18,
      );
      if (coneLeft && coneRight && coneMid) {
        paintShape(g, [coneLeft, summit, coneMid], '#4a5d4e');
        paintShape(g, [coneMid, summit, coneRight], '#6d7f5e');
        const capLeft = {
          x: summit.x + (coneLeft.x - summit.x) * 0.3,
          y: summit.y + (coneLeft.y - summit.y) * 0.3,
        };
        const capRight = {
          x: summit.x + (coneRight.x - summit.x) * 0.3,
          y: summit.y + (coneRight.y - summit.y) * 0.3,
        };
        const capMid = {
          x: summit.x,
          y: summit.y + (coneMid.y - summit.y) * 0.34,
        };
        paintShape(g, [capLeft, summit, capMid], '#f6ead8');
        paintShape(g, [capMid, summit, capRight], '#fffaf0');
        g.save();
        for (let puffIdx = 0; puffIdx < 4; puffIdx++) {
          const puffDrift = (clock * 9 + puffIdx * 17) % 68;
          g.globalAlpha = 0.32 * (1 - puffDrift / 68);
          g.fillStyle = '#f2e4e0';
          g.beginPath();
          g.ellipse(
            summit.x + puffDrift * 0.8,
            summit.y - 8 - puffDrift * 0.55,
            7 + puffDrift * 0.32,
            4.5 + puffDrift * 0.18,
            0,
            0,
            FULL_TURN,
          );
          g.fill();
        }
        g.restore();
      }
    }
  }

  // Canopy blobs, only once close enough to resolve.
  if (middle.fwd < 2600) {
    for (const canopy of island.trees) {
      const spot = view.project(canopy.x, canopy.y, 34);
      if (!spot) continue;
      const canopyR = Math.max(1.2, 13 * canopy.s * spot.scale);
      if (canopyR > 42) continue;
      g.fillStyle = palette[2];
      g.beginPath();
      g.ellipse(spot.x, spot.y, canopyR, canopyR * 0.72, 0, 0, FULL_TURN);
      g.fill();
      g.fillStyle = 'rgba(255,190,110,0.35)';
      g.beginPath();
      g.ellipse(
        spot.x + canopyR * 0.3,
        spot.y - canopyR * 0.28,
        canopyR * 0.55,
        canopyR * 0.36,
        0,
        0,
        FULL_TURN,
      );
      g.fill();
    }
  }

  // Evening town lights.
  for (const lamp of island.lights) {
    const spot = view.project(lamp.x, lamp.y, 30);
    if (!spot || spot.fwd > 3400) continue;
    const flicker = 0.65 + 0.35 * Math.sin(clock * 3 + lamp.warm * 20);
    g.save();
    g.globalAlpha =
      flicker * Math.min(1, 1600 / Math.max(spot.fwd, 1));
    g.fillStyle = lamp.warm > 0.5 ? '#ffd27a' : '#fff3c4';
    const lampR = Math.max(1, 3.2 * spot.scale);
    g.beginPath();
    g.arc(spot.x, spot.y, Math.min(lampR, 4), 0, FULL_TURN);
    g.fill();
    g.restore();
  }
}

// Axis-aligned painted rectangle on the runway plane (alt 25).
function runwayRect(view, centreX, yFrom, halfW, yTo) {
  return view.projectPoly([
    { x: centreX - halfW, y: yFrom, alt: 25 },
    { x: centreX + halfW, y: yFrom, alt: 25 },
    { x: centreX + halfW, y: yTo, alt: 25 },
    { x: centreX - halfW, y: yTo, alt: 25 },
  ]);
}

// Home strip: asphalt, piano keys, centreline, edge lights, PAPI, strobes.
function paintRunway(g, view, strip, clock, landingLive) {
  const stripX = strip.x;
  const stripY = strip.y;
  const stripLen = strip.length;
  const stripW = strip.width;
  const halfStripW = stripW / 2;
  const asphalt = view.projectPoly([
    { x: stripX - halfStripW, y: stripY, alt: 24 },
    { x: stripX + halfStripW, y: stripY, alt: 24 },
    { x: stripX + halfStripW, y: stripY + stripLen, alt: 24 },
    { x: stripX - halfStripW, y: stripY + stripLen, alt: 24 },
  ]);
  if (!asphalt) return;
  paintShape(g, asphalt, '#2c3138');
  outlineShape(g, asphalt, 'rgba(255,248,234,0.85)', 2);

  for (let keyIdx = 0; keyIdx < 6; keyIdx++) {
    const keyX =
      stripX - halfStripW + 7 + keyIdx * ((stripW - 14) / 5);
    paintShape(
      g,
      runwayRect(view, keyX, stripY + 8, 2.2, stripY + 52),
      '#f5f2e8',
    );
  }
  for (const barOffset of [120, 190]) {
    for (const flank of [-1, 1]) {
      paintShape(
        g,
        runwayRect(
          view,
          stripX + flank * 13,
          stripY + barOffset,
          3,
          stripY + barOffset + 42,
        ),
        '#e8e4d8',
      );
    }
  }
  for (let dashAt = 80; dashAt < stripLen - 40; dashAt += 74) {
    paintShape(
      g,
      runwayRect(view, stripX, stripY + dashAt, 1.6, stripY + dashAt + 36),
      '#f5f2e8',
    );
  }

  // Painted designator, foreshortened on short final.
  const digitsNear = view.project(stripX, stripY + 86, 25);
  const digitsFar = view.project(stripX, stripY + 150, 25);
  if (digitsNear && digitsFar && digitsNear.fwd < 1600) {
    g.save();
    g.translate(digitsNear.x, digitsNear.y);
    g.scale(1, Math.max(0.24, (digitsNear.y - digitsFar.y) / 64));
    g.fillStyle = '#f5f2e8';
    g.font = `800 ${Math.min(64, 900 * digitsNear.scale)}px "Segoe UI", sans-serif`;
    g.textAlign = 'center';
    g.fillText('36', 0, 0);
    g.restore();
  }

  for (let lightAt = 0; lightAt <= stripLen; lightAt += 76) {
    for (const flank of [-1, 1]) {
      const spot = view.project(
        stripX + flank * (halfStripW + 5),
        stripY + lightAt,
        27,
      );
      if (!spot) continue;
      g.save();
      g.globalAlpha = 0.9;
      g.fillStyle = lightAt > stripLen - 160 ? '#ffcf5e' : '#ffe9a8';
      g.beginPath();
      g.arc(
        spot.x,
        spot.y,
        Math.max(1.2, Math.min(4.5, 4 * spot.scale)),
        0,
        FULL_TURN,
      );
      g.fill();
      g.restore();
    }
  }

  if (!landingLive) return;
  // Sequenced approach strobes running toward the threshold.
  for (let strobeIdx = 1; strobeIdx <= 7; strobeIdx++) {
    const spot = view.project(stripX, stripY - strobeIdx * 62, 26);
    if (!spot) continue;
    const chasePhase = (((clock * 2.2 - strobeIdx * 0.16) % 1) + 1) % 1;
    g.save();
    g.globalAlpha = chasePhase < 0.16 ? 1 : 0.28;
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(
      spot.x,
      spot.y,
      Math.max(1.6, Math.min(6, 5.5 * spot.scale)),
      0,
      FULL_TURN,
    );
    g.fill();
    g.restore();
  }
  // PAPI: two white, two red beside the touchdown zone.
  for (let papiIdx = 0; papiIdx < 4; papiIdx++) {
    const spot = view.project(
      stripX - halfStripW - 22 - papiIdx * 9,
      stripY + 130,
      27,
    );
    if (!spot) continue;
    g.fillStyle = papiIdx < 2 ? '#ffffff' : '#ff4444';
    g.beginPath();
    g.arc(
      spot.x,
      spot.y,
      Math.max(1.6, Math.min(5, 4.6 * spot.scale)),
      0,
      FULL_TURN,
    );
    g.fill();
  }
}

// Mission gate: glowing hoop, beacon pillar + chevrons when it is next.
function paintRing(g, view, gate, gateState, clock, gateIdx) {
  const middle = view.project(gate.x, gate.y, gate.alt);
  if (!middle || middle.fwd > 5200) return;
  const hoopPts = [];
  for (let seg = 0; seg <= 40; seg++) {
    const segAngle = (seg / 40) * FULL_TURN;
    const rimPt = view.project(
      gate.x + Math.cos(segAngle) * gate.r,
      gate.y,
      gate.alt + Math.sin(segAngle) * gate.r,
    );
    if (!rimPt) return;
    hoopPts.push(rimPt);
  }
  const pulseWave = 0.5 + 0.5 * Math.sin(clock * 3.2);
  const gateStyle = {
    next: {
      core: '#ffd94d',
      glow: `rgba(255,180,40,${0.34 + pulseWave * 0.3})`,
      width: 7,
    },
    later: {
      core: 'rgba(94,234,212,0.85)',
      glow: 'rgba(45,212,191,0.2)',
      width: 4,
    },
    done: {
      core: 'rgba(110,231,140,0.5)',
      glow: 'rgba(74,222,128,0.12)',
      width: 3.5,
    },
  }[gateState];

  if (gateState === 'next') {
    const pillarTop = view.project(gate.x, gate.y, gate.alt + 420);
    const pillarBase = view.project(gate.x, gate.y, 0);
    if (pillarTop && pillarBase) {
      const pillarGrad = addStops(
        g.createLinearGradient(0, pillarTop.y, 0, pillarBase.y),
        [
          [0, 'rgba(255,210,80,0)'],
          [0.55, 'rgba(255,210,80,0.3)'],
          [1, 'rgba(255,210,80,0.02)'],
        ],
      );
      g.fillStyle = pillarGrad;
      const pillarHalfW = Math.max(3, gate.r * 0.24 * middle.scale);
      g.fillRect(
        middle.x - pillarHalfW,
        pillarTop.y,
        pillarHalfW * 2,
        pillarBase.y - pillarTop.y,
      );
    }
  }

  g.save();
  g.lineJoin = 'round';
  const strokeHoop = (colour, thickness) => {
    g.beginPath();
    hoopPts.forEach((rimPt, idx) => {
      if (idx === 0) g.moveTo(rimPt.x, rimPt.y);
      else g.lineTo(rimPt.x, rimPt.y);
    });
    g.closePath();
    g.strokeStyle = colour;
    g.lineWidth = thickness;
    g.stroke();
  };
  const hoopScale = Math.max(0.5, Math.min(1.6, middle.scale));
  strokeHoop(gateStyle.glow, gateStyle.width * 3.1 * hoopScale);
  strokeHoop(gateStyle.core, gateStyle.width * hoopScale);

  if (gateState === 'next') {
    g.fillStyle = '#fff3c4';
    for (let chevIdx = 0; chevIdx < 4; chevIdx++) {
      const chevAngle = clock * 1.6 + (chevIdx * Math.PI) / 2;
      const chevX =
        middle.x + Math.cos(chevAngle) * gate.r * middle.scale;
      const chevY =
        middle.y - Math.sin(chevAngle) * gate.r * middle.scale;
      const chevSize = Math.max(3, 9 * middle.scale);
      g.beginPath();
      g.moveTo(chevX, chevY - chevSize);
      g.lineTo(chevX + chevSize * 0.8, chevY + chevSize * 0.7);
      g.lineTo(chevX - chevSize * 0.8, chevY + chevSize * 0.7);
      g.closePath();
      g.fill();
    }
    g.font = `800 ${Math.max(13, Math.min(30, 34 * middle.scale))}px "Segoe UI", sans-serif`;
    g.textAlign = 'center';
    g.fillStyle = '#fff8ea';
    g.strokeStyle = 'rgba(90,50,0,0.65)';
    g.lineWidth = 4;
    const gateLabel = String(gateIdx + 1);
    g.strokeText(gateLabel, middle.x, middle.y + 8);
    g.fillText(gateLabel, middle.x, middle.y + 8);
  }

  if (gateState === 'done') {
    g.strokeStyle = 'rgba(190,255,205,0.85)';
    g.lineWidth = Math.max(2, 5 * middle.scale);
    g.beginPath();
    const tickUnit = gate.r * 0.42 * middle.scale;
    g.moveTo(middle.x - tickUnit, middle.y);
    g.lineTo(middle.x - tickUnit * 0.25, middle.y + tickUnit * 0.75);
    g.lineTo(middle.x + tickUnit, middle.y - tickUnit * 0.8);
    g.stroke();
  }
  g.restore();
}

// Sunset puffball clouds, far-to-near, drifting slowly eastward.
function paintClouds(g, view, world, viewW, viewH, clock) {
  const driftX = (clock * 6) % 400;
  const ordered = world.clouds
    .map((cloud) => ({
      cloud,
      local: view.toCam(cloud.x + driftX, cloud.y, cloud.alt),
    }))
    .filter(({ local }) => local.fwd > 60 && local.fwd < 6500)
    .sort((first, second) => second.local.fwd - first.local.fwd);

  for (const { cloud } of ordered) {
    const spot = view.project(cloud.x + driftX, cloud.y, cloud.alt);
    if (
      !spot ||
      spot.x < -viewW * 0.4 ||
      spot.x > viewW * 1.4 ||
      spot.y < -viewH * 0.3 ||
      spot.y > viewH * 1.1
    ) {
      continue;
    }
    const cloudR = cloud.scale * spot.scale;
    if (cloudR < 4) continue;
    for (let puffIdx = 0; puffIdx < cloud.puffs; puffIdx++) {
      const puffOffset =
        (puffIdx / (cloud.puffs - 1) - 0.5) * cloudR * 1.7;
      const puffLift =
        Math.sin(puffIdx * 2.1 + cloud.seed) * cloudR * 0.16;
      const puffR =
        cloudR * (0.42 + 0.3 * Math.sin(puffIdx * 1.3 + cloud.seed) ** 2);
      const puffGrad = addStops(
        g.createRadialGradient(
          spot.x + puffOffset,
          spot.y - puffLift - puffR * 0.35,
          puffR * 0.1,
          spot.x + puffOffset,
          spot.y - puffLift,
          puffR,
        ),
        [
          [0, 'rgba(255,226,196,0.78)'],
          [0.55, 'rgba(244,164,140,0.52)'],
          [1, 'rgba(150,90,130,0)'],
        ],
      );
      g.fillStyle = puffGrad;
      g.beginPath();
      g.ellipse(
        spot.x + puffOffset,
        spot.y - puffLift,
        puffR,
        puffR * 0.58,
        0,
        0,
        FULL_TURN,
      );
      g.fill();
    }
  }
}

// Small flapping birds crossing the course.
function paintBirds(g, view, world, clock) {
  g.save();
  g.strokeStyle = 'rgba(38,26,48,0.85)';
  g.lineCap = 'round';
  for (const bird of world.birds) {
    const birdX =
      bird.x +
      Math.sin(clock * 0.11 + bird.phase) * 160 +
      ((clock * bird.drift) % 300);
    const spot = view.project(
      birdX,
      bird.y,
      bird.alt + Math.sin(clock * 0.7 + bird.phase) * 9,
    );
    if (!spot || spot.fwd > 2400) continue;
    const wingSpan = Math.max(2.5, 15 * spot.scale);
    if (wingSpan > 26) continue;
    const flapLift =
      Math.sin(clock * 7 + bird.phase * 3) * wingSpan * 0.55;
    g.lineWidth = Math.max(1.1, 2.2 * spot.scale);
    g.beginPath();
    g.moveTo(spot.x - wingSpan, spot.y - flapLift);
    g.quadraticCurveTo(
      spot.x - wingSpan * 0.4,
      spot.y + wingSpan * 0.16,
      spot.x,
      spot.y,
    );
    g.quadraticCurveTo(
      spot.x + wingSpan * 0.4,
      spot.y + wingSpan * 0.16,
      spot.x + wingSpan,
      spot.y - flapLift,
    );
    g.stroke();
  }
  g.restore();
}

/**
 * Whole-world frame. The scenery rolls gently against bank so turns
 * read as turns; the caller draws the aircraft afterwards, banked
 * on its own. Returns the camera used for this frame.
 */
export function drawWorld(g, flight, world, viewW, viewH, clock) {
  const view = makeCamera(flight, viewW, viewH);
  g.save();
  g.translate(viewW / 2, viewH * 0.52);
  g.rotate(-flight.bank * 0.52);
  g.translate(-viewW / 2, -viewH * 0.52);

  const clipPad = Math.max(viewW, viewH) * 0.45;
  g.save();
  g.beginPath();
  g.rect(-clipPad, -clipPad, viewW + clipPad * 2, viewH + clipPad * 2);
  g.clip();

  paintSky(g, view, flight, viewW, viewH, clock);
  paintOcean(g, view, flight, world, viewW, viewH, clock);

  const islandsFarFirst = [...world.islands].sort((isleA, isleB) => {
    const distA = (isleA.x - flight.x) ** 2 + (isleA.y - flight.y) ** 2;
    const distB = (isleB.x - flight.x) ** 2 + (isleB.y - flight.y) ** 2;
    return distB - distA;
  });
  for (const island of islandsFarFirst) {
    paintIsland(g, view, island, clock);
  }
  paintRunway(
    g,
    view,
    world.runway,
    clock,
    flight.phase === 'landing' || flight.phase === 'landed',
  );

  // Soft ground shadow under the aircraft.
  const shadowSpot = view.project(flight.x, flight.y, 4);
  if (shadowSpot && flight.alt < 520) {
    g.save();
    g.globalAlpha = 0.34 * (1 - flight.alt / 560);
    g.fillStyle = '#10182e';
    g.beginPath();
    g.ellipse(
      shadowSpot.x,
      shadowSpot.y,
      Math.max(6, 46 * shadowSpot.scale),
      Math.max(2.5, 13 * shadowSpot.scale),
      0,
      0,
      FULL_TURN,
    );
    g.fill();
    g.restore();
  }

  world.rings.forEach((gate, gateIdx) => {
    const gateState =
      gateIdx < flight.ringIndex
        ? 'done'
        : gateIdx === flight.ringIndex
          ? 'next'
          : 'later';
    const onFinal =
      flight.phase === 'landing' || flight.phase === 'landed';
    if (onFinal && gateState !== 'done') return;
    paintRing(g, view, gate, gateState, clock, gateIdx);
  });

  paintBirds(g, view, world, clock);
  paintClouds(g, view, world, viewW, viewH, clock);
  g.restore();
  g.restore();
  return view;
}
