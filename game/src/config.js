// Every tuning number, colour, car, track and driver in one place.
// Senja GP: a night street-circuit Grand Prix around the fictional harbour town
// Pelabuhan Senja. Top-down 2D canvas, 6 cars, 3 laps, 3 tracks, 3 cars.
export const STEP = 1 / 60;
export const LAPS = 3;
export const GRID_SIZE = 6;

/** World size in pixels; the camera follows the player inside it. */
export const WORLD = { width: 3600, height: 2400 };
export const TRACK_WIDTH = 132;

/** Points for finishing 1st..6th, plus the bonuses in race.js. */
export const FINISH_POINTS = [25, 18, 15, 12, 10, 8];
export const OVERTAKE_POINTS = 2;
export const BEST_LAP_POINTS = 5;
export const CLEAN_LAP_POINTS = 3;

export const PALETTE = {
  backdrop: '#0b0e1a',
  water: '#0e2a4a',
  waterDeep: '#0a1f38',
  grass: '#12291b',
  sand: '#3a3222',
  asphalt: '#2e3138',
  asphaltEdge: '#4a4e57',
  curbRed: '#d8443c',
  curbWhite: '#e8e4d8',
  centreLine: '#c9a227',
  wall: '#5a5148',
  panel: '#171b2b',
  panelEdge: '#2c3350',
  text: '#eef1f5',
  muted: '#9aa3b8',
  accent: '#ffb03a',
  boost: '#37e0c8',
  playerTag: '#ffd23f',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** The three cars: same engine, different handling, silhouette and top speed. */
export const CARS = [
  {
    id: 'kancil',
    name: 'Kancil R-1',
    blurb: 'Light hatch, darting. Quick off the line, tops out early.',
    color: '#ffd23f',
    dark: '#8a6d00',
    length: 40,
    width: 20,
    topSpeed: 640,
    accel: 460,
    brake: 720,
    grip: 0.94,
    steer: 2.9,
    shape: 'hatch',
  },
  {
    id: 'elang',
    name: 'Elang GT',
    blurb: 'Balanced coupe. The safe pick for every circuit.',
    color: '#e5534b',
    dark: '#7c1d18',
    length: 44,
    width: 21,
    topSpeed: 720,
    accel: 380,
    brake: 700,
    grip: 0.89,
    steer: 2.55,
    shape: 'coupe',
  },
  {
    id: 'banteng',
    name: 'Banteng V8',
    blurb: 'Long-nose muscle. Fastest straight, loosest tail, loves to drift.',
    color: '#4fc3f7',
    dark: '#14506e',
    length: 48,
    width: 22,
    topSpeed: 800,
    accel: 320,
    brake: 660,
    grip: 0.82,
    steer: 2.3,
    shape: 'muscle',
  },
];

/** The six drivers. The player picks a car; rivals take the rest. */
export const DRIVERS = [
  { name: 'Arya', tag: 'YOU', car: 1, skill: 1.0, color: '#ffd23f' },
  { name: 'Rara Kilat', tag: 'RARA', car: 0, skill: 0.99, color: '#ff8fb2' },
  { name: 'Bimo Tanjung', tag: 'BIMO', car: 2, skill: 0.97, color: '#7ee081' },
  { name: 'Sinta Laras', tag: 'SINTA', car: 1, skill: 0.95, color: '#c99aff' },
  { name: 'Dewi Ombak', tag: 'DEWI', car: 0, skill: 0.93, color: '#ffb03a' },
  { name: 'Agus Pelita', tag: 'AGUS', car: 2, skill: 0.9, color: '#9ad1ff' },
];

/**
 * The three circuits. Each is a closed loop of control points (world pixels);
 * track.js smooths them into a centreline. Named places on each circuit are
 * drawn by the renderer: harbour, market, hairpin, straight.
 */
export const TRACKS = [
  {
    id: 'pelabuhan',
    name: 'Pelabuhan Loop',
    place: 'Harbour ring road, Pelabuhan Senja',
    blurb: 'Fast harbour loop. One hairpin, one long straight, sea on your left.',
    points: [
      [520, 620], [1150, 380], [1950, 340], [2650, 430], [3080, 700],
      [3150, 1180], [2880, 1620], [2250, 1820], [1650, 1700], [1780, 1320],
      [1250, 1240], [720, 1080],
    ],
    boosts: [0.18, 0.62],
    landmarks: [
      { s: 0.05, kind: 'grandstand', label: 'Tribun Senja' },
      { s: 0.3, kind: 'harbour', label: 'Dermaga 3' },
      { s: 0.55, kind: 'market', label: 'Pasar Senja' },
      { s: 0.82, kind: 'hairpin', label: 'Tikungan Jangkar' },
    ],
  },
  {
    id: 'pasar',
    name: 'Pasar Senja Street',
    place: 'Old market streets, night stalls',
    blurb: 'Tight street circuit. Brake early, ninety-degree corners everywhere.',
    points: [
      [620, 520], [1450, 460], [2250, 520], [2680, 760], [2720, 1240],
      [2380, 1640], [1680, 1760], [1080, 1620], [820, 1220], [900, 820],
    ],
    boosts: [0.12, 0.5],
    landmarks: [
      { s: 0.08, kind: 'market', label: 'Pasar Senja' },
      { s: 0.35, kind: 'grandstand', label: 'Tribun Batik' },
      { s: 0.6, kind: 'hairpin', label: 'Tikungan Becak' },
      { s: 0.85, kind: 'market', label: 'Warung Kopi 24' },
    ],
  },
  {
    id: 'tanjung',
    name: 'Tanjung Hairpin',
    place: 'Cliff road above the bay',
    blurb: 'Two hairpins and the longest straight in Senja. Top speed matters.',
    points: [
      [520, 980], [1250, 620], [2100, 520], [2850, 620], [3120, 980],
      [2900, 1420], [2250, 1560], [2350, 1150], [1650, 1050], [1050, 1300],
      [700, 1500],
    ],
    boosts: [0.22, 0.7],
    landmarks: [
      { s: 0.04, kind: 'harbour', label: 'Teluk Senja' },
      { s: 0.3, kind: 'hairpin', label: 'Tikungan Tebing' },
      { s: 0.52, kind: 'grandstand', label: 'Tribun Mercusuar' },
      { s: 0.78, kind: 'hairpin', label: 'Tikungan Jangkar' },
    ],
  },
];

export const BEST_KEY = 'senja-gp.best';
