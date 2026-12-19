// Senja Runway's map, as pure data.
//
// One seeded chain of sunset islands laid out along a course that
// runs north: volcanic cones here and there, stepped rice fields,
// clusters of town lights, eight mission rings to thread, and the
// home strip at the far end. Because this module only describes
// the world, the renderer and the flight model can never disagree
// about where anything is.

/**
 * mulberry32 — a miniature deterministic generator. Feed it the
 * same seed and it rebuilds the identical archipelago every time.
 */
export function seededRandom(seed) {
  let acc = seed >>> 0;
  return function draw() {
    acc = (acc + 0x6d2b79f5) >>> 0;
    let scramble = acc;
    scramble =
      Math.imul(scramble ^ (scramble >>> 15), scramble | 1);
    scramble ^=
      scramble + Math.imul(scramble ^ (scramble >>> 7),
        scramble | 61);
    return ((scramble ^ (scramble >>> 14)) >>> 0) / 4294967296;
  };
}

// Tiny row builders so the course tables stay scannable while the
// objects they produce keep the shapes the rest of the game reads.
const gate = (x, y, alt, r) => ({ x: x, y: y, alt: alt, r: r });
const isle = (x, y, r, tint, volcano, town) =>
  ({ x, y, r, tint, volcano, town });

/** Eight gates to fly through in sequence, heading north. */
export const RINGS = [
  gate(0, 620, 330, 58), gate(-260, 1180, 390, 56),
  gate(240, 1740, 300, 54), gate(420, 2320, 440, 54),
  gate(-80, 2900, 360, 52), gate(-460, 3480, 470, 52),
  gate(-140, 4060, 340, 50), gate(160, 4580, 280, 50),
];

/** The home strip on the final island, threshold first, metres. */
export const RUNWAY = {
  x: 0, y: 5450, length: 760, width: 64, heading: 0,
};

// Island blueprints: centre, radius, shade of green, volcano
// height (zero means none) and a count of town lights to scatter.
const BLUEPRINTS = [
  isle(-520, 240, 430, 0, 0, 26),
  isle(620, 520, 380, 1, 0, 0),
  isle(-180, 980, 520, 2, 240, 40),
  isle(780, 1420, 460, 0, 0, 30),
  isle(-820, 1880, 500, 1, 310, 0),
  isle(300, 2260, 560, 2, 0, 52),
  isle(-560, 2820, 480, 0, 0, 34),
  isle(860, 3220, 430, 1, 270, 0),
  isle(-240, 3660, 580, 2, 0, 46),
  isle(640, 4160, 470, 0, 0, 28),
  isle(-760, 4520, 440, 1, 220, 0),
  isle(0, 5560, 640, 2, 0, 64),
  isle(-1150, 5400, 520, 0, 340, 0),
  isle(1180, 5750, 560, 1, 0, 36),
  isle(150, -650, 520, 1, 0, 30),
  isle(-1300, 900, 600, 2, 380, 0),
  isle(1400, 2500, 620, 0, 0, 0),
  isle(-1400, 3900, 580, 1, 0, 24),
];

/**
 * Inflate the blueprints into a complete world: wobbled coast
 * polygons, terrace patches, tree clusters, shore lights, cloud
 * banks, bird flocks and glints on the water. Data only — drawing
 * happens elsewhere. Draws occur in one fixed sequence, which is
 * what makes a given seed reproducible.
 */
export function buildWorld(seed = 7) {
  const rand = seededRandom(seed * 2654435761);

  const islands = BLUEPRINTS.map((spec, idx) => {
    // Coastline: 26 vertices, radius jittered per vertex, and the
    // whole outline stretched wider (x) than it is deep (y).
    const coast = [];
    const vertices = 26;
    for (let k = 0; k < vertices; k++) {
      const theta = (k / vertices) * Math.PI * 2;
      const reach = spec.r * (0.78 + rand() * 0.34);
      coast.push({
        x: spec.x + Math.cos(theta) * reach * 1.18,
        y: spec.y + Math.sin(theta) * reach * 0.82,
      });
    }

    // Stepped-field patches sprinkled across the interior.
    const patches = [];
    for (let k = 0; k < 16; k++) {
      const theta = rand() * Math.PI * 2;
      const away = rand() * spec.r * 0.62;
      const w = 60 + rand() * 130;
      const h = 34 + rand() * 70;
      const rot = rand() * Math.PI;
      const tone = rand();
      patches.push({
        x: spec.x + Math.cos(theta) * away * 1.1,
        y: spec.y + Math.sin(theta) * away * 0.75,
        w: w, h: h, rot: rot, tone: tone,
      });
    }

    // Tree clusters, never right at the island's centre.
    const trees = [];
    for (let k = 0; k < 46; k++) {
      const theta = rand() * Math.PI * 2;
      const away = (0.25 + rand() * 0.68) * spec.r;
      const scale = 0.7 + rand();
      trees.push({
        x: spec.x + Math.cos(theta) * away * 1.12,
        y: spec.y + Math.sin(theta) * away * 0.8,
        s: scale,
      });
    }

    // Warm settlement lights, biased toward the shoreline.
    const lights = [];
    for (let k = 0; k < spec.town; k++) {
      const theta = rand() * Math.PI * 2;
      const away = (0.45 + rand() * 0.45) * spec.r;
      const warm = rand();
      lights.push({
        x: spec.x + Math.cos(theta) * away * 1.12,
        y: spec.y + Math.sin(theta) * away * 0.8,
        warm: warm,
      });
    }

    return Object.assign({}, spec,
      { idx, coast, patches, trees, lights });
  });

  const clouds = [];
  for (let k = 0; k < 90; k++) {
    const cx = (rand() - 0.5) * 5200;
    const cy = rand() * 6800 - 600;
    const cAlt = 560 + rand() * 340;
    const cScale = 46 + rand() * 104;
    const cPuffs = 4 + (rand() * 4 | 0);
    const cSeed = rand() * 10;
    clouds.push({
      x: cx, y: cy, alt: cAlt,
      scale: cScale, puffs: cPuffs, seed: cSeed,
    });
  }

  // Glints scattered over the sea surface.
  const sparkles = [];
  for (let k = 0; k < 420; k++) {
    const glint = {
      x: (rand() - 0.5) * 5600,
      y: rand() * 7000 - 700,
      len: 14 + rand() * 42,
      phase: rand() * 6.28,
    };
    sparkles.push(glint);
  }

  const birds = [];
  for (let k = 0; k < 26; k++) {
    const bx = (rand() - 0.5) * 2400;
    const by = 500 + rand() * 4800;
    const bAlt = 300 + rand() * 260;
    const bPhase = rand() * 6.28;
    const bDrift = 4 + rand() * 7;
    birds.push({
      x: bx, y: by, alt: bAlt, phase: bPhase, drift: bDrift,
    });
  }

  return { islands, clouds, sparkles, birds,
    rings: RINGS, runway: RUNWAY };
}

/** Terrain elevation at a point: plateau, topped by any cone. */
export function terrainHeight(world, x, y) {
  let peak = 0;
  for (const isleNow of world.islands) {
    // Measure in un-stretched space, undoing the coast scaling.
    const dx = (x - isleNow.x) / 1.18;
    const dy = (y - isleNow.y) / 0.82;
    const away = Math.hypot(dx, dy);
    if (away < isleNow.r) {
      const plateau = 22 * (1 - (away / isleNow.r) ** 2) + 6;
      if (plateau > peak) peak = plateau;
    }
    if (isleNow.volcano > 0) {
      const skirt = isleNow.r * 0.52;
      if (away < skirt) {
        const cone = isleNow.volcano * (1 - away / skirt) + 10;
        if (cone > peak) peak = cone;
      }
    }
  }
  return peak;
}

/** Whether a point lies on the strip, shoulder included. */
export function onRunway(x, y) {
  const sidewaysOk =
    Math.abs(x - RUNWAY.x) <= RUNWAY.width / 2 + 6;
  const beyondThreshold = y >= RUNWAY.y - 30;
  const shortOfFarEnd = y <= RUNWAY.y + RUNWAY.length;
  return sidewaysOk && beyondThreshold && shortOfFarEnd;
}
