import type { MapDefinition, MapId } from "./types";

function buildSandbox(): MapDefinition {
  const H = 2.6;
  return {
    id: "sandbox",
    name: "Sandbox",
    width: 90,
    depth: 90,
    baseSurface: "grass",
    wallHeight: 3.4,
    exploreCamera: { pos: [-56, 44, 58], target: [0, 2, 0] },
    playerSpawn: { x: -25, z: 30, y: 0, yaw: Math.atan2(-25, 30) }, // faces NE toward center

    patches: [
      // Outer asphalt perimeter loop
      { x: 0, z: -29, w: 68, d: 10, surface: "asphalt", roadAxis: "x" },
      { x: 0, z: 29, w: 68, d: 10, surface: "asphalt", roadAxis: "x" },
      { x: -29, z: 0, w: 10, d: 68, surface: "asphalt", roadAxis: "z" },
      { x: 29, z: 0, w: 10, d: 68, surface: "asphalt", roadAxis: "z" },
      // Central cross-road intersections (under/around ramps)
      { x: 0, z: -20, w: 11, d: 16, surface: "asphalt", y: 0.01 },
      { x: 0, z: 20, w: 11, d: 16, surface: "asphalt", y: 0.01 },
      { x: -20, z: 0, w: 16, d: 11, surface: "asphalt", y: 0.01 },
      { x: 20, z: 0, w: 16, d: 11, surface: "asphalt", y: 0.01 },
      // Road corner squares (clean junctions without stripe overlap)
      { x: -29, z: 29, w: 11, d: 11, surface: "asphalt", y: 0.02 },
      { x: 29, z: -29, w: 11, d: 11, surface: "asphalt", y: 0.02 },
      { x: -29, z: 0, w: 11, d: 11, surface: "asphalt", y: 0.02 },
      { x: 29, z: 0, w: 11, d: 11, surface: "asphalt", y: 0.02 },
      { x: 0, z: -29, w: 11, d: 11, surface: "asphalt", y: 0.02 },
      { x: 0, z: 29, w: 11, d: 11, surface: "asphalt", y: 0.02 },
      // Blue Base SW concrete plaza
      { x: -34, z: 34, w: 18, d: 18, surface: "concrete", y: 0.015 },
      // Red Base NE concrete plaza
      { x: 34, z: -34, w: 18, d: 18, surface: "concrete", y: 0.015 },
      // Mid central plateau asphalt inlay (staggered Y to prevent any z-fighting)
      { x: 0, z: 0, w: 10, d: 24, surface: "asphalt", y: H + 0.012 },
      { x: 0, z: 0, w: 24, d: 10, surface: "asphalt", y: H + 0.018 },
      { x: 0, z: 0, w: 10.4, d: 10.4, surface: "concrete", y: H + 0.026 },
    ],

    plateaus: [
      // Iconic central elevated bastion
      {
        x: 0,
        z: 0,
        w: 26,
        d: 26,
        yBottom: 0,
        yTop: H,
        surface: "concrete",
        parapets: ["n", "s", "e", "w"],
        parapetGaps: [
          { edge: "n", from: -5.1, to: 5.1 },
          { edge: "s", from: -5.1, to: 5.1 },
          { edge: "e", from: -5.1, to: 5.1 },
          { edge: "w", from: -5.1, to: 5.1 },
        ],
      },
      // NW sniper deck
      {
        x: -34,
        z: -34,
        w: 20,
        d: 20,
        yBottom: 0,
        yTop: H,
        surface: "concrete",
        parapets: ["e", "s"],
        parapetGaps: [
          { edge: "e", from: -33.2, to: -24.8 },
          { edge: "s", from: -33.2, to: -24.8 },
        ],
      },
      // SE sniper deck
      {
        x: 34,
        z: 34,
        w: 20,
        d: 20,
        yBottom: 0,
        yTop: H,
        surface: "concrete",
        parapets: ["w", "n"],
        parapetGaps: [
          { edge: "w", from: 24.8, to: 33.2 },
          { edge: "n", from: 24.8, to: 33.2 },
        ],
      },
    ],

    ramps: [
      // 4 central ramps
      { x: 0, z: -18, w: 10, d: 10, yLow: 0, yHigh: H, dir: "+z", sideCurbs: true },
      { x: 0, z: 18, w: 10, d: 10, yLow: 0, yHigh: H, dir: "-z", sideCurbs: true },
      { x: -18, z: 0, w: 10, d: 10, yLow: 0, yHigh: H, dir: "+x", sideCurbs: true },
      { x: 18, z: 0, w: 10, d: 10, yLow: 0, yHigh: H, dir: "-x", sideCurbs: true },
      // NW deck ramps
      { x: -19, z: -29, w: 10, d: 8, yLow: 0, yHigh: H, dir: "-x", sideCurbs: true },
      { x: -29, z: -19, w: 8, d: 10, yLow: 0, yHigh: H, dir: "-z", sideCurbs: true },
      // SE deck ramps
      { x: 19, z: 29, w: 10, d: 8, yLow: 0, yHigh: H, dir: "+x", sideCurbs: true },
      { x: 29, z: 19, w: 8, d: 10, yLow: 0, yHigh: H, dir: "+z", sideCurbs: true },
    ],

    bridges: [],

    buildings: [
      // Central plateau twin tactical guard-houses (leaving [-5,5] cross lanes wide open!)
      { x: -8.6, z: -8.6, w: 4.8, d: 4.8, yBottom: H, height: 3.1, style: "stucco", windows: true, roofProps: true },
      { x: 8.6, z: 8.6, w: 4.8, d: 4.8, yBottom: H, height: 3.1, style: "stucco", windows: true, roofProps: true },

      // NW & SE elevated deck corner brick houses
      { x: -39.5, z: -39.5, w: 8, d: 8, yBottom: H, height: 5.0, style: "brick", windows: true, roofProps: true },
      { x: 39.5, z: 39.5, w: 8, d: 8, yBottom: H, height: 5.0, style: "brick", windows: true, roofProps: true },

      // Blue base (SW) flanking houses
      {
        x: -39.5,
        z: 16,
        w: 8,
        d: 10,
        yBottom: 0,
        height: 5.4,
        style: "stucco",
        windows: true,
        roofProps: true,
        sign: { text: "A", side: "e", color: "#3b82f6" },
      },
      { x: -16, z: 39.5, w: 10, d: 8, yBottom: 0, height: 4.6, style: "brick", windows: true, roofProps: true },

      // Red base (NE) flanking houses
      {
        x: 39.5,
        z: -16,
        w: 8,
        d: 10,
        yBottom: 0,
        height: 5.4,
        style: "stucco",
        windows: true,
        roofProps: true,
        sign: { text: "B", side: "w", color: "#ef4444" },
      },
      { x: 16, z: -39.5, w: 10, d: 8, yBottom: 0, height: 4.6, style: "brick", windows: true, roofProps: true },

      // Outer mid-flank industrial sheds
      { x: 0, z: -40, w: 11, d: 6.5, yBottom: 0, height: 4.4, style: "industrial", windows: true, roofProps: true },
      { x: 0, z: 40, w: 11, d: 6.5, yBottom: 0, height: 4.4, style: "industrial", windows: true, roofProps: true },
    ],

    containers: [
      // Inner grass courtyard corners (classic Sandbox cover!)
      { x: -18.5, z: 18, yBottom: 0, color: "blue", axis: "x" },
      { x: 18.5, z: -18, yBottom: 0, color: "red", axis: "x" },
      { x: -18.5, z: -18, yBottom: 0, color: "ochre", axis: "z" },
      { x: 18.5, z: 18, yBottom: 0, color: "olive", axis: "z" },
      // Outer East/West flank containers
      { x: -40, z: -4, yBottom: 0, color: "olive", axis: "z" },
      { x: -40, z: 4, yBottom: 0, color: "ochre", axis: "z" },
      { x: 40, z: 4, yBottom: 0, color: "olive", axis: "z" },
      { x: 40, z: -4, yBottom: 0, color: "red", axis: "z" },
      // On NW & SE sniper decks
      { x: -39.5, z: -29.5, yBottom: H, color: "blue", axis: "z", length: 5.2 },
      { x: 39.5, z: 29.5, yBottom: H, color: "red", axis: "z", length: 5.2 },
    ],

    crates: [
      // Central plateau corner stacks
      { x: 8.6, z: -7.5, yBottom: H, size: 1.8 },
      { x: 10.4, z: -7.5, yBottom: H, size: 1.5, rotY: 0.2 },
      { x: 8.9, z: -7.5, yBottom: H + 1.8, size: 1.35, rotY: -0.15 },
      { x: -8.6, z: 7.5, yBottom: H, size: 1.8 },
      { x: -10.4, z: 7.5, yBottom: H, size: 1.5, rotY: -0.25 },
      { x: -8.9, z: 7.5, yBottom: H + 1.8, size: 1.35, rotY: 0.12 },
      // Near bases
      { x: -40.5, z: 24.5, yBottom: 0, size: 1.8 },
      { x: -40.5, z: 26.4, yBottom: 0, size: 1.6, rotY: 0.1 },
      { x: 40.5, z: -24.5, yBottom: 0, size: 1.8 },
      { x: 40.5, z: -26.4, yBottom: 0, size: 1.6, rotY: -0.1 },
      // Inner courtyard accents
      { x: -17.5, z: 21, yBottom: 0, size: 1.5 },
      { x: 17.5, z: -21, yBottom: 0, size: 1.5 },
    ],

    barriers: [
      // Low tactical jersey barriers around central plateau corners
      { x: 6.8, z: -10.2, yBottom: H, length: 3.4, axis: "x", scheme: "hazard" },
      { x: -6.8, z: 10.2, yBottom: H, length: 3.4, axis: "x", scheme: "hazard" },
      // Base entry guard barriers (plenty of room around them)
      { x: -24, z: 39.5, yBottom: 0, length: 4.0, axis: "z", scheme: "redwhite" },
      { x: 24, z: -39.5, yBottom: 0, length: 4.0, axis: "z", scheme: "redwhite" },
      { x: -39.5, z: 31, yBottom: 0, length: 3.6, axis: "x", scheme: "concrete" },
      { x: 39.5, z: -31, yBottom: 0, length: 3.6, axis: "x", scheme: "concrete" },
    ],

    silos: [],

    billboards: [
      { x: -11, z: -42, yBottom: 0, rotY: 0, variant: "sandbox", width: 8.5, height: 3.6 },
      { x: 11, z: 42, yBottom: 0, rotY: Math.PI, variant: "title", width: 8.5, height: 3.6 },
      { x: -42, z: 40, yBottom: 0, rotY: Math.PI / 2, variant: "blue", width: 6.8, height: 3.0 },
      { x: 42, z: -40, yBottom: 0, rotY: -Math.PI / 2, variant: "red", width: 6.8, height: 3.0 },
    ],

    trees: [
      // Outer grass perimeter trees (classic vibrant Tanki framing)
      { x: -40, z: -11, yBottom: 0, kind: "pine", scale: 1.15 },
      { x: -40, z: 9.5, yBottom: 0, kind: "oak", scale: 1.05 },
      { x: 40, z: 11, yBottom: 0, kind: "pine", scale: 1.15 },
      { x: 40, z: -9.5, yBottom: 0, kind: "oak", scale: 1.05 },
      { x: 9.5, z: -40, yBottom: 0, kind: "oak", scale: 1.1 },
      { x: -9.5, z: 40, yBottom: 0, kind: "oak", scale: 1.1 },
      { x: -19, z: -40.5, yBottom: 0, kind: "pine", scale: 1.0 },
      { x: 19, z: 40.5, yBottom: 0, kind: "pine", scale: 1.0 },
      { x: -41, z: -19, yBottom: 0, kind: "pine", scale: 0.95 },
      { x: 41, z: 19, yBottom: 0, kind: "pine", scale: 0.95 },
      { x: -30, z: -41, yBottom: H, kind: "pine", scale: 0.85 },
      { x: 30, z: 41, yBottom: H, kind: "pine", scale: 0.85 },
      // Inner courtyard single tree accents (well clear of ramps)
      { x: -15.5, z: -15.5, yBottom: 0, kind: "oak", scale: 0.85 },
      { x: 15.5, z: 15.5, yBottom: 0, kind: "oak", scale: 0.85 },
    ],

    bushes: [
      // Hideable classic Tanki bushes (non-blocking)
      { x: -15.5, z: 15.5, yBottom: 0, scale: 1.2 },
      { x: -21.5, z: 15.5, yBottom: 0, scale: 1.0 },
      { x: 15.5, z: -15.5, yBottom: 0, scale: 1.2 },
      { x: 21.5, z: -15.5, yBottom: 0, scale: 1.0 },
      { x: -26, z: -26, yBottom: H, scale: 1.1 },
      { x: 26, z: 26, yBottom: H, scale: 1.1 },
      { x: -11, z: -11, yBottom: H, scale: 0.9 },
      { x: 11, z: 11, yBottom: H, scale: 0.9 },
      { x: -21, z: -21, yBottom: 0, scale: 1.15 },
      { x: 21, z: 21, yBottom: 0, scale: 1.15 },
      { x: -34, z: 21, yBottom: 0, scale: 0.95 },
      { x: 34, z: -21, yBottom: 0, scale: 0.95 },
    ],

    lamps: [
      { x: -12, z: -5.8, yBottom: H, rotY: Math.PI / 2, height: 4.8 },
      { x: 12, z: 5.8, yBottom: H, rotY: -Math.PI / 2, height: 4.8 },
      { x: -23.2, z: 23.2, yBottom: 0, rotY: -Math.PI / 4, height: 5.8 },
      { x: 23.2, z: -23.2, yBottom: 0, rotY: (3 * Math.PI) / 4, height: 5.8 },
      { x: -23.2, z: -23.2, yBottom: 0, rotY: Math.PI / 4, height: 5.8 },
      { x: 23.2, z: 23.2, yBottom: 0, rotY: (-3 * Math.PI) / 4, height: 5.8 },
      { x: -34, z: 42.5, yBottom: 0, rotY: Math.PI, height: 5.8 },
      { x: 34, z: -42.5, yBottom: 0, rotY: 0, height: 5.8 },
    ],

    dropZones: [
      { id: "sb-gold", x: 0, z: 0, y: H, type: "gold" },
      { id: "sb-dmg-1", x: 0, z: -31, y: 0, type: "damage" },
      { id: "sb-dmg-2", x: 0, z: 31, y: 0, type: "damage" },
      { id: "sb-arm-nw", x: -31, z: -36, y: H, type: "armor" },
      { id: "sb-arm-se", x: 31, z: 36, y: H, type: "armor" },
      { id: "sb-rep-b", x: -29, z: 39.5, y: 0, type: "repair" },
      { id: "sb-rep-r", x: 29, z: -39.5, y: 0, type: "repair" },
      { id: "sb-nit-w", x: -29, z: 0, y: 0, type: "nitro" },
      { id: "sb-nit-e", x: 29, z: 0, y: 0, type: "nitro" },
    ],

    flags: [
      { team: "blue", x: -35.5, z: 36.5, y: 0 },
      { team: "red", x: 35.5, z: -36.5, y: 0 },
    ],

    botSpawns: [
      { team: "red", x: 28, z: -29, y: 0, yaw: Math.atan2(28, -29) },
      { team: "red", x: 0, z: -29, y: 0, yaw: Math.PI },
      { team: "red", x: 29, z: 0, y: 0, yaw: Math.PI / 2 },
    ],

    waypoints: [
      { x: 0, z: 0 },
      { x: 0, z: -29 },
      { x: 0, z: 29 },
      { x: -29, z: 0 },
      { x: 29, z: 0 },
      { x: -29, z: 29 },
      { x: 29, z: -29 },
      { x: -29, z: -29 },
      { x: 29, z: 29 },
      { x: -12, z: 29 },
      { x: 12, z: -29 },
      { x: -29, z: 12 },
      { x: 29, z: -12 },
    ],
  };
}

function buildPolygon(): MapDefinition {
  const H = 3.2; // Generous clearance under the central steel truss overpass!
  return {
    id: "polygon",
    name: "Polygon",
    width: 90,
    depth: 90,
    baseSurface: "asphalt",
    wallHeight: 3.4,
    exploreCamera: { pos: [-58, 46, 56], target: [0, 2, 0] },
    playerSpawn: { x: -36, z: 32, y: H, yaw: Math.atan2(-36, 32) }, // looks across the pit & bridge!

    patches: [
      // Sunken pit grass corner inlays
      { x: -19, z: -19, w: 18, d: 18, surface: "grass", y: 0.01 },
      { x: 19, z: 19, w: 18, d: 18, surface: "grass", y: 0.01 },
      { x: -19, z: 19, w: 18, d: 18, surface: "grass", y: 0.01 },
      { x: 19, z: -19, w: 18, d: 18, surface: "grass", y: 0.01 },
      // Central pit concrete capture plaza
      { x: 0, z: 0, w: 20, d: 20, surface: "concrete", y: 0.02 },
      // Pit cross-roads
      { x: 0, z: 0, w: 60, d: 10, surface: "asphalt", y: 0.015, roadAxis: "x" },
      { x: 0, z: 0, w: 10, d: 60, surface: "asphalt", y: 0.015, roadAxis: "z" },
      // Upper ring asphalt driving lanes (distinct Y + clean corner junctions)
      { x: 0, z: -37, w: 67, d: 7, surface: "asphalt", y: H + 0.012, roadAxis: "x" },
      { x: 0, z: 37, w: 67, d: 7, surface: "asphalt", y: H + 0.012, roadAxis: "x" },
      { x: -37, z: 0, w: 7, d: 67, surface: "asphalt", y: H + 0.016, roadAxis: "z" },
      { x: 37, z: 0, w: 7, d: 67, surface: "asphalt", y: H + 0.016, roadAxis: "z" },
      { x: -37, z: -37, w: 7.4, d: 7.4, surface: "asphalt", y: H + 0.022 },
      { x: 37, z: -37, w: 7.4, d: 7.4, surface: "asphalt", y: H + 0.022 },
      { x: -37, z: 37, w: 7.4, d: 7.4, surface: "asphalt", y: H + 0.022 },
      { x: 37, z: 37, w: 7.4, d: 7.4, surface: "asphalt", y: H + 0.022 },
    ],

    plateaus: [
      // North upper ring
      {
        x: 0,
        z: -37.25,
        w: 89,
        d: 14.5,
        yBottom: 0,
        yTop: H,
        surface: "concrete",
        parapets: ["s"],
        parapetGaps: [
          { edge: "s", from: -45, to: -29.8 }, // Open NW ring corner
          { edge: "s", from: -21.2, to: -10.8 }, // NW ramp
          { edge: "s", from: -4.4, to: 4.4 }, // Central bridge
          { edge: "s", from: 29.8, to: 45 }, // Open NE ring corner
        ],
      },
      // South upper ring
      {
        x: 0,
        z: 37.25,
        w: 89,
        d: 14.5,
        yBottom: 0,
        yTop: H,
        surface: "concrete",
        parapets: ["n"],
        parapetGaps: [
          { edge: "n", from: -45, to: -29.8 }, // Open SW ring corner
          { edge: "n", from: -4.4, to: 4.4 }, // Central bridge
          { edge: "n", from: 10.8, to: 21.2 }, // SE ramp
          { edge: "n", from: 29.8, to: 45 }, // Open SE ring corner
        ],
      },
      // West upper ring
      {
        x: -37.25,
        z: 0,
        w: 14.5,
        d: 60,
        yBottom: 0,
        yTop: H,
        surface: "concrete",
        parapets: ["e"],
        parapetGaps: [{ edge: "e", from: 10.8, to: 21.2 }], // WS ramp
      },
      // East upper ring
      {
        x: 37.25,
        z: 0,
        w: 14.5,
        d: 60,
        yBottom: 0,
        yTop: H,
        surface: "concrete",
        parapets: ["w"],
        parapetGaps: [{ edge: "w", from: -21.2, to: -10.8 }], // EN ramp
      },
    ],

    ramps: [
      // 4 sweeping ramps linking upper ring to sunken pit
      { x: -16, z: -24.5, w: 10, d: 11, yLow: 0, yHigh: H, dir: "-z", sideCurbs: true },
      { x: 16, z: 24.5, w: 10, d: 11, yLow: 0, yHigh: H, dir: "+z", sideCurbs: true },
      { x: -24.5, z: 16, w: 11, d: 10, yLow: 0, yHigh: H, dir: "-x", sideCurbs: true },
      { x: 24.5, z: -16, w: 11, d: 10, yLow: 0, yHigh: H, dir: "+x", sideCurbs: true },
    ],

    bridges: [
      // Iconic riveted steel truss overpass spanning North-South right over the pit!
      {
        x: 0,
        z: -19,
        w: 8.4,
        d: 22,
        yTop: H,
        thickness: 0.5,
        axis: "z",
        truss: true,
        pillars: true,
      },
      {
        x: 0,
        z: 0,
        w: 10.4,
        d: 16,
        yTop: H,
        thickness: 0.5,
        axis: "z",
        truss: false,
        pillars: false,
      },
      {
        x: 0,
        z: 19,
        w: 8.4,
        d: 22,
        yTop: H,
        thickness: 0.5,
        axis: "z",
        truss: true,
        pillars: true,
      },
    ],

    buildings: [
      // 4 corner warehouses on the upper ring (tucked cleanly into corners leaving wide lane)
      {
        x: -41,
        z: -41,
        w: 6,
        d: 6,
        yBottom: H,
        height: 4.8,
        style: "brick",
        windows: true,
        roofProps: true,
      },
      {
        x: 41,
        z: 41,
        w: 6,
        d: 6,
        yBottom: H,
        height: 4.8,
        style: "brick",
        windows: true,
        roofProps: true,
      },
      // Two low pit bunkers flanking the bridge
      {
        x: -16,
        z: 0,
        w: 5.5,
        d: 7.5,
        yBottom: 0,
        height: 3.6,
        style: "industrial",
        windows: true,
        roofProps: true,
      },
      {
        x: 16,
        z: 0,
        w: 5.5,
        d: 7.5,
        yBottom: 0,
        height: 3.6,
        style: "industrial",
        windows: true,
        roofProps: true,
      },
    ],

    containers: [
      // Pit tactical containers
      { x: -16, z: -12, yBottom: 0, color: "ochre", axis: "x" },
      { x: 16, z: 12, yBottom: 0, color: "olive", axis: "x" },
      { x: -12, z: 19, yBottom: 0, color: "blue", axis: "z" },
      { x: 12, z: -19, yBottom: 0, color: "red", axis: "z" },
      // Upper ring cover along outer walls
      { x: -42.5, z: -10, yBottom: H, color: "blue", axis: "z" },
      { x: 42.5, z: 10, yBottom: H, color: "red", axis: "z" },
      { x: 14, z: -42.5, yBottom: H, color: "ochre", axis: "x" },
      { x: -14, z: 42.5, yBottom: H, color: "olive", axis: "x" },
    ],

    crates: [
      { x: -24, z: -24, yBottom: 0, size: 1.9 },
      { x: -26, z: -24, yBottom: 0, size: 1.6, rotY: 0.18 },
      { x: 24, z: 24, yBottom: 0, size: 1.9 },
      { x: 26, z: 24, yBottom: 0, size: 1.6, rotY: -0.18 },
      { x: -8, z: -8, yBottom: 0, size: 1.5 },
      { x: 8, z: 8, yBottom: 0, size: 1.5 },
      { x: -8, z: 8, yBottom: 0, size: 1.5 },
      { x: 8, z: -8, yBottom: 0, size: 1.5 },
    ],

    barriers: [
      { x: -24, z: 6, yBottom: 0, length: 4.5, axis: "x", scheme: "hazard" },
      { x: 24, z: -6, yBottom: 0, length: 4.5, axis: "x", scheme: "hazard" },
      { x: -24, z: -6, yBottom: 0, length: 4.0, axis: "z", scheme: "redwhite" },
      { x: 24, z: 6, yBottom: 0, length: 4.0, axis: "z", scheme: "redwhite" },
    ],

    silos: [],

    billboards: [
      { x: -24, z: -43.5, yBottom: H, rotY: 0, variant: "polygon", width: 8.5, height: 3.4 },
      { x: 24, z: 43.5, yBottom: H, rotY: Math.PI, variant: "title", width: 8.5, height: 3.4 },
      { x: -43.5, z: 6, yBottom: H, rotY: Math.PI / 2, variant: "hazard", width: 7.0, height: 2.8 },
      { x: 43.5, z: -6, yBottom: H, rotY: -Math.PI / 2, variant: "hazard", width: 7.0, height: 2.8 },
    ],

    trees: [
      { x: -26, z: -18, yBottom: 0, kind: "oak", scale: 0.9 },
      { x: 26, z: 18, yBottom: 0, kind: "oak", scale: 0.9 },
      { x: 26, z: -26, yBottom: 0, kind: "pine", scale: 1.0 },
      { x: -26, z: 26, yBottom: 0, kind: "pine", scale: 1.0 },
      { x: -42.5, z: 18, yBottom: H, kind: "pine", scale: 0.78 },
      { x: 42.5, z: -18, yBottom: H, kind: "pine", scale: 0.78 },
      { x: 26, z: -42.5, yBottom: H, kind: "oak", scale: 0.78 },
      { x: -26, z: 42.5, yBottom: H, kind: "oak", scale: 0.78 },
    ],

    bushes: [
      { x: -20, z: -24, yBottom: 0, scale: 1.1 },
      { x: 20, z: 24, yBottom: 0, scale: 1.1 },
      { x: -12, z: -25, yBottom: 0, scale: 1.0 },
      { x: 12, z: 25, yBottom: 0, scale: 1.0 },
      { x: -22, z: 26, yBottom: 0, scale: 1.05 },
      { x: 22, z: -26, yBottom: 0, scale: 1.05 },
    ],

    lamps: [
      { x: -30.5, z: -8, yBottom: H, rotY: Math.PI / 2, height: 4.8 },
      { x: 30.5, z: 8, yBottom: H, rotY: -Math.PI / 2, height: 4.8 },
      { x: -8, z: 30.5, yBottom: H, rotY: Math.PI, height: 4.8 },
      { x: 8, z: -30.5, yBottom: H, rotY: 0, height: 4.8 },
      { x: -12, z: -12, yBottom: 0, rotY: Math.PI / 4, height: 5.5 },
      { x: 12, z: 12, yBottom: 0, rotY: (-3 * Math.PI) / 4, height: 5.5 },
    ],

    dropZones: [
      { id: "pg-gold", x: 0, z: 0, y: H, type: "gold" }, // Right in the middle of the overpass!
      { id: "pg-dmg-pit", x: 0, z: 0, y: 0, type: "damage" }, // Directly below the bridge!
      { id: "pg-arm-w", x: -37, z: -24, y: H, type: "armor" },
      { id: "pg-arm-e", x: 37, z: 24, y: H, type: "armor" },
      { id: "pg-rep-b", x: -32, z: 39, y: H, type: "repair" },
      { id: "pg-rep-r", x: 32, z: -39, y: H, type: "repair" },
      { id: "pg-nit-n", x: 12, z: -26, y: 0, type: "nitro" },
      { id: "pg-nit-s", x: -12, z: 26, y: 0, type: "nitro" },
    ],

    flags: [
      { team: "blue", x: -39, z: 39, y: H },
      { team: "red", x: 39, z: -39, y: H },
    ],

    botSpawns: [
      { team: "red", x: 37, z: -26, y: H, yaw: Math.PI },
      { team: "red", x: 0, z: -37, y: H, yaw: Math.PI },
      { team: "red", x: 24, z: 0, y: 0, yaw: Math.PI / 2 },
    ],

    waypoints: [
      { x: -34.5, z: -34.5 },
      { x: 35.5, z: -35.5 },
      { x: 34.5, z: 34.5 },
      { x: -35.5, z: 35.5 },
      { x: -37, z: 0 },
      { x: 37, z: 0 },
      { x: 0, z: -37 },
      { x: 0, z: 37 },
      { x: 0, z: 0 },
      { x: -24, z: 0 },
      { x: 24, z: 0 },
      { x: -16, z: -20 },
      { x: 16, z: 20 },
    ],
  };
}

function buildSilence(): MapDefinition {
  const H = 3.0;
  return {
    id: "silence",
    name: "Silence",
    width: 100,
    depth: 80,
    baseSurface: "concrete",
    wallHeight: 3.4,
    exploreCamera: { pos: [-66, 44, 52], target: [4, 2, 0] },
    playerSpawn: { x: -34, z: 0, y: 0, yaw: -Math.PI / 2 }, // faces straight down the central avenue toward the main ramp & hilltop!

    patches: [
      // Lower tier grass & asphalt industrial lanes
      { x: -27, z: -35, w: 42, d: 8, surface: "grass", y: 0.01 },
      { x: -27, z: 35, w: 42, d: 8, surface: "grass", y: 0.01 },
      { x: -24, z: 0, w: 38, d: 12, surface: "asphalt", y: 0.015, roadAxis: "x" },
      { x: -20, z: -26, w: 30, d: 9, surface: "asphalt", y: 0.015, roadAxis: "x" },
      { x: -20, z: 26, w: 30, d: 9, surface: "asphalt", y: 0.015, roadAxis: "x" },
      { x: -22, z: 0, w: 10, d: 62, surface: "asphalt", y: 0.02, roadAxis: "z" },
      { x: -38, z: 12, w: 16, d: 16, surface: "concrete", y: 0.025 },
      // Upper tier asphalt lanes
      { x: 26, z: 0, w: 40, d: 12, surface: "asphalt", y: H + 0.01, roadAxis: "x" },
      { x: 22, z: -26, w: 32, d: 9, surface: "asphalt", y: H + 0.01, roadAxis: "x" },
      { x: 22, z: 26, w: 32, d: 9, surface: "asphalt", y: H + 0.01, roadAxis: "x" },
      { x: 24, z: 0, w: 10, d: 60, surface: "asphalt", y: H + 0.015, roadAxis: "z" },
      { x: 38, z: -4, w: 16, d: 16, surface: "concrete", y: H + 0.02 },
    ],

    plateaus: [
      // Iconic East commanding Red hilltop fortress
      {
        x: 27.5,
        z: 0,
        w: 44,
        d: 79,
        yBottom: 0,
        yTop: H,
        surface: "concrete",
        wallTone: "dark",
        parapets: ["w"],
        parapetGaps: [
          { edge: "w", from: -30.7, to: -21.3 }, // North ramp
          { edge: "w", from: -6.2, to: 6.2 }, // Wide central ramp
          { edge: "w", from: 21.3, to: 30.7 }, // South ramp
        ],
      },
    ],

    ramps: [
      // 3 iconic Silence climbing ramps!
      { x: 0, z: -26, w: 11, d: 9, yLow: 0, yHigh: H, dir: "+x", sideCurbs: true },
      { x: 0, z: 0, w: 11, d: 12, yLow: 0, yHigh: H, dir: "+x", sideCurbs: true },
      { x: 0, z: 26, w: 11, d: 9, yLow: 0, yHigh: H, dir: "+x", sideCurbs: true },
    ],

    bridges: [],

    buildings: [
      // Lower tier Blue industrial depot buildings
      {
        x: -44,
        z: -6,
        w: 9,
        d: 14,
        yBottom: 0,
        height: 6.2,
        style: "industrial",
        windows: true,
        roofProps: true,
        sign: { text: "A", side: "e", color: "#3b82f6" },
      },
      { x: -43, z: 30, w: 10, d: 10, yBottom: 0, height: 5.2, style: "brick", windows: true, roofProps: true },
      { x: -11, z: -13, w: 7, d: 7, yBottom: 0, height: 4.0, style: "stucco", windows: true, roofProps: true },

      // Upper tier Red fortress bunkers
      {
        x: 13.5,
        z: -13.5,
        w: 7,
        d: 8.5,
        yBottom: H,
        height: 4.4,
        style: "brick",
        windows: true,
        roofProps: true,
      },
      {
        x: 13.5,
        z: 13.5,
        w: 7,
        d: 8.5,
        yBottom: H,
        height: 4.4,
        style: "stucco",
        windows: true,
        roofProps: true,
      },
      {
        x: 44,
        z: -24,
        w: 9,
        d: 12,
        yBottom: H,
        height: 6.0,
        style: "industrial",
        windows: true,
        roofProps: true,
        sign: { text: "B", side: "w", color: "#ef4444" },
      },
      { x: 44, z: 22, w: 9, d: 14, yBottom: H, height: 5.4, style: "industrial", windows: true, roofProps: true },
    ],

    containers: [
      // Lower yard containers
      { x: -12, z: 13, yBottom: 0, color: "blue", axis: "z" },
      { x: -12, z: 13, yBottom: 2.5, color: "ochre", axis: "z" }, // stacked pair!
      { x: -32, z: -14, yBottom: 0, color: "olive", axis: "x" },
      { x: -31, z: 29, yBottom: 0, color: "blue", axis: "x" },
      { x: -45, z: 14, yBottom: 0, color: "ochre", axis: "z" },
      // Upper terrace containers
      { x: 32, z: 13, yBottom: H, color: "red", axis: "x" },
      { x: 32, z: -17, yBottom: H, color: "olive", axis: "x" },
      { x: 32, z: -17, yBottom: H + 2.5, color: "red", axis: "x" }, // stacked pair!
      { x: 44, z: 6, yBottom: H, color: "ochre", axis: "z" },
    ],

    crates: [
      { x: -31, z: 21, yBottom: 0, size: 1.9 },
      { x: -33, z: 21, yBottom: 0, size: 1.5, rotY: 0.2 },
      { x: -10, z: 19, yBottom: 0, size: 1.6 },
      { x: 18, z: -16, yBottom: H, size: 1.6 },
      { x: 18, z: 16, yBottom: H, size: 1.6 },
      { x: 36, z: 29, yBottom: H, size: 1.9 },
    ],

    barriers: [
      // Lower yard cover
      { x: -29, z: -6, yBottom: 0, length: 4.5, axis: "x", scheme: "hazard" },
      { x: -29, z: 6, yBottom: 0, length: 4.5, axis: "x", scheme: "hazard" },
      { x: -15, z: -20, yBottom: 0, length: 4.2, axis: "x", scheme: "redwhite" },
      // Upper plateau sniper cover
      { x: 20, z: 8, yBottom: H, length: 4.4, axis: "z", scheme: "hazard" },
      { x: 20, z: -8, yBottom: H, length: 4.4, axis: "z", scheme: "hazard" },
      { x: 31, z: 3, yBottom: H, length: 4.0, axis: "z", scheme: "redwhite" },
    ],

    silos: [
      // Iconic Silence blue/white industrial silos!
      { x: -40, z: -28, yBottom: 0, radius: 3.6, height: 11.5, teamStripe: "blue" },
      { x: -31, z: -28, yBottom: 0, radius: 3.6, height: 10.2, teamStripe: "blue" },
      // Red upper fuel silo
      { x: 42, z: -34, yBottom: H, radius: 3.2, height: 9.0, teamStripe: "red" },
    ],

    billboards: [
      { x: 16, z: -38, yBottom: H, rotY: 0, variant: "silence", width: 9.0, height: 3.6 },
      { x: -16, z: 38, yBottom: 0, rotY: Math.PI, variant: "blue", width: 8.0, height: 3.2 },
      { x: 48, z: -4, yBottom: H, rotY: -Math.PI / 2, variant: "red", width: 7.2, height: 3.0 },
    ],

    trees: [
      { x: -18, z: -35.5, yBottom: 0, kind: "pine", scale: 1.05 },
      { x: -11, z: -35.5, yBottom: 0, kind: "oak", scale: 0.9 },
      { x: -25, z: 35.5, yBottom: 0, kind: "pine", scale: 1.0 },
      { x: -10, z: 35.5, yBottom: 0, kind: "oak", scale: 0.95 },
      { x: 30, z: -35.5, yBottom: H, kind: "pine", scale: 0.9 },
      { x: 10, z: 35.5, yBottom: H, kind: "pine", scale: 0.9 },
      { x: 26, z: 35.5, yBottom: H, kind: "oak", scale: 0.85 },
    ],

    bushes: [
      { x: -23, z: -34, yBottom: 0, scale: 1.15 },
      { x: -7, z: -18, yBottom: 0, scale: 1.0 },
      { x: -7, z: 18, yBottom: 0, scale: 1.0 },
      { x: 8, z: -35, yBottom: H, scale: 1.1 },
      { x: 8, z: 35, yBottom: H, scale: 1.1 },
      { x: 35, z: 34, yBottom: H, scale: 1.05 },
    ],

    lamps: [
      { x: -6.2, z: -7.5, yBottom: 0, rotY: -Math.PI / 2, height: 5.8 },
      { x: -6.2, z: 7.5, yBottom: 0, rotY: -Math.PI / 2, height: 5.8 },
      { x: 6.5, z: -7.5, yBottom: H, rotY: Math.PI / 2, height: 5.0 },
      { x: 6.5, z: 7.5, yBottom: H, rotY: Math.PI / 2, height: 5.0 },
      { x: -28, z: -9, yBottom: 0, rotY: 0, height: 5.8 },
      { x: 29, z: 9, yBottom: H, rotY: Math.PI, height: 5.0 },
    ],

    dropZones: [
      { id: "sl-gold", x: 16, z: 0, y: H, type: "gold" },
      { id: "sl-dmg-mid", x: -16, z: 0, y: 0, type: "damage" },
      { id: "sl-arm-n", x: 24, z: -26, y: H, type: "armor" },
      { id: "sl-arm-s", x: -22, z: 26, y: 0, type: "armor" },
      { id: "sl-rep-b", x: -38, z: 22, y: 0, type: "repair" },
      { id: "sl-rep-r", x: 38, z: -12, y: H, type: "repair" },
      { id: "sl-nit-n", x: -18, z: -26, y: 0, type: "nitro" },
      { id: "sl-nit-s", x: 24, z: 26, y: H, type: "nitro" },
    ],

    flags: [
      { team: "blue", x: -39, z: 10, y: 0 },
      { team: "red", x: 38, z: -4, y: H },
    ],

    botSpawns: [
      { team: "red", x: 28, z: 0, y: H, yaw: Math.PI / 2 },
      { team: "red", x: 24, z: -26, y: H, yaw: Math.PI / 2 },
      { team: "red", x: 24, z: 26, y: H, yaw: Math.PI / 2 },
    ],

    waypoints: [
      { x: -22, z: 0 },
      { x: -22, z: -26 },
      { x: -22, z: 26 },
      { x: -34, z: 10 },
      { x: -8, z: 0 },
      { x: 14, z: 0 },
      { x: 24, z: 0 },
      { x: 24, z: -26 },
      { x: 24, z: 26 },
      { x: 36, z: -4 },
      { x: -8, z: -26 },
      { x: 12, z: -26 },
      { x: -8, z: 26 },
      { x: 12, z: 26 },
    ],
  };
}

export const MAPS: Record<MapId, MapDefinition> = {
  sandbox: buildSandbox(),
  polygon: buildPolygon(),
  silence: buildSilence(),
};
