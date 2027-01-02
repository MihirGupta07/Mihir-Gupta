# /nfs quality audit, 2 January 2027

What makes the cars look rough, what is wrong with the R35, and what separates the game from a AAA racer. **Since fixed:** all of section 1, points 1 to 3 of section 2, points 1 and 4 of section 3 (road squares, smoke line), and points 1, 2, 4 and 5 of section 4 (each car drives its own way; wheels follow the ground, though only for the eye; recorded engines, tyres and crashes, with wind, traffic and the city still made in code; gamepads). Point 4 of section 2 is better, not perfect. The rest still stands.

Looked at: all nine cars up close at 1920 × 1080 on High, the original downloads against the files in the game, every wheel measured, four districts, and frame rates on the live site.

## 1. Bugs in the cars

| # | What you see | Cause | Cars |
|---|---|---|---|
| 1 | **Wheels wobble and look crooked** | The downloads have wheels that lean inwards a little (camber). `Gtr.jsx` spins the lean together with the wheel, so it tips in, then out, once per turn. The lean has to stay still while the wheel spins | R35 worst: 3.9°, the edge swings 49 mm. Challenger 2–3° (up to 39 mm), Skyline 2° (23 mm), M2 1.5–2° (24 mm), SF90 and Murciélago 1–1.5° (19 mm). M3 and Corvette are straight |
| 2 | **Tyres missing on the right side** | Both right-hand tyres are inside out in `gtr.glb`, so they are not drawn. You see the white rim through them, and the bottom of the wheel has no tyre. Made by my packing script | R35 only |
| 3 | **F40 wheels ragged and off centre** | Thinned too far: the tyre surface is up to 8 mm or more out of place, and the wheel's centre is 3–9 mm off | F40 |
| 4 | **Number plate below its recess**, with a grey patch where the old plate was | Position set by hand, old plate painted over | R35 |

The white rear window panels and half-white tail lamps of the R35 are in the original design.

## 2. Why the cars look rough

1. **They reflect only sky and a flat floor.** No buildings, road or lights show in the paint, so it reads as plastic. This is the biggest difference from a AAA car, and it affects all nine.
2. **Detail was cut to keep each file near 1 MB.** Body triangles: F40 116,000 → 26,000, R35 57,000 → 26,000, Skyline 55,000 → 26,000, M2 47,000 → 26,000. An R35 tyre went from 17,600 to 900. Shapes stay within about 1 mm, but the shading bends: on the worst 5% of the R35's body it is more than 42° off, against 1° on the Corvette, which was not thinned.
3. **Materials were simplified.** One paint recipe for every car. Where a download has roughness and metal maps (most on the M3 and SF90, a few on the others, none on the R35), they are not used. Rims have one flat colour per corner, and tyres are plain black without lettering.
4. **Jagged edges.** High smooths edges only after the picture is drawn (SMAA), which misses thin panel gaps and spokes.
5. **Low looks much worse.** No shadows, no contact shading, and drawn at no more than one pixel per screen unit, so it is stretched and soft on most laptops and phones. Phones and weaker computers start on Low. A computer that runs under 32 FPS for about 6 seconds is moved to Low, and never moved back.

## 3. The rest of the picture

1. **The road is made of visible squares** up close. The "stones" in the asphalt (`shading.js`, the `tar` line) are hard-edged blocks of 2 and 6 cm.
2. **Buildings are flat boxes** with repeated wall pictures. Windows do not reflect the street.
3. **Lighting does not bounce.** Shade is one even tone, so cars and streets sit apart from each other.
4. **Smoke ends in a straight line** behind the car after leaving the menu.
5. **Traffic and people are simple.** The player's car has 40,000–78,000 triangles; people have no faces.

## 4. Driving and sound

1. **All nine cars drive alike.** They share the M3's handling with three multipliers: speed, acceleration, grip. No weight, drive type (front, rear, all), gearing or turbo of their own.
2. **No real suspension.** The body's lean and squat are drawn on top. Wheels do not move over bumps.
3. **No damage.** Crashes shake the camera and slow the car.
4. **All sound is made in code.** There is not one recorded sound in the project. This is the clearest gap by ear.
5. **No gamepad support.**

## 5. What there is to do

This is the largest gap of all. The only goal is to find 13 places. There are no races, no opponents, no police, no money, no upgrades, no painting or tuning. Most Wanted is built on races and chases.

## 6. What can and can't be reached

- **The limit is the browser and the download.** On this laptop (integrated AMD graphics) the live site runs at 57–77 FPS on High, and the graphics chip already uses 11–13 of the 16.7 ms a 60 FPS frame allows. There is room for about one expensive effect, unless something else is made cheaper.
- **Full AAA is not realistic.** Those games have teams of hundreds, scanned cars and streets, recorded engines, and downloads of 50–100 GB. This one loads about 12 seconds on a 20 Mbit/s line.
- **Realistic target:** cars and streets as good as a strong mobile racer, with races and a police chase that are fun. Most of that is in reach.
- **Rights.** Part names in most of the car files suggest they come from commercial games. A game meant to grow should have cars with a clear licence.

## 7. Order I would do it in

1. **Fix the cars:** the four bugs in section 1, and less thinning where it shows (wheels and tyres first, then the bodies of the R35, F40 and Skyline). Files grow to perhaps 2–3 MB; only the chosen car loads at the start.
2. **Make paint look like paint:** reflections of the real street around the car, the original surface maps where there are any, better edge smoothing.
3. **Fix the road squares and the smoke line,** and let quality go back up after a slow moment.
4. **Recorded engine, tyre and crash sounds,** one set per engine type.
5. **Give each car its own character:** weight, drive type, gearing, moving wheels.
6. **Something to win:** first races with opponents, then a police chase.
