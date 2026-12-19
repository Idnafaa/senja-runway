// World data for Senja Runway.
//
// A seeded sunset archipelago strung along a northbound course:
// islands (some volcanic), rice terraces, town lights, the eight
// mission rings and the home runway. Everything here is plain data,
// so the renderer and the flight model always read the same map.

/**
 * mulberry32: a tiny deterministic PRNG. The same seed always
 * rebuilds exactly the same islands.
 */
export function seededRandom(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

// Small constructors keep the course tables below easy to scan
// while producing the exact object shapes the rest of the game reads.
const ringAt = (x, y, alt, r) => ({ x, y, alt, r });
const islandSeed = (x, y, r, tint, volcano, town) => ({
  x,
  y,
  r,
  tint,
  volcano,
  town,
});

/** The eight target rings, flown in order, north over the islands. */
export const RINGS = [
  ringAt(0, 620, 330, 58),
  ringAt(-260, 1180, 390, 56),
  ringAt(240, 1740, 300, 54),
  ringAt(420, 2320, 440, 54),
  ringAt(-80, 2900, 360, 52),
  ringAt(-460, 3480, 470, 52),
  ringAt(-140, 4060, 340, 50),
  ringAt(160, 4580, 280, 50),
];

/** Home runway on the last island: threshold, heading north, metres. */
export const RUNWAY = {
  x: 0,
  y: 5450,
  length: 760,
  width: 64,
  heading: 0,
};

// Island blueprints: centre, radius, green tint, volcano height
// (0 for none) and how many town lights to scatter.
const ISLAND_SEEDS = [
  islandSeed(-520, 240, 430, 0, 0, 26),
  islandSeed(620, 520, 380, 1, 0, 0),
  islandSeed(-180, 980, 520, 2, 240, 40),
  islandSeed(780, 1420, 460, 0, 0, 30),
  islandSeed(-820, 1880, 500, 1, 310, 0),
  islandSeed(300, 2260, 560, 2, 0, 52),
  islandSeed(-560, 2820, 480, 0, 0, 34),
  islandSeed(860, 3220, 430, 1, 270, 0),
  islandSeed(-240, 3660, 580, 2, 0, 46),
  islandSeed(640, 4160, 470, 0, 0, 28),
  islandSeed(-760, 4520, 440, 1, 220, 0),
  islandSeed(0, 5560, 640, 2, 0, 64),
  islandSeed(-1150, 5400, 520, 0, 340, 0),
  islandSeed(1180, 5750, 560, 1, 0, 36),
  islandSeed(150, -650, 520, 1, 0, 30),
  islandSeed(-1300, 900, 600, 2, 380, 0),
  islandSeed(1400, 2500, 620, 0, 0, 0),
  islandSeed(-1400, 3900, 580, 1, 0, 24),
];

/**
 * Expands a seed into the full world: wobbled island coastlines,
 * rice-terrace patches, tree clusters, town lights, clouds, birds
 * and ocean sparkle points. Pure data — nothing here draws.
 * The random draws happen in a fixed order, so a seed is stable.
 */
export function buildWorld(seed = 7) {
  const rand = seededRandom(seed * 2654435761);

  const islands = ISLAND_SEEDS.map((blueprint, idx) => {
    // Coastline: a 26-point polygon with a randomised radius,
    // stretched wider than it is tall.
    const coast = [];
    const coastSteps = 26;
    for (let step = 0; step < coastSteps; step++) {
      const angle = (step / coastSteps) * Math.PI * 2;
      const radius = blueprint.r * (0.78 + rand() * 0.34);
      coast.push({
        x: blueprint.x + Math.cos(angle) * radius * 1.18,
        y: blueprint.y + Math.sin(angle) * radius * 0.82,
      });
    }

    // Rice-terrace patches scattered over the island interior.
    const patches = [];
    for (let n = 0; n < 16; n++) {
      const angle = rand() * Math.PI * 2;
      const dist = rand() * blueprint.r * 0.62;
      const w = 60 + rand() * 130;
      const h = 34 + rand() * 70;
      const rot = rand() * Math.PI;
      const tone = rand();
      patches.push({
        x: blueprint.x + Math.cos(angle) * dist * 1.1,
        y: blueprint.y + Math.sin(angle) * dist * 0.75,
        w,
        h,
        rot,
        tone,
      });
    }

    // Tree clusters, kept away from the very centre.
    const trees = [];
    for (let n = 0; n < 46; n++) {
      const angle = rand() * Math.PI * 2;
      const dist = (0.25 + rand() * 0.68) * blueprint.r;
      const size = 0.7 + rand();
      trees.push({
        x: blueprint.x + Math.cos(angle) * dist * 1.12,
        y: blueprint.y + Math.sin(angle) * dist * 0.8,
        s: size,
      });
    }

    // Warm town lights toward the shore.
    const lights = [];
    for (let n = 0; n < blueprint.town; n++) {
      const angle = rand() * Math.PI * 2;
      const dist = (0.45 + rand() * 0.45) * blueprint.r;
      const warm = rand();
      lights.push({
        x: blueprint.x + Math.cos(angle) * dist * 1.12,
        y: blueprint.y + Math.sin(angle) * dist * 0.8,
        warm,
      });
    }

    return { ...blueprint, idx, coast, patches, trees, lights };
  });

  const clouds = [];
  for (let n = 0; n < 90; n++) {
    const cloudX = (rand() - 0.5) * 5200;
    const cloudY = rand() * 6800 - 600;
    const cloudAlt = 560 + rand() * 340;
    const cloudScale = 46 + rand() * 104;
    const puffCount = 4 + (rand() * 4 | 0);
    const cloudSeed = rand() * 10;
    clouds.push({
      x: cloudX,
      y: cloudY,
      alt: cloudAlt,
      scale: cloudScale,
      puffs: puffCount,
      seed: cloudSeed,
    });
  }

  const sparkles = [];
  for (let n = 0; n < 420; n++) {
    const sparkX = (rand() - 0.5) * 5600;
    const sparkY = rand() * 7000 - 700;
    const sparkLen = 14 + rand() * 42;
    const sparkPhase = rand() * 6.28;
    sparkles.push({
      x: sparkX,
      y: sparkY,
      len: sparkLen,
      phase: sparkPhase,
    });
  }

  const birds = [];
  for (let n = 0; n < 26; n++) {
    const birdX = (rand() - 0.5) * 2400;
    const birdY = 500 + rand() * 4800;
    const birdAlt = 300 + rand() * 260;
    const birdPhase = rand() * 6.28;
    const birdDrift = 4 + rand() * 7;
    birds.push({
      x: birdX,
      y: birdY,
      alt: birdAlt,
      phase: birdPhase,
      drift: birdDrift,
    });
  }

  return {
    islands,
    clouds,
    sparkles,
    birds,
    rings: RINGS,
    runway: RUNWAY,
  };
}

/** Ground height under a point: island plateau plus volcano cones. */
export function terrainHeight(world, x, y) {
  let highest = 0;
  for (const island of world.islands) {
    // Undo the coastline stretch before measuring distance.
    const offsetX = (x - island.x) / 1.18;
    const offsetY = (y - island.y) / 0.82;
    const dist = Math.hypot(offsetX, offsetY);
    if (dist < island.r) {
      const plateau = 22 * (1 - (dist / island.r) ** 2) + 6;
      highest = Math.max(highest, plateau);
    }
    if (island.volcano > 0) {
      const coneBase = island.r * 0.52;
      if (dist < coneBase) {
        const cone = island.volcano * (1 - dist / coneBase) + 10;
        highest = Math.max(highest, cone);
      }
    }
  }
  return highest;
}

/** True when a point sits on the runway strip (small shoulder incl.). */
export function onRunway(x, y) {
  const withinWidth = Math.abs(x - RUNWAY.x) <= RUNWAY.width / 2 + 6;
  const pastThreshold = y >= RUNWAY.y - 30;
  const beforeFarEnd = y <= RUNWAY.y + RUNWAY.length;
  return withinWidth && pastThreshold && beforeFarEnd;
}
