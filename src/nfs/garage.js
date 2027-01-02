// The cars to choose from. Plain data, so it runs in Node. Credits: public/nfs/car-LICENSE.txt
// top, accel, grip: times the M3, which is what physics.js is written for. They drive the car and fill the bars.
// wide: how much further out its sides are than the M3's, in metres, for collisions
// sound: which recording in sounds.js it has
// cyl, rough, red: cylinders, how uneven they sound, and the rev limit, for engine.js
// Where things are, in metres from the middle of the car: plate [height, back, lean, width, its own height if not a quarter of that], tips (exhausts) tail (the left tail lamp) and rev (its reversing light, if it is not the same place) [side, height, back]
export const CLASSES = { bonus: 'Bonus', tuner: 'Tuner', exotic: 'Exotic' };
export const CARS = [
  { id: 'm3', kind: 'bonus', maker: 'BMW', name: 'M3 GTR', file: 'car.glb?v=3', top: 1, accel: 1, grip: 1, sound: 'euro', cyl: 8, rough: 0.16, red: 8200, plate: [0.69, -2.312, 0, 0.5], tips: [[0.4, 0.25, -2.3], [-0.4, 0.25, -2.3]], tail: [0.52, 0.8, -2.25], rev: [0.52, 0.67, -2.27] },
  { id: 'corvette', kind: 'bonus', maker: 'Chevrolet', name: 'Corvette C6', by: 'Sgt. Cross', top: 0.97, accel: 0.96, grip: 0.97, wide: 0.06, sound: 'muscle', cyl: 8, rough: 0.3, red: 7000, plate: [0.6, -2.14, 0.21, 0.46, 0.2], tips: [[0.96, 0.15, -0.6], [-0.96, 0.15, -0.6]], tail: [0.51, 0.79, -2.07] },
  { id: 'skyline', kind: 'tuner', maker: 'Nissan', name: 'Skyline GT-R', by: 'R34', top: 0.91, accel: 0.93, grip: 1, sound: 'six', cyl: 6, rough: 0.12, red: 8000, plate: [0.51, -2.262, 0, 0.3], tips: [[0.34, 0.4, -2.3]], tail: [0.57, 0.82, -2.19] },
  { id: 'gtr', kind: 'tuner', maker: 'Nissan', name: 'GT-R', by: 'R35', top: 0.96, accel: 1.05, grip: 1.01, wide: 0.2, sound: 'six', cyl: 6, rough: 0.2, red: 7000, plate: [0.6, -2.345, 0.3, 0.37, 0.2], tips: [[0.06, 0.78, -2.33], [-0.06, 0.78, -2.33]], tail: [0.6, 0.79, -2.14] },
  { id: 'm2', kind: 'tuner', maker: 'BMW', name: 'M2', by: 'G87', top: 0.9, accel: 0.91, grip: 1.03, wide: 0.06, sound: 'six', cyl: 6, rough: 0.1, red: 7200, plate: [0.72, -2.245, 0.25, 0.42], tips: [[0.42, 0.26, -2.3], [-0.42, 0.26, -2.3]], tail: [0.66, 0.79, -2.13] },
  { id: 'hellcat', kind: 'tuner', maker: 'Dodge', name: 'Challenger', by: 'SRT Hellcat', top: 0.95, accel: 1.03, grip: 0.88, wide: 0.07, sound: 'muscle', cyl: 8, rough: 0.42, red: 6200, plate: [0.48, -2.51, 0.125, 0.42], tips: [[0.56, 0.24, -2.55], [-0.56, 0.24, -2.55]], tail: [0.51, 0.82, -2.4] },
  { id: 'murcielago', kind: 'exotic', maker: 'Lamborghini', name: 'Murciélago', by: 'LP 640', top: 0.99, accel: 0.99, grip: 0.95, wide: 0.09, sound: 'exotic', cyl: 12, rough: 0.08, red: 8000, plate: [0.57, -2.155, 0.39, 0.42], tips: [[0.07, 0.38, -2.2], [-0.07, 0.38, -2.2]], tail: [0.63, 0.7, -2.04] },
  { id: 'f40', kind: 'exotic', maker: 'Ferrari', name: 'F40', top: 0.98, accel: 0.95, grip: 0.94, wide: 0.09, sound: 'exotic', cyl: 8, rough: 0.05, red: 7800, plate: [0.62, -2.06, 0, 0.42], tips: [[0.07, 0.33, -2.15], [-0.07, 0.33, -2.15]], tail: [0.6, 0.58, -2.08] },
  { id: 'sf90', kind: 'exotic', maker: 'Ferrari', name: 'SF90 Stradale', top: 1, accel: 1.06, grip: 1.04, wide: 0.03, sound: 'exotic', cyl: 8, rough: 0.07, red: 8000, plate: [0.62, -2.165, 0, 0.3], tips: [[0.28, 0.72, -2.15], [-0.28, 0.72, -2.15]], tail: [0.66, 0.79, -1.95] },
].map((c) => ({ file: `cars/${c.id}.glb?v=2`, ...c }));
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
