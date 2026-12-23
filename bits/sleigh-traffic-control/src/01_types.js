// The gameplay plane, the simulation constants and the four kinds of sleigh.
// Every interactive coordinate in the game is in plane units: 400 wide, 520 high, y down.
const PLANE = { w: 400, h: 520, minX: 14, maxX: 386, minY: 16, maxY: 476 };
const DT = 1 / 60;               // one simulation step, for prediction and for live flight alike
const CAUTION_MARGIN = 9;        // separation above contact that still earns an amber marker
const NEAR_MARGIN = 6;           // separation above contact that counts as a close call
const HOLD_SECONDS = 1.5;
const MAX_DELAY = 4;
const DROP_HEIGHT = 19;          // sleighs release their present this far above the chimney mouth

// speed, accel: plane units per second. radius: collision radius of each body node.
// gap: distance along the route between the reindeer node and the sleigh node. turn: minimum turning radius.
const TYPES = {
  standard: { id: 'standard', name: 'Standard', speed: 60, accel: 62, radius: 9, gap: 25, turn: 24 },
  heavy:    { id: 'heavy',    name: 'Heavy',    speed: 46, accel: 22, radius: 12, gap: 31, turn: 46 },
  express:  { id: 'express',  name: 'Express',  speed: 94, accel: 110, radius: 9, gap: 25, turn: 34 },
  nimble:   { id: 'nimble',   name: 'Nimble',   speed: 52, accel: 90, radius: 6.5, gap: 20, turn: 12 }
};

// Identity is a colour and a symbol, so it never rests on colour alone.
const MARKS = [
  { id: 'star',  name: 'Star',  color: '#f0d79a', rgb: [240, 215, 154] },
  { id: 'moon',  name: 'Moon',  color: '#a9d3e6', rgb: [169, 211, 230] },
  { id: 'pine',  name: 'Pine',  color: '#b3cc9d', rgb: [179, 204, 157] },
  { id: 'bell',  name: 'Bell',  color: '#e6ad8a', rgb: [230, 173, 138] },
  { id: 'flake', name: 'Flake', color: '#cdbde2', rgb: [205, 189, 226] }
];
