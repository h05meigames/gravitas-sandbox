// GRAVITAS — a 2D physics sandbox. Shared constants: world size, tools,
// challenges, materials and tuning. One job: the numbers every other file
// agrees on.
export const WORLD_W = 1280;
export const WORLD_H = 720;
export const TOOLBAR_H = 64;
export const GROUND_Y = 660;
export const STEP = 1 / 60;
export const GRAVITY_EARTH = 980;
export const BEST_KEY = 'gravitas-best-score';

// The bridge gap in the ground: the rover must cross from the left cliff
// to the right one.
export const GAP_LEFT = 560;
export const GAP_RIGHT = 720;

// The tower goal: any player-built piece whose top crosses this line wins.
export const TOWER_LINE_Y = 150;

// Knock-down targets live on this platform.
export const TARGET_PLATFORM = { x: 1010, y: 540, w: 220, h: 16 };

// Gravity presets, cycled with G.
export const GRAVITIES = [
  { name: 'Moon', value: 320 },
  { name: 'Earth', value: 980 },
  { name: 'Jupiter', value: 1900 },
];

// Toolbar tools, in order. key selects, icon is drawn by render.js.
export const TOOLS = [
  { id: 'beam', label: 'Beam', key: '1', hint: 'drag to span' },
  { id: 'block', label: 'Block', key: '2', hint: 'click to drop' },
  { id: 'ball', label: 'Ball', key: '3', hint: 'click to drop' },
  { id: 'wheel', label: 'Wheel', key: '4', hint: 'click to drop' },
  { id: 'rope', label: 'Rope', key: '5', hint: 'body to body' },
  { id: 'wrecker', label: 'Wrecker', key: '6', hint: 'hang a ball' },
  { id: 'grab', label: 'Grab', key: '7', hint: 'drag bodies' },
  { id: 'erase', label: 'Erase', key: '8', hint: 'click to remove' },
];

// Challenge tabs, in order.
export const CHALLENGES = [
  { id: 'free', label: 'Free Play', blurb: 'Build anything.' },
  { id: 'tower', label: 'Tower', blurb: 'Reach the gold line.' },
  { id: 'knockdown', label: 'Knockdown', blurb: 'Knock all crates off.' },
  { id: 'bridge', label: 'Bridge', blurb: 'Span the gap, drive across.' },
];

// Material look and feel: density, bounce, grip and palette.
export const MATERIALS = {
  wood: { density: 1.0, restitution: 0.12, friction: 0.55, fill: '#b07a3f', dark: '#7d5527', light: '#d9a55e' },
  steel: { density: 2.2, restitution: 0.05, friction: 0.35, fill: '#8d99a8', dark: '#5b6673', light: '#c3cedb' },
  rubber: { density: 0.8, restitution: 0.55, friction: 0.9, fill: '#3c4654', dark: '#232a33', light: '#5d6b7d' },
  crate: { density: 1.1, restitution: 0.1, friction: 0.6, fill: '#c98f4a', dark: '#8a5f2c', light: '#e8b877' },
  target: { density: 1.1, restitution: 0.1, friction: 0.6, fill: '#c94f43', dark: '#8e2f26', light: '#e88a7d' },
  stone: { density: 2.6, restitution: 0.02, friction: 0.8, fill: '#9a938a', dark: '#6e6862', light: '#c4beb4' },
  glass: { density: 0.9, restitution: 0.3, friction: 0.2, fill: '#9fd8e8', dark: '#5aa7bd', light: '#d2f0f8' },
};
