// Senja-01 bush plane seen from behind-above: tapered body, glass
// canopy, high wing on struts, tail feathers, blurred propeller,
// blinking nav lights and warm rim light. Pure canvas paths, posed
// by bank/pitch plus aileron, elevator and rudder deflection.

const FULL_TURN = Math.PI * 2;

function paintPolygon(g, corners, colour) {
  g.beginPath();
  corners.forEach(([px, py], idx) => {
    if (idx === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  });
  g.closePath();
  g.fillStyle = colour;
  g.fill();
}

function paintEllipse(g, centreX, centreY, radiusX, radiusY, colour) {
  g.beginPath();
  g.ellipse(centreX, centreY, radiusX, radiusY, 0, 0, FULL_TURN);
  g.fillStyle = colour;
  g.fill();
}

function lampGlow(g, lampX, lampY, lampR, colour, strength) {
  const halo = g.createRadialGradient(
    lampX,
    lampY,
    0,
    lampX,
    lampY,
    lampR * 4,
  );
  halo.addColorStop(0, colour);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  g.save();
  g.globalAlpha = strength;
  g.fillStyle = halo;
  g.beginPath();
  g.arc(lampX, lampY, lampR * 4, 0, FULL_TURN);
  g.fill();
  g.restore();
  g.fillStyle = '#fff8ea';
  g.beginPath();
  g.arc(lampX, lampY, lampR * 0.55, 0, FULL_TURN);
  g.fill();
}

/**
 * Draw the plane centred on (centreX, centreY). `pose` supplies
 * bank/pitch (radians), control deflections in -1..1, throttle for
 * the prop blur, gear/flap amounts and the animation clock.
 */
export function drawAircraft(g, centreX, centreY, unit, pose, clock) {
  g.save();
  g.translate(centreX, centreY);
  g.rotate(pose.bank);
  const idleBob = Math.sin(clock * 2.1) * 1.6 * unit;
  g.translate(0, idleBob - pose.pitch * 46 * unit);
  g.scale(unit, unit * (1 - Math.abs(pose.pitch) * 0.16));

  const livery = {
    cream: '#f4ead8',
    creamShade: '#d9c6a4',
    teal: '#0f7d7a',
    tealDark: '#0a5a58',
    orange: '#f2762e',
    ink: '#26313d',
  };

  // Prop blur disc ahead of the nose, seen nearly edge-on.
  g.save();
  g.globalAlpha = 0.1 + pose.throttle * 0.16;
  const propDisc = g.createRadialGradient(0, -64, 4, 0, -64, 66);
  propDisc.addColorStop(0, 'rgba(255,240,210,0)');
  propDisc.addColorStop(0.78, 'rgba(255,240,210,0.55)');
  propDisc.addColorStop(0.94, 'rgba(70,60,50,0.8)');
  propDisc.addColorStop(1, 'rgba(70,60,50,0)');
  g.fillStyle = propDisc;
  g.beginPath();
  g.ellipse(0, -64, 66, 58, 0, 0, FULL_TURN);
  g.fill();
  g.restore();

  // Pair of ghost blades sweeping through the disc.
  g.save();
  g.globalAlpha = 0.16 + pose.throttle * 0.1;
  g.strokeStyle = '#3a3230';
  g.lineWidth = 5;
  for (let bladeIdx = 0; bladeIdx < 2; bladeIdx++) {
    const bladeAngle =
      clock * (14 + pose.throttle * 26) + bladeIdx * Math.PI;
    g.beginPath();
    g.moveTo(Math.cos(bladeAngle) * 8, -64 + Math.sin(bladeAngle) * 7);
    g.lineTo(Math.cos(bladeAngle) * 60, -64 + Math.sin(bladeAngle) * 52);
    g.stroke();
  }
  g.restore();

  // High wing: dark underside first, then the lit top surface.
  const aileronLift = pose.aileron * 7;
  paintPolygon(
    g,
    [
      [-168, -16 - aileronLift],
      [-58, -34],
      [58, -34],
      [168, -16 + aileronLift],
      [160, 2 + aileronLift],
      [54, -12],
      [-54, -12],
      [-160, 2 - aileronLift],
    ],
    livery.tealDark,
  );
  paintPolygon(
    g,
    [
      [-168, -16 - aileronLift],
      [-58, -34],
      [58, -34],
      [168, -16 + aileronLift],
      [164, -8 + aileronLift],
      [56, -24],
      [-56, -24],
      [-164, -8 - aileronLift],
    ],
    livery.teal,
  );
  // Orange wing bands and the registration on the right wing.
  paintPolygon(
    g,
    [
      [96, -27],
      [118, -25],
      [116, -13],
      [94, -15],
    ],
    livery.orange,
  );
  paintPolygon(
    g,
    [
      [-118, -25],
      [-96, -27],
      [-94, -15],
      [-116, -13],
    ],
    livery.orange,
  );
  g.save();
  g.fillStyle = 'rgba(255,248,234,0.92)';
  g.font = '700 13px "Segoe UI", sans-serif';
  g.textAlign = 'center';
  g.fillText('SENJA-01', 128, -14);
  g.restore();

  // Aileron hinge lines.
  g.strokeStyle = 'rgba(6,40,40,0.55)';
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(-158, -4 - aileronLift);
  g.lineTo(-84, -14);
  g.moveTo(158, -4 + aileronLift);
  g.lineTo(84, -14);
  g.stroke();

  // Inboard flaps droop when deployed.
  if (pose.flaps > 0.05) {
    const flapDrop = pose.flaps * 13;
    paintPolygon(
      g,
      [
        [-82, -13],
        [-30, -11],
        [-30, -11 + flapDrop],
        [-82, -13 + flapDrop],
      ],
      livery.tealDark,
    );
    paintPolygon(
      g,
      [
        [30, -11],
        [82, -13],
        [82, -13 + flapDrop],
        [30, -11 + flapDrop],
      ],
      livery.tealDark,
    );
  }

  // Lift struts from wing down to the lower fuselage.
  g.strokeStyle = livery.ink;
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(-96, -14);
  g.lineTo(-20, 34);
  g.moveTo(96, -14);
  g.lineTo(20, 34);
  g.stroke();

  // Tailplane, its trailing edge following elevator input.
  const elevatorLift = pose.elevator * 6;
  paintPolygon(
    g,
    [
      [-72, 66],
      [-16, 56],
      [16, 56],
      [72, 66],
      [66, 78 + elevatorLift],
      [14, 70],
      [-14, 70],
      [-66, 78 + elevatorLift],
    ],
    livery.teal,
  );
  paintPolygon(
    g,
    [
      [-72, 66],
      [-52, 62],
      [-50, 72],
      [-66, 78 + elevatorLift],
    ],
    livery.orange,
  );
  paintPolygon(
    g,
    [
      [52, 62],
      [72, 66],
      [66, 78 + elevatorLift],
      [50, 72],
    ],
    livery.orange,
  );

  // Fuselage from cowl to tail cone, sunset gradient across the spine.
  const bodyGrad = g.createLinearGradient(-34, 0, 34, 0);
  bodyGrad.addColorStop(0, livery.creamShade);
  bodyGrad.addColorStop(0.42, livery.cream);
  bodyGrad.addColorStop(0.72, '#fff6e2');
  bodyGrad.addColorStop(1, '#e8b98a');
  g.beginPath();
  g.moveTo(0, -86);
  g.bezierCurveTo(24, -84, 32, -58, 31, -30);
  g.bezierCurveTo(30, 6, 22, 40, 13, 68);
  g.bezierCurveTo(8, 82, 4, 88, 0, 88);
  g.bezierCurveTo(-4, 88, -8, 82, -13, 68);
  g.bezierCurveTo(-22, 40, -30, 6, -31, -30);
  g.bezierCurveTo(-32, -58, -24, -84, 0, -86);
  g.closePath();
  g.fillStyle = bodyGrad;
  g.fill();
  g.strokeStyle = 'rgba(70,48,28,0.35)';
  g.lineWidth = 1.4;
  g.stroke();

  // Orange cheatlines sweeping back along both flanks.
  for (const flankSign of [-1, 1]) {
    g.beginPath();
    g.moveTo(flankSign * 30, -6);
    g.bezierCurveTo(
      flankSign * 24,
      26,
      flankSign * 16,
      52,
      flankSign * 7,
      76,
    );
    g.lineTo(flankSign * 2, 76);
    g.bezierCurveTo(
      flankSign * 10,
      48,
      flankSign * 17,
      22,
      flankSign * 21,
      -8,
    );
    g.closePath();
    g.fillStyle = livery.orange;
    g.fill();
  }

  // Cowl face and spinner.
  paintEllipse(g, 0, -70, 21, 17, livery.tealDark);
  paintEllipse(g, 0, -72, 8, 7, livery.orange);

  // Canopy glazing with sky reflection.
  const glassGrad = g.createLinearGradient(0, -58, 0, -6);
  glassGrad.addColorStop(0, '#bfe6f2');
  glassGrad.addColorStop(0.45, '#4d7fa8');
  glassGrad.addColorStop(1, '#274b6e');
  g.beginPath();
  g.moveTo(0, -58);
  g.bezierCurveTo(17, -56, 21, -40, 19, -22);
  g.bezierCurveTo(17, -8, 9, -2, 0, -2);
  g.bezierCurveTo(-9, -2, -17, -8, -19, -22);
  g.bezierCurveTo(-21, -40, -17, -56, 0, -58);
  g.closePath();
  g.fillStyle = glassGrad;
  g.fill();
  g.strokeStyle = 'rgba(20,34,48,0.7)';
  g.lineWidth = 2;
  g.stroke();

  // Pilot silhouette and headset band.
  g.fillStyle = '#1d2a38';
  g.beginPath();
  g.arc(0, -24, 8.5, 0, FULL_TURN);
  g.fill();
  g.strokeStyle = '#10161e';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(0, -25, 9.5, Math.PI * 1.05, Math.PI * 1.95);
  g.stroke();

  // Diagonal glint across the glass.
  g.save();
  g.globalAlpha = 0.55;
  paintPolygon(
    g,
    [
      [-13, -50],
      [-4, -54],
      [-9, -14],
      [-15, -18],
    ],
    '#ffffff',
  );
  g.restore();

  // Rear cabin windows.
  g.fillStyle = '#33566f';
  g.beginPath();
  g.ellipse(-22, 6, 5, 9, 0.18, 0, FULL_TURN);
  g.fill();
  g.beginPath();
  g.ellipse(22, 6, 5, 9, -0.18, 0, FULL_TURN);
  g.fill();

  // Vertical fin, rudder swinging with input.
  const rudderShift = pose.rudder * 8;
  paintPolygon(
    g,
    [
      [-3, 30],
      [3, 30],
      [5 + rudderShift, 66],
      [10 + rudderShift, 84],
      [-10 + rudderShift, 84],
      [-5 + rudderShift, 66],
    ],
    livery.teal,
  );
  paintPolygon(
    g,
    [
      [-3, 30],
      [3, 30],
      [4 + rudderShift * 0.5, 48],
      [-4 + rudderShift * 0.5, 48],
    ],
    livery.orange,
  );
  g.save();
  g.fillStyle = '#fff8ea';
  g.font = '800 11px "Segoe UI", sans-serif';
  g.textAlign = 'center';
  g.fillText('S1', rudderShift * 0.7, 72);
  g.restore();

  // Fixed gear legs, wheel spats and tyres when lowered.
  if (pose.gear > 0.05) {
    const gearAmount = pose.gear;
    g.strokeStyle = livery.ink;
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(-18, 26);
    g.lineTo(-34, 26 + 34 * gearAmount);
    g.moveTo(18, 26);
    g.lineTo(34, 26 + 34 * gearAmount);
    g.moveTo(0, 74);
    g.lineTo(0, 74 + 16 * gearAmount);
    g.stroke();

    for (const wheelX of [-36, 36]) {
      const wheelY = 64 * gearAmount + 8;
      paintEllipse(g, wheelX, wheelY, 8, 13, '#141a21');
      paintEllipse(g, wheelX, wheelY, 3.4, 5.5, '#cfd6dd');
      paintPolygon(
        g,
        [
          [wheelX - 8, 64 * gearAmount - 2],
          [wheelX + 8, 64 * gearAmount - 2],
          [wheelX + 6, 64 * gearAmount + 6],
          [wheelX - 6, 64 * gearAmount + 6],
        ],
        livery.teal,
      );
    }
    paintEllipse(g, 0, 74 + 18 * gearAmount, 4.5, 7, '#141a21');
  }

  // Exhaust heat shimmer trailing from the cowl.
  g.save();
  g.globalAlpha = 0.1 + pose.throttle * 0.12;
  g.fillStyle = '#ffe9c4';
  for (let wispIdx = 0; wispIdx < 3; wispIdx++) {
    const wispY = 84 + ((clock * 90 + wispIdx * 26) % 70);
    g.beginPath();
    g.ellipse(
      Math.sin(clock * 9 + wispIdx) * 4,
      wispY,
      5 + (wispY - 84) * 0.16,
      12,
      0,
      0,
      FULL_TURN,
    );
    g.fill();
  }
  g.restore();

  // Nav lights: red port, green starboard, flashing white tail.
  lampGlow(g, -168, -14 - aileronLift, 4.5, '#ff3b30', 0.85);
  lampGlow(g, 168, -14 + aileronLift, 4.5, '#2ee66b', 0.85);
  if (clock % 1.4 < 0.12) {
    lampGlow(g, 0, 88, 5, '#ffffff', 0.95);
  }

  // Landing-light cone reaching ahead once the gear is down.
  if (pose.gear > 0.5) {
    g.save();
    g.globalAlpha = 0.13;
    const beamGrad = g.createLinearGradient(0, -60, 0, -260);
    beamGrad.addColorStop(0, '#fff3c4');
    beamGrad.addColorStop(1, 'rgba(255,243,196,0)');
    g.fillStyle = beamGrad;
    paintPolygon(
      g,
      [
        [-10, -58],
        [10, -58],
        [52, -270],
        [-52, -270],
      ],
      beamGrad,
    );
    g.restore();
  }

  g.restore();
}
