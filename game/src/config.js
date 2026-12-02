// config.js — every tunable number, car and track of Ember Ridge GP in one place.
// Nothing here is loaded from the network; all art is drawn and all sound is
// synthesised by the game itself.

export const GAME_TITLE = 'Ember Ridge GP';
export const LAP_COUNT = 3;
export const TRACK_WIDTH = 116; // pixels of asphalt, centreline to centreline half is 58
export const WORLD = { width: 3400, height: 2400 };

// World-space physics, tuned for a 60 Hz fixed step.
export const PHYSICS = {
  engineForce: 620, // px/s^2 at full throttle
  brakeForce: 980,
  reverseForce: 320,
  drag: 0.42, // 1/s, quadratic-ish drag folded into a linear term
  rollingDrag: 26,
  maxReverseSpeed: 170,
  steerRate: 2.55, // rad/s at full lock and speed
  steerSpeedBlend: 55, // px/s at which steering reaches full authority
  gripAsphalt: 7.5, // 1/s decay of lateral slide on asphalt
  gripOffTrack: 2.4,
  gripHandbrake: 2.1,
  offTrackTopSpeed: 260, // px/s cap while on grass
  driftSmokeSpeed: 300, // lateral px/s that starts leaving smoke
  driftScrub: 0.55, // forward speed lost per second while drifting hard
  carRadius: 26,
};

// Player car choices: same chassis, three different characters.
export const CARS = [
  {
    id: 'comet',
    name: 'Comet S',
    tag: 'Balanced',
    color: '#ff7a1a',
    accent: '#ffd23e',
    topSpeed: 565, // px/s (~235 km/h on the HUD scale)
    acceleration: 1.0,
    grip: 1.0,
    description: 'Even everywhere. Forgiving in the hairpins.',
  },
  {
    id: 'falcon',
    name: 'Falcon GT',
    tag: 'Top speed',
    color: '#2f7bff',
    accent: '#9fd0ff',
    topSpeed: 612,
    acceleration: 0.88,
    grip: 0.92,
    description: 'Fastest on the straights, lazier through corners.',
  },
  {
    id: 'badger',
    name: 'Badger X',
    tag: 'Grip',
    color: '#7ac70c',
    accent: '#e3ff7a',
    topSpeed: 528,
    acceleration: 0.97,
    grip: 1.18,
    description: 'Sticks to the road. Brake later, carry more speed.',
  },
];

// The rivals. Original names, original colours.
export const RIVALS = [
  { name: 'Mara Voss', color: '#e63946', accent: '#ffb3ba', skill: 0.985, aggression: 0.9 },
  { name: 'Juno Park', color: '#8e44ad', accent: '#d7b3ff', skill: 0.965, aggression: 0.75 },
  { name: 'Theo Lindqvist', color: '#e8e8e8', accent: '#9aa5b1', skill: 0.945, aggression: 0.6 },
];

// Track control points. The loop is closed and smoothed with Catmull-Rom;
// the first point sits on the start/finish straight.
export const TRACKS = [
  {
    id: 'ember',
    name: 'Ember Ridge',
    tag: 'Twisty · hairpins · late braking',
    description: 'A mountain loop: a long downhill straight, then a hairpin that punishes late braking.',
    points: [
      [700, 1900], [1350, 1960], [2050, 1900], [2580, 1680], [2820, 1280],
      [2720, 860], [2320, 620], [1920, 700], [1760, 1060], [1420, 1120],
      [1120, 880], [820, 700], [520, 900], [470, 1380], [560, 1740],
    ],
  },
  {
    id: 'harbor',
    name: 'Harbor Loop',
    tag: 'Fast · sweepers · one chicane',
    description: 'A harbour-side sweeper. Carry speed through the long right-hander, survive the chicane.',
    points: [
      [700, 1700], [1600, 1880], [2400, 1780], [2900, 1400], [2850, 900],
      [2400, 520], [1600, 460], [900, 560], [560, 1000], [620, 1400],
    ],
  },
];

// HUD speed scale: px/s shown as km/h.
export const SPEED_SCALE = 0.417;
