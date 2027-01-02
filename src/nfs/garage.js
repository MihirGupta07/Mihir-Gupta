// The cars to choose from. Plain data, so it runs in Node. Credits: public/nfs/car-LICENSE.txt
// top, accel, grip: times the M3, which is what physics.js is written for. They drive the car and fill the bars.
// wide: how much further out its sides are than the M3's, in metres, for collisions
// sound: which recording in sounds.js it has
// cyl, rough, red: cylinders, how uneven they sound, and the rev limit, for engine.js
// Where things are, in metres from the middle of the car: plate [height, back, lean, width, its own height if not a quarter of that], tips (exhausts) tail (the left tail lamp) and rev (its reversing light, if it is not the same place) [side, height, back]
// How each one drives. What is left out is as in the M3, which is STOCK
// kg: about what the real one weighs. drive: which wheels are driven. mid: the engine sits behind the seats. air: the engine, in words. says: how it drives, in words
// gears: m/s at which each one runs out, before `top`. shift: seconds without pull while it changes. pull: times the M3's, set so that 0 to 100 comes out as `accel` says
// band: how much more it pulls at the red line than low down. turbo, lag: how much of the pull waits for the turbos, and for how many seconds. launch: pull from a standstill
// loose: how far gas in a bend pushes the tail out. lift: the same for letting go of the gas. angle: of its drifts. dirt: grip and speed off the road. soft: how much the body moves on its springs
export const STOCK = { top: 1, accel: 1, grip: 1, wide: 0, kg: 1350, drive: 'rear', gears: [0, 17, 29, 41, 53, 63], shift: 0.16, pull: 1, band: 0, turbo: 0, lag: 0.3, launch: 1, loose: 0, lift: 0, angle: 1, dirt: 1, soft: 1 };
// from its weight and where the engine is: heavy, how well it brakes, how quickly it answers the wheel
const weigh = ({ kg, mid }) => ({ heavy: kg / STOCK.kg, stop: (STOCK.kg / kg) ** 0.25, agile: (STOCK.kg / kg) ** 0.5 * (mid ? 1.12 : 1) });
Object.assign(STOCK, weigh(STOCK));
export const CLASSES = { bonus: 'Bonus', tuner: 'Tuner', exotic: 'Exotic' };
export const CARS = [
  { id: 'm3', kind: 'bonus', maker: 'BMW', name: 'M3 GTR', file: 'car.glb?v=3', top: 1, accel: 1, grip: 1, sound: 'euro', cyl: 8, rough: 0.16, red: 8200, plate: [0.69, -2.312, 0, 0.5], tips: [[0.4, 0.25, -2.3], [-0.4, 0.25, -2.3]], tail: [0.52, 0.8, -2.25], rev: [0.52, 0.67, -2.27],
    air: 'V8', says: 'Sharp and even. The one to beat' },
  { id: 'corvette', kind: 'bonus', maker: 'Chevrolet', name: 'Corvette C6', by: 'Sgt. Cross', top: 0.97, accel: 0.96, grip: 0.97, wide: 0.06, sound: 'muscle', cyl: 8, rough: 0.3, red: 7000, plate: [0.6, -2.14, 0.21, 0.46, 0.2], tips: [[0.96, 0.15, -0.6], [-0.96, 0.15, -0.6]], tail: [0.51, 0.79, -2.07],
    kg: 1460, gears: [0, 20, 33, 46, 57, 64], shift: 0.2, pull: 1.016, band: -0.15, launch: 0.88, loose: 0.22, angle: 1.06, air: 'V8', says: 'Pulls from low down, in long gears' },
  { id: 'skyline', kind: 'tuner', maker: 'Nissan', name: 'Skyline GT-R', by: 'R34', top: 0.91, accel: 0.93, grip: 1, sound: 'six', cyl: 6, rough: 0.12, red: 8000, plate: [0.51, -2.262, 0, 0.3], tips: [[0.34, 0.4, -2.3]], tail: [0.57, 0.82, -2.19],
    kg: 1560, drive: 'all', gears: [0, 15, 26, 37, 48, 59], shift: 0.2, pull: 0.956, band: 0.1, turbo: 0.3, lag: 0.45, angle: 0.9, soft: 1.05, air: 'Twin-turbo six', says: 'Grips on dirt, and waits for its turbos' },
  { id: 'gtr', kind: 'tuner', maker: 'Nissan', name: 'GT-R', by: 'R35', top: 0.96, accel: 1.05, grip: 1.01, wide: 0.2, sound: 'six', cyl: 6, rough: 0.2, red: 7000, plate: [0.6, -2.345, 0.3, 0.37, 0.2], tips: [[0.06, 0.78, -2.33], [-0.06, 0.78, -2.33]], tail: [0.6, 0.79, -2.14],
    kg: 1740, drive: 'all', gears: [0, 16, 28, 40, 51, 61], shift: 0.09, pull: 0.993, turbo: 0.18, lag: 0.25, launch: 1.3, angle: 0.8, soft: 0.85, air: 'Twin-turbo V6', says: 'The hardest start, and hard to unsettle' },
  { id: 'm2', kind: 'tuner', maker: 'BMW', name: 'M2', by: 'G87', top: 0.9, accel: 0.91, grip: 1.03, wide: 0.06, sound: 'six', cyl: 6, rough: 0.1, red: 7200, plate: [0.72, -2.245, 0.25, 0.42], tips: [[0.42, 0.26, -2.3], [-0.42, 0.26, -2.3]], tail: [0.66, 0.79, -2.13],
    kg: 1730, gears: [0, 12, 20, 28, 36, 44, 53, 60], shift: 0.1, pull: 0.947, turbo: 0.14, lag: 0.2, loose: 0.2, angle: 1.08, air: 'Twin-turbo six', says: 'Eight short gears, and easy to slide' },
  { id: 'hellcat', kind: 'tuner', maker: 'Dodge', name: 'Challenger', by: 'SRT Hellcat', top: 0.95, accel: 1.03, grip: 0.88, wide: 0.07, sound: 'muscle', cyl: 8, rough: 0.42, red: 6200, plate: [0.48, -2.51, 0.125, 0.42], tips: [[0.56, 0.24, -2.55], [-0.56, 0.24, -2.55]], tail: [0.51, 0.82, -2.4],
    kg: 2020, gears: [0, 14, 23, 32, 41, 49, 56, 61], shift: 0.14, pull: 1.209, band: -0.3, launch: 0.72, loose: 0.26, angle: 1.14, soft: 1.4, air: 'Supercharged V8', says: 'Heavy, late to stop, and loose at the back' },
  { id: 'murcielago', kind: 'exotic', maker: 'Lamborghini', name: 'Murciélago', by: 'LP 640', top: 0.99, accel: 0.99, grip: 0.95, wide: 0.09, sound: 'exotic', cyl: 12, rough: 0.08, red: 8000, plate: [0.57, -2.155, 0.39, 0.42], tips: [[0.07, 0.38, -2.2], [-0.07, 0.38, -2.2]], tail: [0.63, 0.7, -2.04],
    kg: 1780, drive: 'all', mid: 1, gears: [0, 20, 33, 45, 55, 63], shift: 0.2, pull: 0.946, band: 0.45, launch: 1.1, lift: 0.38, angle: 0.92, soft: 0.75, air: 'V12', says: 'Comes alive near the red line' },
  { id: 'f40', kind: 'exotic', maker: 'Ferrari', name: 'F40', top: 0.98, accel: 0.95, grip: 0.94, wide: 0.09, sound: 'exotic', cyl: 8, rough: 0.05, red: 7800, plate: [0.62, -2.06, 0, 0.42], tips: [[0.07, 0.33, -2.15], [-0.07, 0.33, -2.15]], tail: [0.6, 0.58, -2.08],
    kg: 1250, mid: 1, gears: [0, 21, 35, 48, 60], shift: 0.24, pull: 1.125, band: 0.15, turbo: 0.45, lag: 0.7, launch: 0.9, loose: 0.3, lift: 0.38, angle: 1.05, soft: 0.65, dirt: 0.9, air: 'Twin-turbo V8', says: 'Light and nervous. Nothing, then all of it at once' },
  { id: 'sf90', kind: 'exotic', maker: 'Ferrari', name: 'SF90 Stradale', top: 1, accel: 1.06, grip: 1.04, wide: 0.03, sound: 'exotic', cyl: 8, rough: 0.07, red: 8000, plate: [0.62, -2.165, 0, 0.3], tips: [[0.28, 0.72, -2.15], [-0.28, 0.72, -2.15]], tail: [0.66, 0.79, -1.95],
    kg: 1630, drive: 'all', mid: 1, gears: [0, 13, 22, 30, 38, 46, 54, 62], shift: 0.06, pull: 0.988, turbo: 0.06, lag: 0.12, launch: 1.25, lift: 0.12, angle: 0.84, soft: 0.7, dirt: 1.1, air: 'Hybrid V8', says: 'No gap between gears, and no waiting' },
].map((c) => ({ ...STOCK, ...(c.drive && { dirt: 1.3, launch: 1.2 }), file: `cars/${c.id}.glb?v=2`, ...c, ...weigh({ ...STOCK, ...c }) }));
export const carById = Object.fromEntries(CARS.map((c) => [c.id, c]));

const SPAN = { top: [0.86, 1.01], accel: [0.86, 1.07], grip: [0.84, 1.05] }; // the empty and the full end of each bar
export const bars = (c) => ['top', 'accel', 'grip'].map((k) => (c[k] - SPAN[k][0]) / (SPAN[k][1] - SPAN[k][0]));
/** From one car to the next, round and round; or with a class, to the first car of the next class */
export function step(id, by, whole) {
  const n = CARS.length, at = CARS.findIndex((c) => c.id === id);
  if (!whole) return CARS[(at + by + n) % n].id;
  const kinds = Object.keys(CLASSES), to = kinds[(kinds.indexOf(CARS[at].kind) + by + kinds.length) % kinds.length];
  return CARS.find((c) => c.kind === to).id;
}
