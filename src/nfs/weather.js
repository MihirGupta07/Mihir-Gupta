// The looks the city can have. One grade (GRADE in scene/post.jsx) covers all of them; only the light, the air and the water on the road change.
// sun, hemi: [colour, strength] or [sky, ground, strength]. haze: [away from the sun, towards it]. fog: thickness per metre. mist, shaft: drifting haze, and sunbeams in it.
// lamp: how much street, shop and flood lights show on what is near them. glow: lit windows and signs. beam: headlights. puddle: how far standing water spreads. damp, rain: 0 to 1
export const WEATHER = {
  sun: { name: 'Hazy sun', sun: ['#ffcf98', 4], hemi: ['#9db2c8', '#746e60', 1.95], haze: ['#96a2aa', '#c4a77e'], sky: '#5b7288', cloud: [0.42, '#858a8f', '#ecd8b8'], disc: 1, env: 0.9, fog: 0.00098, mist: 0.5, shaft: 0.85, lamp: 0.4, glow: 1, beam: 0.3, puddle: -0.085, damp: 0, rain: 0, shadows: true },
  overcast: { name: 'Overcast', sun: ['#dfe2e2', 0.8], hemi: ['#b2bfcb', '#6f6d68', 2.5], haze: ['#a2abb1', '#b6b6b0'], sky: '#77828b', cloud: [0.9, '#70787e', '#b3b8b9'], disc: 0.12, env: 0.8, fog: 0.0015, mist: 1, shaft: 0.1, lamp: 1, glow: 1.1, beam: 0.8, puddle: 0, damp: 0.35, rain: 0, shadows: false },
  rain: { name: 'Light rain', sun: ['#c9d2da', 0.4], hemi: ['#93a3b3', '#575a5e', 2.25], haze: ['#838d95', '#94989a'], sky: '#566069', cloud: [1, '#4d565d', '#899094'], disc: 0, env: 0.7, fog: 0.0021, mist: 1.3, shaft: 0, lamp: 1.7, glow: 1.25, beam: 1.5, puddle: 0.13, damp: 1, rain: 1, shadows: false },
};
