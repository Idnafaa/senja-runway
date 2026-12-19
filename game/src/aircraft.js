// The Senja-01 bush plane from behind-above: tapered fuselage,
// glazed canopy, high wing on struts, tail feathers, blurred prop,
// blinking nav lights and a warm sunset rim. Pure canvas paths,
// posed by bank/pitch plus aileron, elevator and rudder deflection.

const TAU = Math.PI + Math.PI;

function fillShape(ctx, verts, fill) {
  ctx.beginPath();
  verts.forEach(([vx, vy], i) => {
    if (i === 0) ctx.moveTo(vx, vy);
    else ctx.lineTo(vx, vy);
  });
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function fillOval(ctx, cxPos, cyPos, rx, ry, fill) {
  ctx.beginPath();
  ctx.ellipse(cxPos, cyPos, rx, ry, 0, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawLamp(ctx, lampCx, lampCy, lampR, fill, strength) {
  const haloFill = ctx.createRadialGradient(lampCx, lampCy, 0, lampCx, lampCy, lampR * 4);
  haloFill.addColorStop(0, fill);
  haloFill.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = strength;
  ctx.fillStyle = haloFill;
  ctx.beginPath();
  ctx.arc(lampCx, lampCy, lampR * 4, 0, TAU);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#fff8ea';
  ctx.beginPath();
  ctx.arc(lampCx, lampCy, lampR * 0.55, 0, TAU);
  ctx.fill();
}

/**
 * Draw the plane centred on (posX, posY). `stance` carries bank and
 * pitch in radians, control deflections in -1..1, throttle for the
 * prop blur, gear/flap amounts, and tSec is the animation clock.
 */
export function drawAircraft(ctx, posX, posY, scaleU, stance, tSec) {
  ctx.save();
  ctx.translate(posX, posY);
  ctx.rotate(stance.bank);
  const bobY = Math.sin(tSec * 2.1) * 1.6 * scaleU;
  ctx.translate(0, bobY - stance.pitch * 46 * scaleU);
  ctx.scale(scaleU, scaleU * (1 - Math.abs(stance.pitch) * 0.16));

  const paint = {
    cream: '#f4ead8', creamShade: '#d9c6a4', teal: '#0f7d7a',
    tealDark: '#0a5a58', orange: '#f2762e', ink: '#26313d',
  };

  // Prop blur disc ahead of the nose, seen nearly edge-on.
  ctx.save();
  ctx.globalAlpha = 0.1 + stance.throttle * 0.16;
  const propFill = ctx.createRadialGradient(0, -64, 4, 0, -64, 66);
  propFill.addColorStop(0, 'rgba(255,240,210,0)');
  propFill.addColorStop(0.78, 'rgba(255,240,210,0.55)');
  propFill.addColorStop(0.94, 'rgba(70,60,50,0.8)');
  propFill.addColorStop(1, 'rgba(70,60,50,0)');
  ctx.fillStyle = propFill;
  ctx.beginPath();
  ctx.ellipse(0, -64, 66, 58, 0, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Two ghost blades sweeping through the disc.
  ctx.save();
  ctx.globalAlpha = 0.16 + stance.throttle * 0.1;
  ctx.strokeStyle = '#3a3230';
  ctx.lineWidth = 5;
  for (let bladeI = 0; bladeI < 2; bladeI++) {
    const bladeA = tSec * (14 + stance.throttle * 26) + bladeI * Math.PI;
    ctx.beginPath();
    ctx.moveTo(Math.cos(bladeA) * 8, -64 + Math.sin(bladeA) * 7);
    ctx.lineTo(Math.cos(bladeA) * 60, -64 + Math.sin(bladeA) * 52);
    ctx.stroke();
  }
  ctx.restore();

  // High wing: shaded underside first, lit top surface over it.
  const aileronOff = stance.aileron * 7;
  fillShape(ctx, [
    [-168, -16 - aileronOff], [-58, -34], [58, -34], [168, -16 + aileronOff],
    [160, 2 + aileronOff], [54, -12], [-54, -12], [-160, 2 - aileronOff],
  ], paint.tealDark);
  fillShape(ctx, [
    [-168, -16 - aileronOff], [-58, -34], [58, -34], [168, -16 + aileronOff],
    [164, -8 + aileronOff], [56, -24], [-56, -24], [-164, -8 - aileronOff],
  ], paint.teal);
  // Orange wing bands, plus the registration on the right wing.
  fillShape(ctx, [[96, -27], [118, -25], [116, -13], [94, -15]], paint.orange);
  fillShape(ctx, [[-118, -25], [-96, -27], [-94, -15], [-116, -13]], paint.orange);
  ctx.save();
  ctx.fillStyle = 'rgba(255,248,234,0.92)';
  ctx.font = '700 13px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SENJA-01', 128, -14);
  ctx.restore();

  // Aileron hinge lines.
  ctx.strokeStyle = 'rgba(6,40,40,0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-158, -4 - aileronOff);
  ctx.lineTo(-84, -14);
  ctx.moveTo(158, -4 + aileronOff);
  ctx.lineTo(84, -14);
  ctx.stroke();

  // Inboard flaps droop as they deploy.
  if (stance.flaps > 0.05) {
    const flapSag = stance.flaps * 13;
    fillShape(ctx, [
      [-82, -13], [-30, -11], [-30, -11 + flapSag], [-82, -13 + flapSag],
    ], paint.tealDark);
    fillShape(ctx, [
      [30, -11], [82, -13], [82, -13 + flapSag], [30, -11 + flapSag],
    ], paint.tealDark);
  }

  // Lift struts running from the wing to the lower fuselage.
  ctx.strokeStyle = paint.ink;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-96, -14);
  ctx.lineTo(-20, 34);
  ctx.moveTo(96, -14);
  ctx.lineTo(20, 34);
  ctx.stroke();

  // Tailplane, trailing edge following the elevator.
  const elevatorOff = stance.elevator * 6;
  fillShape(ctx, [
    [-72, 66], [-16, 56], [16, 56], [72, 66],
    [66, 78 + elevatorOff], [14, 70], [-14, 70], [-66, 78 + elevatorOff],
  ], paint.teal);
  fillShape(ctx, [
    [-72, 66], [-52, 62], [-50, 72], [-66, 78 + elevatorOff],
  ], paint.orange);
  fillShape(ctx, [
    [52, 62], [72, 66], [66, 78 + elevatorOff], [50, 72],
  ], paint.orange);

  // Fuselage from cowl to tail cone, sunset wash across the spine.
  const bodyFill = ctx.createLinearGradient(-34, 0, 34, 0);
  bodyFill.addColorStop(0, paint.creamShade);
  bodyFill.addColorStop(0.42, paint.cream);
  bodyFill.addColorStop(0.72, '#fff6e2');
  bodyFill.addColorStop(1, '#e8b98a');
  ctx.beginPath();
  ctx.moveTo(0, -86);
  ctx.bezierCurveTo(24, -84, 32, -58, 31, -30);
  ctx.bezierCurveTo(30, 6, 22, 40, 13, 68);
  ctx.bezierCurveTo(8, 82, 4, 88, 0, 88);
  ctx.bezierCurveTo(-4, 88, -8, 82, -13, 68);
  ctx.bezierCurveTo(-22, 40, -30, 6, -31, -30);
  ctx.bezierCurveTo(-32, -58, -24, -84, 0, -86);
  ctx.closePath();
  ctx.fillStyle = bodyFill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(70,48,28,0.35)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Orange cheatlines sweeping back along each flank.
  for (const sideSign of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(sideSign * 30, -6);
    ctx.bezierCurveTo(sideSign * 24, 26, sideSign * 16, 52, sideSign * 7, 76);
    ctx.lineTo(sideSign * 2, 76);
    ctx.bezierCurveTo(sideSign * 10, 48, sideSign * 17, 22, sideSign * 21, -8);
    ctx.closePath();
    ctx.fillStyle = paint.orange;
    ctx.fill();
  }

  // Cowl face and spinner.
  fillOval(ctx, 0, -70, 21, 17, paint.tealDark);
  fillOval(ctx, 0, -72, 8, 7, paint.orange);

  // Canopy glazing catching the sky.
  const glassFill = ctx.createLinearGradient(0, -58, 0, -6);
  glassFill.addColorStop(0, '#bfe6f2');
  glassFill.addColorStop(0.45, '#4d7fa8');
  glassFill.addColorStop(1, '#274b6e');
  ctx.beginPath();
  ctx.moveTo(0, -58);
  ctx.bezierCurveTo(17, -56, 21, -40, 19, -22);
  ctx.bezierCurveTo(17, -8, 9, -2, 0, -2);
  ctx.bezierCurveTo(-9, -2, -17, -8, -19, -22);
  ctx.bezierCurveTo(-21, -40, -17, -56, 0, -58);
  ctx.closePath();
  ctx.fillStyle = glassFill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,34,48,0.7)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Pilot silhouette with its headset band.
  ctx.fillStyle = '#1d2a38';
  ctx.beginPath();
  ctx.arc(0, -24, 8.5, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#10161e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, -25, 9.5, Math.PI * 1.05, Math.PI * 1.95);
  ctx.stroke();

  // Diagonal glint across the glass.
  ctx.save();
  ctx.globalAlpha = 0.55;
  fillShape(ctx, [[-13, -50], [-4, -54], [-9, -14], [-15, -18]], '#ffffff');
  ctx.restore();

  // Rear cabin windows.
  ctx.fillStyle = '#33566f';
  ctx.beginPath();
  ctx.ellipse(-22, 6, 5, 9, 0.18, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(22, 6, 5, 9, -0.18, 0, TAU);
  ctx.fill();

  // Vertical fin; the rudder swings with input.
  const rudderOff = stance.rudder * 8;
  fillShape(ctx, [
    [-3, 30], [3, 30], [5 + rudderOff, 66],
    [10 + rudderOff, 84], [-10 + rudderOff, 84], [-5 + rudderOff, 66],
  ], paint.teal);
  fillShape(ctx, [
    [-3, 30], [3, 30],
    [4 + rudderOff * 0.5, 48], [-4 + rudderOff * 0.5, 48],
  ], paint.orange);
  ctx.save();
  ctx.fillStyle = '#fff8ea';
  ctx.font = '800 11px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('S1', rudderOff * 0.7, 72);
  ctx.restore();

  // Gear legs, wheel spats and tyres once lowered.
  if (stance.gear > 0.05) {
    const gearAmt = stance.gear;
    ctx.strokeStyle = paint.ink;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-18, 26);
    ctx.lineTo(-34, 26 + 34 * gearAmt);
    ctx.moveTo(18, 26);
    ctx.lineTo(34, 26 + 34 * gearAmt);
    ctx.moveTo(0, 74);
    ctx.lineTo(0, 74 + 16 * gearAmt);
    ctx.stroke();

    for (const tyreCx of [-36, 36]) {
      const tyreCy = 64 * gearAmt + 8;
      fillOval(ctx, tyreCx, tyreCy, 8, 13, '#141a21');
      fillOval(ctx, tyreCx, tyreCy, 3.4, 5.5, '#cfd6dd');
      fillShape(ctx, [
        [tyreCx - 8, 64 * gearAmt - 2], [tyreCx + 8, 64 * gearAmt - 2],
        [tyreCx + 6, 64 * gearAmt + 6], [tyreCx - 6, 64 * gearAmt + 6],
      ], paint.teal);
    }
    fillOval(ctx, 0, 74 + 18 * gearAmt, 4.5, 7, '#141a21');
  }

  // Exhaust heat shimmer trailing behind the cowl.
  ctx.save();
  ctx.globalAlpha = 0.1 + stance.throttle * 0.12;
  ctx.fillStyle = '#ffe9c4';
  for (let wispI = 0; wispI < 3; wispI++) {
    const wispY = 84 + ((tSec * 90 + wispI * 26) % 70);
    ctx.beginPath();
    ctx.ellipse(
      Math.sin(tSec * 9 + wispI) * 4,
      wispY,
      5 + (wispY - 84) * 0.16,
      12,
      0,
      0,
      TAU,
    );
    ctx.fill();
  }
  ctx.restore();

  // Nav lights: red to port, green to starboard, white tail flash.
  drawLamp(ctx, -168, -14 - aileronOff, 4.5, '#ff3b30', 0.85);
  drawLamp(ctx, 168, -14 + aileronOff, 4.5, '#2ee66b', 0.85);
  if (tSec % 1.4 < 0.12) drawLamp(ctx, 0, 88, 5, '#ffffff', 0.95);

  // Landing-light cone reaching ahead with the gear down.
  if (stance.gear > 0.5) {
    ctx.save();
    ctx.globalAlpha = 0.13;
    const beamFill = ctx.createLinearGradient(0, -60, 0, -260);
    beamFill.addColorStop(0, '#fff3c4');
    beamFill.addColorStop(1, 'rgba(255,243,196,0)');
    ctx.fillStyle = beamFill;
    fillShape(ctx, [[-10, -58], [10, -58], [52, -270], [-52, -270]], beamFill);
    ctx.restore();
  }

  ctx.restore();
}
