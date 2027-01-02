# /nfs: city audit and Rockport art direction

Audited 2026-12-31 at commit a83b2ef, from the code and from screenshots of the running game in all five districts.

> **Update: the road network has since been rebuilt (section 8).** Sections 1 to 3 describe the city before that. Weaknesses 2, 6 and 8 are dealt with, and most of the Roads and Highway lists in section 3.

## 1. How the world is built

Nearly everything is generated at load. The downloaded 3D assets are the nine cars to drive (section 25) and the street models (section 24). Poster images are the portfolio's own project screenshots.

| System | Where | How it works | Kind |
|---|---|---|---|
| Layout | `src/nfs/city.js` | Pure data, no rendering. Physics, traffic, routing, both maps and the renderer all read it | Procedural, fixed seeds |
| Terrain | `base()`, `land()`; `terrain()` in `City.jsx` | Height function; 8 x 8 cells, 3 detail levels, graded flat beside roads | Procedural |
| Roads | `NODES`, `ROAD_DEFS` | 30 named roads, 15.5 km, 87 edges, smooth curves through hand-placed nodes with a `lift` for bridges | Hand-placed, procedural mesh |
| Junctions | `buildRoads()` | A disc of plain tarmac over the crossing; zebras and stop lines on the downtown grid only | Procedural |
| Buildings | `LOTS`, `buildCity()` | 852 boxes in 7 facade kinds. Tall ones step in once; houses and sheds get pitched roofs | Procedural |
| Portfolio places | `PLACE_DEFS`, `buildPlace()` | 14 places, 10 looks | Hand-specified, built from boxes |
| Set pieces | `buildSetpieces()` | Plaza, suspension bridge, 3 harbour cranes, tunnel, 13 posters | Hand-specified, built from boxes |
| Textures | `textures.js` | All painted on canvas: facades, one shopfront strip, one lobby strip, one 8-row trim sheet, four road types | Procedural |
| Light | `Game.jsx`, `bake.js`, `post.jsx` | One low sun, sky light, baked ground light, volumetric fog, planar mirrors, AO, bloom, grade | Procedural |
| Traffic | `traffic.js` | 15 cars (6 on low), 4 body types, obeys lanes and signals. **No parked cars** | Procedural |
| Plants and props | `city.js`, `City.jsx` | 1,188 trees (one round tree, one palm), 744 lamps, 17 signalled junctions, 78 containers, 9 stacks | Procedural |
| Culling | `stream.js` | Cells, skyline occlusion, quantised vertices | Procedural |

Districts are rectangles in `districtAt()`: downtown (137 buildings, median 29.5 m, tallest 92.9 m), Rosewood (265), Camden Beach (258), Industrial (102), Highway (90).

Camera: 60 degree base field of view that widens with speed, far plane 2,600 m, exponential haze.

## 2. Visual weaknesses, worst first

1. **Bare streets.** Between kerb and wall there are only lamps and trees. No parked cars, hydrants, bins, meters, signs, wires, fences or barriers.
2. **No kerbs.** The pavement is a flat strip 6 cm *below* the road surface, so road, pavement and grass read as one sheet.
3. **One shopfront strip everywhere.** The same 8 shops in the same order, on 274 buildings, including 18 in the industrial yards and 43 beside the highway.
4. **Flat facades.** Windows are paint and normal map on a box. No fire escapes, awnings, balconies, AC units, bays or corner entrances.
5. **Houses are unfinished.** No doors, porches, chimneys, driveways, garages or fences. One siding, so Rosewood is rows of pale blocks.
6. **The highway doesn't feel like one.** No median, gantries, exit signs or ramps. 8 of its 9 junctions are flat crossings with ordinary streets.
7. **Mihir Tower's ground floor is a blank grey box**, and it is the menu backdrop.
8. **Tunnel portal and piers are plain slabs.** The Skyway is the only flyover, and crosses mostly empty grass.
9. **Weak skyline.** Towers share one step-in shape, and haze washes out whole views facing the sun.
10. **Trees are lollipops**, identical apart from tint.
11. **Ghosted reflections (a defect).** Damp tarmac blurs its mirror with 4 fixed samples, so each lamp shows as 4 separate dashes and a green signal as 4 green dots (`shading.js`, the `wet` block).

## 3. What is missing

- **Roads:** raised kerbs, medians, turn arrows, manholes, patches and skid marks, gutters, junction markings outside downtown.
- **Highway:** gantries, exit signs, crash barriers, expansion joints, on and off ramps, a stacked interchange.
- **Streets:** parked cars, hydrants, bins, newspaper boxes, meters, bus shelters, street signs, utility poles and wires, roadworks.
- **Buildings:** fire escapes, awnings, blade signs, rooftop water tanks, billboards on roofs, loading docks, alleys.
- **Rosewood:** college campus, bus station, driveways, hedges, picket fences, denser autumn woods.
- **Camden:** boardwalk, pier, lighthouse, motels, seafood shacks.
- **Industrial:** chain-link fences, tanks, pipe racks, conveyors, freight wagons, gantry cranes over the yard.
- **Smashable shortcuts** in the spirit of the original's pursuit breakers. Out of scope unless asked for, since it is gameplay.

## 4. Keep as it is

- `physics.js` and every tuning number in it, including kerbs having no effect on the car.
- `traffic.js` behaviour, `route()`, save format, dossiers, markers, menus, HUD.
- All 14 places: ids, positions, names, interaction radius.
- `scripts/test-nfs.mjs` drives to every place and must keep passing. (Road node positions were on this list; the rebuild replaced them.)
- The one-source-of-truth rule: anything solid goes in `city.js`, so collision, map, shadows and culling agree.
- Builder, trim sheet, cells, occlusion, baked ground light.

## 5. Technical limits

Cost of one whole frame on this laptop's integrated Radeon GPU, waiting for the GPU to finish:

| Quality | Pixels | Downtown | Camden | Bay bridge | Rosewood |
|---|---|---|---|---|---|
| High | 1280 x 960 | 27.3 ms | 25.5 ms | 22.0 ms | 23.9 ms |
| High | 1920 x 1080 | 36.1 ms | not measured | 28.4 ms | not measured |
| Low | 1536 x 864 | 12.9 ms | not measured | not measured | not measured |

- **Pixels are the main cost, not geometry.** The bridge draws more (423 calls, 339k triangles) than downtown (293, 288k) and is faster. The CPU takes 6 to 8 ms of a high frame.
- **High is already over budget at 1080p here.** The game drops itself to low after about six seconds above 31 ms, so many visitors will see low. Every improvement has to look right there.
- `rig.fps` cannot be trusted: it averages 1/dt, and showed 75 to 84 while frames cost over 22 ms.
- Colours are capped at 1.5 and positions at 1/128 m by the vertex packing.
- The road mirror draws the scene a second time, so new props cost twice in high.
- Each new material costs a draw call per visible cell. New detail should use the existing trim sheet.
- Roads are one height per road at a point. Ramps work; a road passing over itself does not.
- Repeated lots mean a change to random-number order moves every building. New placement needs its own seed.

## 6. Art direction

**An overcast-gold autumn afternoon in a worn American port city, 2005.** Brick, stained concrete, rust, wet tarmac.

From sources: Rockport is three boroughs (Rosewood, Camden Beach, Downtown), with Rosewood carrying a college and bus station, and Camden a lighthouse, shipyard, railway and factories. The Camden list is from a fan wiki that may mix in the later NFS World map. No developer source for the colour treatment turned up, so the palette below is a judgement from knowing the game.

| | Rule |
|---|---|
| Light | Low warm sun, neutral grey shadows. Contrast from silhouettes, not from black |
| Colour | Muted: brick, ochre, concrete, olive, rust. Saturation belongs to the car, signals and signs |
| Age | Nothing newer than 2005. No LED screens, glass curtain walls everywhere, or neon |
| Silhouette | Every view ends in something: a tower, a flyover, a crane, a stack, a hill |
| Speed | Detail sits where a driver looks: kerb, shopfront, and overhead every 60 to 100 m |
| Originality | Our own geometry, names and signs. No EA logos, brands or copied map |

| District | Reads as | Signature |
|---|---|---|
| Downtown | Dense brick and concrete canyon | Fire escapes, awnings, water tanks, parked cars both sides |
| Rosewood | Leafy college suburb | Porches, driveways, fences, campus, thick woods |
| Camden Beach | Faded seaside town | Boardwalk, lighthouse, motels, pastel stucco |
| Industrial | Working port and rail yard | Tanks, pipes, chain-link, freight wagons, no shops |
| Highway | Concrete interstate | Median, green gantries, barriers, stacked ramps |

## 7. Plan

Each phase ships by itself, keeps both test scripts passing, and is screenshotted from the same spots.

**Budget:** at the spots measured above, no phase adds more than 1.5 ms on high or 0.7 ms on low. Phase 0 earns room first.

| Phase | Work | Fixes |
|---|---|---|
| 0. Headroom | Mirror skips small props and draws at a lower resolution, fix the ghosted reflections, correct `rig.fps` | 11 |
| 1. Streets | Raised kerbs (visual only), gutters, turn arrows, manholes, junction markings, parked cars, street props in one instanced pool | 1, 2 |
| 2. Downtown | Shopfront variety by building seed, fire escapes, awnings, blade signs, rooftop clutter, tower lobby, 3 more tower shapes | 3, 4, 7, 9 |
| 3. Highway | Median, barriers, gantries, detailed piers and tunnel portal, then ramps at r4 and r10 | 6, 8 |
| 4. Rosewood | Doors, porches, chimneys, driveways, fences, better trees, campus | 5, 10 |
| 5. Camden and Industrial | Boardwalk, lighthouse, motels; tanks, pipes, fences, wagons, shops removed from yards | 3 |
| 6. Light (done, section 11) | Less haze towards the sun, cool shadows, one grade on both qualities | 9 |

**Risks**

- Ramps are the only item that changes the road graph, so they come last in phase 3 and can be dropped alone.
- Parked cars narrow the streets. They stay outside the traffic lanes, are solid, and leave every place's pull-in clear.

## 8. The rebuilt road network

- **Where:** the graph is still `NODES` and `ROAD_DEFS` in `city.js`. All road geometry is built by `buildRoads()` in `scene/roads.js`.
- **Size:** 133 edges, 21.6 km, 8 kinds of road from 3.6 m half-width alleys to the 11 m half-width interstate.
- **Order matters in `ROAD_DEFS`:** a later road settles onto an earlier one where they meet (`host()`). A road that ends on another goes after it, and ramps go last.
- **Junctions are level:** `graded()` flattens the land around every node, so roads meet without a step.
- **Kerbs are a soft 14 cm rise** that the car rides over without being slowed. Guard rails, median barrier, piers and car park walls are solid.
- **Rails stop 3.8 m up**, so a bridge can pass over a road that has them. Keep crossings above 5.6 m.
- **`test-nfs.mjs` now fails on** dead ends, low crossings, grades over 15%, steps in any lane, solids standing in a road, any stretch that cannot be driven in a legal direction, and a car park that cannot be driven to the roof and back.
- **Cost, old and new measured back to back** (high, 1280 x 960, this laptop under more load than in section 5): downtown 34 to 32 ms, Camden 30 to 29, Rosewood 30 to 30, bay bridge 27 to 30.
- **Not done:** a sunken trench underpass (underpasses run beneath raised roads), parked cars, collision for small signs.

## 9. The building kit

This closes weaknesses 3, 4, 5, 7 and most of 9 in section 2.

- **Three layers.** `city.js` decides what stands where (`use`, size, height, forecourt). `scene/kit.js` holds the parts: window walls, shopfronts, lobbies, doors, awnings, fire escapes, balconies, roofs, plant, tanks, signs. `scene/buildings.js` puts parts together: 17 kinds of building in `USES`, the portfolio's own in `LANDMARKS`.
- **To add a kind:** a size in `LOT`, a weight in `LOTS`, a function in `USES`. Forecourt buildings (plaza, gas, diner) choose their plots before the streets fill up.
- **Randomness is `k.r(n)`**, the n-th number of that building, so both levels of detail make the same choices.
- **Two materials draw every building.** Walls use the trim sheet, windows, doors and signs use the `fronts()` atlas. Tiles repeat inside an atlas through `fold` in `shading.js`.
- **Two levels of detail per 110 m cell:** 1.15M triangles in detail (within 90 m, 40 m on low), 154k for the distance. The far version draws the same window tile the near one has behind its piers.
- **`hides`** is the height up to which nothing behind a building can be seen. Occlusion relies on it, so a roof that starts lower, or a building with gaps, needs an entry in `EAVES` or `SEE_THROUGH`.
- **`test-nfs-scene.mjs` now fails on** broken normals, uvs outside the sheet, too many triangles, a kind that is never built, and a building that can be seen through below `hides`.
- **Cost against the original committed version** (high, 1280 x 960, few and noisy samples): downtown 36 to 36 ms, Camden 31 to 33, Rosewood 29 to 34, bay bridge 26 to 36 (this includes the roads of section 8). Longest freeze while loading: 3.0 to about 4 s.
- **Not done:** interiors, damage, and buildings on corners do not yet turn their entrance to the corner.

## 10. Street dressing

- **Where things go:** `src/nfs/dressing.js`, pure data like `city.js`. In order: scenes placed by hand (every portfolio place, the plaza, three building sites), then rules by building, by road, for empty plots, for the freight line, and direction signs worked out from the road graph.
- **To add a kind:** a line in `KINDS` (room it needs, `soft` or `hard`, how far it shows), a function in `MODELS` in `scene/props.js`, and a rule or scene that places it. The test fails if one of the three is missing.
- **Soft or hard.** Soft things (bins, fences, meters) fall over and cost the car a little speed; they stand up again after 12 s once it is 110 m away. Hard things (parked cars, skips, poles) are solid, and go in through `obstacle()` in `city.js`.
- **`put()` refuses** anything on tarmac, in the way into a place, inside a building or on top of something else. Pass `hand: true` on forecourts and squares.
- **Drawing:** one `BatchedMesh` for each of three materials, shared with the buildings. Six versions of each kind, in two levels of detail; slots go to whatever is near the camera.
- **Road wear:** `DIRT` in `scene/roads.js` lists what each kind of district collects; `wear()` in `scene/textures.js` paints the marks. Listed by name in `DECALS`.
- **Cost, props shown against hidden** (high, 1280 x 720): about 2 ms on frames of 21 to 26 ms, 3 or 4 at most in Camden. The road marks are not in that figure.
- **Not done:** the open ground along the freight line in the south-east is still bare, and loose props do not hit each other or the traffic.
- **Check:** `node scripts/test-nfs-props.mjs`

## 11. Light and weather

- **One look, three weathers.** `src/nfs/weather.js` holds `sun` (the default), `overcast` and `rain`, chosen under Settings. They change the light, the air and the water. The grade (`rockport()` in `scene/post.jsx`) is the same for all of them and for both graphics settings, which keeps the districts alike.
- **To add a weather:** one more entry with the same keys. `test-nfs.mjs` fails if a key is missing.
- **Haze:** `hazeAt()` in `scene/shading.js` is cool, and warm towards the sun. The sky's horizon uses it too, so distance fades into the sky. Tall things fade less, to keep the skyline.
- **Placed lights are not real lights.** `scene/bake.js` paints pools into the green channel of the ground map: street lamps, shopfronts, big entrances, loading walls, floodlight masts, tunnel strips. `surface()` reads it once per pixel, so more lamps cost nothing per frame. Blue at zero means "inside a tunnel", where daylight stops.
- **Car lights:** your own are worked out in `surface()` and fall on everything. Traffic gets one flat glowing card per car, on the road only. Brake lights brighten on both.
- **Signals** light their lenses, and reflect in wet road on high. They do not colour the street around them.
- **Rain:** 1,500 streaks on high, 750 on low, moved by the graphics card, and hidden under bridges and in tunnels. Overcast and rain switch off the live sun shadows, which pays for it. Grip does not change.
- **Low** has the same colours, rain and damp, but no mirror, so its puddles do not reflect the street.
- **Materials:** the trim sheet has a metalness channel (bare metal high, paint low, masonry none). Dry tarmac is rougher than its paint and its tyre tracks.
- **Cost** (high, 1280 x 720, medians on the same laptop):

| View | Sun | Overcast | Rain |
|---|---|---|---|
| Downtown junction | 20 to 21 ms | 20.4 ms | 21 to 22 ms |
| Camden shops | 24.9 ms | 26.0 ms | 23.7 ms |
| Bay bridge | 28.5 ms | 25.2 ms | 25.5 ms |
| Interstate tunnel | 19.7 ms | 20.7 ms | 20.2 ms |

  Before this work, in sun: junction 19.6, bridge 27.0, tunnel 16.9 (shorter runs). Low is 13.6 ms at the junction in sun or rain; it was about 11.4 earlier.

## 12. A living city

- **Who does what.** `src/nfs/traffic.js` drives the traffic and `src/nfs/life.js` runs the train, people, helicopter and soundscape; both are plain data and run in Node. `scene/vehicles.js` holds the vehicle models, `scene/Traffic.jsx` and `scene/Life.jsx` draw it all, `scene/batch.js` puts many different small models into one draw.
- **Fleet:** 14 kinds in `FLEET`, from hatchback to bus and tipper. Each district has its own mix (`MIX` in `traffic.js`). To add one: size, mass, pull, lamp positions and a `draw()` in `FLEET`, then a place in `MIX`.
- **Traffic** keeps its lane and its distance, slows for bends, signals before turning, obeys lights and gives way by size of road, waits for the train, overtakes on two-lane roads, goes round whatever is stuck, and turns back if the road is shut. Nobody waits for ever: whoever has waited longest goes first.
- **Distance decides the effort.** Within 45 m vehicles think 12 times a second, to 180 m 6 times, beyond that about twice and in bigger steps. At 340 m they are moved to a street nearer you, out of sight. After fast travel the streets fill at once.
- **Parked:** 1,050 vehicles, placed last in `dressing.js`: kerbs, drives, loading docks, yards, behind offices, and in both kinds of car park. They are solid. `kerbside()` in `city.js` says which streets have them, and traffic leaves them `PARK` metres.
- **People** fade out before the car reaches them, so they can never be hit. **The train** is solid, and the only thing that does not stop for you; its crossing on Quay Road warns about 7 seconds ahead.
- **Sound:** points in the world (Interstate, works, building site, train, crossing bell, helicopter, the three nearest vehicles, horns, sirens) and beds that follow where you are (town, wind, rain, tunnel).
- **Settings:** "People, train and helicopter" turns that activity off, "City sounds" is its own volume. Cranes, fans and billboards always move.
- **Cost** (high, 1280 x 720, switched on and off in turn): people, train, smoke and helicopter 0 to 2 ms, about 1 on average. At the bay bridge, traffic and life together made no measurable difference. Traffic logic takes about 0.05 ms a step. Low is 12 ms.
- **Close to the limit:** the bay bridge now measures 29 to 31 ms on this laptop, and the game drops to low above about 31.
- **Not done:** traffic does not park or pull out, and turning vehicles still brush each other now and then (0.1 to 0.6% of the time in the test).
- **Check:** `node scripts/test-nfs-life.mjs`

## 13. Final review and polish

About 40 places were photographed from the driving camera and from the air, before and after. The ten worst faults, and what was done:

| # | Fault | Fix | Where |
|---|---|---|---|
| 1 | Worn crossings looked like barcodes, leaves like confetti | Wear follows smooth noise; leaves are life size, muted and drifted | `wear()` in `textures.js` |
| 2 | Cars were flat boxes with black windows | Body lofted through seven sections, wheel arches, door gaps, glass that catches the sky, one glossy paint for parked and moving cars | `car()` in `vehicles.js`, `carPaint()` |
| 3 | Interstate and flyovers were bare troughs | 11 sign portals, 7 footbridges (3 over the Interstate), rails and road dirt on the parapets, signs on roofs, rounded median hedges | `structures.js`, `works.js`, `roads.js` |
| 4 | Blank side walls | Two old adverts, a mural, graffiti, bricked-up windows, patches, pipes and vents | `bare()` and `service()` in `kit.js` |
| 5 | Thin skyline | Towers over 44 m grow (114 m at most), Mihir Tower is 128 m plus its crown and clearly the tallest | `city.js` |
| 6 | No heavy industry | Steelworks, gasholder, four pipe bridges, four conveyors, 26 pylons with lines | `structures.js`, `works.js` |
| 7 | Bare ground | 89 narrow buildings in the gaps, copses on open land, paving round every building, drives and paths to houses | `city.js`, `paveLots()` in `bake.js` |
| 8 | Lollipop trees | Uneven crowns on forked branches, each tree with its own proportions | `canopy()` in `City.jsx` |
| 9 | Haze bleached every view towards the sun | Warm haze only near the sun, less mist, stronger sun against a weaker sky | `weather.js`, `HAZE` |
| 10 | Puddles were full-width mirrors | Smaller, broken up, less mirror | `surface()` in `shading.js` |

- **Landmarks:** steelworks (Industrial), Camden Pier with a turning wheel at the head of the bay, a lighthouse, the ROCKPORT water tower, a radio mast. Four glazed bridges join blocks downtown.
- **Adding a structure:** place it in `structures.js`, draw it under the same name in `WORKS`, and give every part a car can reach a `leg()`. It runs after all buildings are placed and has its own random numbers, so nothing else moves.
- **Mirrors** leave out low things more than 320 m away (`brief()` in `stream.js`).
- **Cost** (high, 1280 x 720, same laptop, which slows by about 10% when hot): junction 21 to 24 ms, shops 23 to 24, tunnel 22 to 24, industry 21 to 27, Skyway 25 to 27, bay bridge 25 to 28 (423 draw calls, was 540). Low 12 to 15 ms. The budget for distant building triangles went up from 140,000 to 150,000.
- **Still weak:** traffic and parked cars are simple next to the player's car; the same five wall paintings and eight adverts come round again; the beach and the far hills are sparse; on a slower computer the game will drop to low by itself.
- **Check:** `node scripts/test-nfs-scene.mjs` now also proves that no structure hangs below 5.2 m over a road and that what stands at bumper height is solid.

## 14. Sense of speed

The car's physics (`physics.js`) are untouched. What changed is how speed looks, sounds and pays.

- **Camera** (`camPose` in `scene/Game.jsx`). The camera drops and closes in with speed. It falls back under power, runs up under braking, leans into bends and shakes smoothly with speed.
- **Motion blur and lens.** Reworked: see section 16.
- **Near misses** (`rush.js`). Passing within 1.2 m of a vehicle, above 79 km/h and closing at over 43 km/h, without touching anything for the next 0.35 s, gives 10% nitrous; 5% more if it was oncoming, 3% more for each one chained within 4 s, 30% at most. The limits are in `MISS`.
- **Sound** (`engine.js`, `audio.js`). The engine is a V8 built from its firing order, with separate load and coast tones, intake noise, gear whine, a cut on gear changes and pops when you lift off. Wind and road roar rise with speed. Vehicles, lamps, trees and bridges whoosh past on the side they pass.
- **Reduced motion** turns off the blur, the widening lens, the lean and the shake.

Check: `node scripts/test-nfs-rush.mjs`.

## 15. The HUD

Laid out from measurements of 2005 PC footage at 16:9: free roam in the M3 GTR, and a race at 4K. Nothing is copied from the game; the shapes, icons and lettering are drawn here.

- **Code.** `readout.js` turns the car into what the instruments show (no drawing, tested in Node). `ui/Hud.jsx` draws it. Each frame writes straight to the DOM and only where something changed; React renders only when a message or setting changes. All sizes are in `--u`, a hundredth of the screen height.
- **Dial.** 31% of the screen height, 0 to 10 over 224°, red from 8.6. Gear and speed are seven-segment figures on tan, with the unlit segments showing. The arrow beside the gear turns red in the red zone. Nitrous is the green arc, emptying towards its bottle.
- **Radar.** Same size. Grey roads edged in black, a near-white route, the tower in cyan, places in yellow, the waypoint in lime. The original's ring counts heat; ours has a segment for each place and counts those found, until there are police.
- **Messages.** District names in lime at 31% height for 3.2 s, discoveries in the same place. The radio plate slides in for 6 s. Near misses use the striped bar at the bottom, which drains over the time left to chain another. The waypoint's distance sits above the dial.
- **Left out.** The original's tan arc is the Speedbreaker meter. There is no Speedbreaker here, so the arc is only trim and its stopwatch icon is missing. The rear-view mirror is missing too: it would draw the city twice.
- **Lettering.** The original is Eurostile Bold Extended, which is commercial. `rockport-hud.woff2` is Michroma (Open Font License), narrowed and renamed.

Check: `node scripts/test-nfs-hud.mjs`.

## 16. The speed effect

Modelled on 2005 footage of the M3 GTR from 54 mph to 192 mph. Only the lens and the picture change; the camera's position and following are as they were.

- **Curves** (`speed.js`, tested in Node). Nothing below about 60 km/h. Streaks reach 0.7% of a pixel's distance from the vanishing point at 80 km/h, 3% at 120, 9% at 180 and 17% at 241. The lens goes from 57° to 70°. Nitrous adds 15% and 15° with a short extra push, and settles in about 0.8 s. Braking halves the streaks.
- **Blur** (`MotionBlur` in `scene/post.jsx`), one pass with two parts. Streaks draw everything, near or far, out from the point the car is heading for, so the middle of the road stays clear. True movement, from depth and the two camera positions, adds the sideways smear of a slide. The car is left sharp, and the five nearest vehicles are streaked less.
- **Nitrous** also draws a red beam from each tail lamp towards the camera. The beams are worked out from the lamps' place on screen and read no textures. The exhaust flames are shorter than before, as the beams are what the original shows.
- **Cost.** At 1280×720, off, light and full measured the same (23 to 25 ms a frame with the wait for the GPU). Samples a pixel grow with the length of the streak: 14 at most on full, 7 on light.
- **Settings.** Motion blur: full, light or off. Low graphics runs a short chain: this pass with 7 samples at most, tone mapping and grade. It adds about 1.2 ms to a 14 ms frame at 1266×585 on this PC. Off also removes the nitrous beams. Reduced motion turns off both.

Check: `node scripts/test-nfs-speed.mjs`.

## 17. World fidelity pass

Cars, people, plants, tarmac, shops and signs, compared with footage of the original.

- **Vehicles** (`scene/vehicles.js`). Lofted bodies with cut wheel arches, wrapped lamps, door gaps and mirrors; 14 kinds. Near ones have turning, steering wheels and a suspension that pitches, rolls and bobs (`ride()` in `Traffic.jsx`).
- **People** (`life.js`, `scene/People.jsx`). One jointed body in two levels of detail, animated on the graphics card: walking, standing, talking, on the phone, sitting. They gather at shops, tables, bus stops and parked cars, and cross at 48 signalled crossings when the lights change. Traffic waits for them (`afoot`).
- **Plants** (`scene/Trees.jsx`). Nine species share one painted leaf sheet; 4,220 trees in clusters, with walls of them along suburban roads and the Interstate. Far trees are photographs of the near ones taken at start-up. Grass tufts follow the camera; fallen leaves collect under broadleaf trees (the blue channel of `paveLots()`).
- **Tarmac** (`worn` in `scene/shading.js`). Lighter and finer. Stretches of it are bleached, crazed or newly laid, decided by position, so nothing repeats.
- **New buildings:** `brownstone` (54), `garage` (24, with bays you can see into) and `dealer` (2). The last two take over plots from `block` and `plaza` after the city is laid out, so nothing else moves.
- **Shop signs** (`SHOPS` in `scene/kit.js`, painted by `scene/ads.js`). 24 made-up businesses, each with its own lettering, small print and one of five kinds of sign: lit box, logo board, two-colour slash, channel letters, gilt board. To add one, add a row; the scene test checks it is complete.
- **Billboards** (`scene/ads.js`). Eight wide and eight tall posters. Downtown they hang on the fronts and ends of blocks in neon tubes or light bulbs, thickest in the centre (`hoard()` in `buildings.js`); five older towers have a theatre canopy. Elsewhere they are on roofs, blank walls and bus shelters. `public/nfs-ads.webp` holds the photographs, all taken in this game.
- **Dark letters on a lit board** need `glow: 1`, or the light shines through them.
- **Lettering uses fonts the visitor already has**, so it differs a little between systems. Bundling fonts would fix that.
- **Cost** (high, 1280 x 720, integrated AMD graphics): 21 to 26 ms at six places, as before this pass. Trees, grass, cars and people together are about 2 ms.
- **Not done:** buildings on corners still do not turn their entrance to the corner, and there are still no interiors apart from the garages and the showrooms.

## 18. Loading screen, menus and transitions

Rebuilt from footage of the PC version, and of a PS2 demo for the options page and the timing. Layout, sizes, colours and movement follow it; all lettering, ink, icons, sounds and scenery are our own.

- **Loading.** A hatched strip across near-black, with a three-lamp police light bar flashing blue and red over LOADING... (`LightBar` in `ui/Ink.jsx`). Also shown on the way back to the main menu.
- **Title.** The car in a darkened yard, the logo, and CLICK to continue. Any key works. The credits and the link to the regular site are here too.
- **The menus' set.** The car on screen in the menus (`rig.car`) stands in a dirt yard under rusty tanks (`YARD` in `store.js`), in its own smoke. The one in the city waits in `rig.road`, which is what gets saved.
- **Main and pause menus** (`Dock` in `ui/Menus.jsx`). One row of icons in an ink blot: the picked one sits in orange brackets with its name below, and its neighbours shrink away. Arrow keys, wheel, swipe, chevrons or a tap move it; a second tap or Enter opens. It remembers where it was left.
- **Options.** Hatched panel, names on the left, values on the right, white corners round the picked row. Left and right change it. The credits are repeated here.
- **Moving between pages** (`turn()` in `store.js`). The page fades out in 0.24 s, the camera swings to its next mark with true motion blur on the car as well, and the next page fades in on the way. Marks are `MARKS_2005` in `scene/Game.jsx`; `PAGE_MARK` says which page uses which.
- **Into the city** (`cut()`). Black, with two grey lines: "Day one... / ...entering Rockport", or the district when continuing.
- **Blackletter** (`ui/lettering.js`). Letters are pen strokes swept by a slanted nib, so there is no font to load. j, q, x and z are not drawn; the test fails if a heading needs them.
- **Reduced motion.** No fades, camera swings or flashing lights.
- **Guesses.** No footage of the pause menu turned up, so it follows the main menu. The sounds were made without the original to compare.

Check: `node scripts/test-nfs-menus.mjs`.

## 19. Loading time

From opening the page to the title: 11.1 s before, 6.5 s after (production build served from this PC, nothing cached, two runs each). Almost none of it was download; it was the page building the city. The city, the roads and the buildings are the same as before, compared number by number with the old version.

- **Detailed buildings come after the title** (`BuildingCell` in `scene/City.jsx`). Only cells within 40 m of the car are built in detail while loading. The rest follow one a frame, nearest first, and show their plain version until then. `cell.near()` in `scene/buildings.js` does the work when asked.
- **Less garbage.** `chunk()` and `pack()` in `scene/stream.js`, `Builder.tri` and `Kit.quad` no longer make strings or short-lived arrays for every corner. Cleaning those up took over a second.
- **City layout** (`city.js`). `overlaps`, `fits` and `roadsNear` use plain loops and skip whatever is plainly too far away. Keep `Math.hypot` in `roadsNear`: a last-digit difference there moves a road marking.
- **Pictures read back** (relief maps, leaves) are painted in ordinary memory: `canvas(w, h, draw, true)`.
- **Shaders** (`Aim` and `Warm` in `scene/Game.jsx`). Built once, for the right kind of surface, side by side, before the first frame. A batch or instanced mesh that is coloured later gets a colour when it is made, or its shader is built twice.
- **Downloads** start with the page: `nfs/index.html` names the car, the adverts and the fonts, and `nfsPreload` in `vite.config.js` adds the 3D code.
- **Tried and dropped.** Sending pictures to the graphics card while it builds shaders made loading slower.
- **What is left:** about 1 s laying out the city, 3 s building roads, ground and textures, and 1.5 s of shaders.

Check: `node scripts/test-nfs-scene.mjs` covers the cells at both levels of detail.

## 20. Phones

A phone is anything whose main pointer is a finger (`isTouch` in `touch.js`). Desktop is unchanged: every box on seven screens sits where it did.

- **Always on its side.** `#root` is the box every size is measured from (`cqh` and `cqw` in `nfs.css`, not `vh` and `vw`). Held upright, CSS turns that box a quarter clockwise. Anything that reads a finger's position must go through `gameX` and `gameSpan`. `--sl`, `--sr`, `--st` and `--sb` keep clear of the notch either way.
- **Full screen** (`useFullScreen` in `App.jsx`). Every tap asks for it if it is off, then locks landscape. Leaving it while driving pauses. iPhones have neither for web pages, so the title says to add the game to the Home Screen; `public/nfs/app.webmanifest` and the Apple tags in `nfs/index.html` are for that.
- **Steering.** Thumb slider, or tilting the phone. Asked on the first visit (`Steering` in `ui/Touch.jsx`), changed in Options. iPhones want permission for the sensor on every visit, which the title tap asks for. If it is refused or there is no sensor, the slider is set and the player is told.
- **Pads** (`Pads`). What is under each finger counts, so a thumb can slide from gas to nitro. Nitro holds the gas. With tilt, brake and drift move to the left thumb.
- **One place for input** (`controls.js`). Keys, pads and tilt all end up in `rig.input`. `physics.js` is untouched.
- **Speed.** Phones start on Low graphics. Below 27 frames a second for 2.5 s, `Ease` in `scene/Game.jsx` makes the picture coarser, a step at a time, and resizes the effects with it. Anything on Low has this too.
- **Not tried on a real phone.** Checked in Chrome pretending to be one, at 844x390, 740x360, 667x331, 852x393 with a notch, and upright. Full screen was checked against a stand-in, because that Chrome refuses the real one. Speed, heat, the sensor and Safari are still to be seen.

Check: `node scripts/test-nfs-touch.mjs`.

## 21. Drifting

**Audit.** There was no drift to speak of. After a flick of the handbrake at 119 km/h the slide peaked at 10° and was over as the handbrake came up, with gas and steering held. Light, medium and full steering all gave the same 3°. Holding the handbrake gave less angle the faster the car went (17° at 180 km/h), and 90° at 79. The cause: gas only kept a slide alive above 12.6° of slip, and the grip it came with settled the car at about 9°.

**Now** (`stepCar` in `physics.js`, numbers in `CFG.drift`):

- **Start.** Handbrake and steering. Nothing else starts a drift, so ordinary driving and knocks never do.
- **Hold.** Gas. The steering asks for an angle, not for a turn: 13°, 26° and 43° for light, medium and full at 120 km/h, and 60° to 65° with the handbrake held. It is the same at any frame rate.
- **End.** Steering let go straightens in about 1.6 s with the gas on, and everything let go in 0.9 s. Steering across straightens in 0.6 s and swings into a drift the other way. Hitting something solid ends it; bins and lamp posts that give way do not.
- **Price.** Sliding tyres pull at 17.5 m/s² at most. What they scrub costs next to nothing in a light slide and 40% in a 45° one (`cost`). It must never cost less than nothing, or sliding beats driving straight: the first version did. A full-angle drift from 119 km/h settles at about 109.
- **Front wheels** (`wheelTurn`) point down the road in a drift, for the eye only.

**Measured.** A scripted driver tried 56 real street corners, in both directions: clean through 46 at 95 km/h (4 before) and 47 at 70 km/h (46 before). Tight corners come out faster than they did; on wide ones gripping is quicker, as it should be. Cornering, braking and nitrous without the handbrake came out the same to the millimetre in twelve runs; only the moment after a sideways knock is a touch softer.

Check: `node scripts/test-nfs-drift.mjs`.

## 22. Performance panel

F while driving, or Performance Panel in Options. Off at first, and nothing is measured while it is off (in development it always is, and `__nfs.rig.cost` has the same numbers and more).

- **FPS** and **Slowest** look back over the last 120 frames, which the graph shows one bar each: lime, amber from about 46 a second down, red below 30. The lines are 60 and 30.
- **Processor** is the game's own work for a frame. It includes waiting when the graphics card is full.
- **Graphics** is the card's time, from `EXT_disjoint_timer_query_webgl2`. Browsers without it show n/a.
- **Draws** and **Triangles** count the whole frame, with mirrors, shadows and effects. Phones under 380 px high leave them out to stay clear of the pads.
- **The verdict** (`verdict` in `perf.js`) is Smooth from about 54 a second. Otherwise it names what is busy, or a frame cap: a 30 Hz screen, or a phone saving power.

Measured by `Meter` in `scene/Game.jsx`, shown by `ui/Perf.jsx`. Check: `node scripts/test-nfs-perf.mjs`.

## 23. Standing on the ground

- **The car's lean** was mirrored: on a cross-slope it tipped towards the hill, so one side dug in and the other hung in the air. `c.roll` in `physics.js` is for the eye only, so handling has not changed.
- **Parked vehicles and wide props** lean with the ground under their corners (`seat` in `dressing.js`). Tall things stay upright. A car with one end up on the pavement is rolled back off it if there is room, and left out if there is none.
- **The bank beside a pavement** is 1.6 m wide (it was a 0.9 m ramp of gravel) and drawn with the lawn's own material. `BANK` and `SHOULDER` in `city.js` give its shape to both the drawing and the physics, so wheels touch what you see.
- **Traffic** follows the slope of the road.
- **Solid now:** the walls beside tunnel mouths, the whole gasholder, loading platforms, shed offices, porches, stoops, lift shafts, shop columns, petrol pumps, pole signs, planters, the steps of the two halls, traffic lights, the hut by the radio mast, the foot of the water tower, the buffer stop, the cushions at the ends of the motorway barrier, and ramp walls from where they start. They are listed in `PARTS` in `dressing.js`: change a building's shape in `scene/buildings.js` and its entry has to follow. They are added after everything is placed, so the layout of the city is the same.

Still only for show: the thin posts of road signs, and slivers of wall a few centimetres wide where ramps join.

Check: `node scripts/test-nfs-ground.mjs`.

## 24. Street models

Ten vehicles, and the signs, lamps, traffic lights, power poles, billboards, bins, hydrants, newspaper boxes, dumpsters, bus shelters and fence posts are 20 models from Sketchfab, all CC BY. Credits are in the menus and in `public/nfs/street-LICENSE.txt`: keep both if you change them.

- **Two files**, `public/nfs/street.bin` (every model, compressed) and `street.webp` (one picture sheet for all). `street` in `scene/shading.js` loads them before the city is built. If either is missing, everything is drawn in code as before.
- **`MODELS`** in `scene/models.js` holds them by name: `sedan`, `sedan far`, `sedan wheel`. `model(k, name)` adds one to whatever the kit is drawing, and returns false if there is none, so the code after it is the fallback.
- **One material.** All of it is drawn with `carPaint()`. A corner marked in its uv takes its colour from the sheet; the rest takes the colour of the car. So the models cost no extra draw calls.
- **Sizes** in `FLEET` (marked `real`) were measured from the models: length, width without mirrors, wheels and lamps. `FLEET` still has the code-drawn hatch, coupe and suv, which stand inside buildings.
- **Far away**, vehicles have a model of about 640 to 1,500 triangles, and nearly everything else goes back to a few boxes.
- **Put right on the way:** the arms of the traffic lights pointed away from the road, which left the lights in mid-air; and the wall you hit under a roadside billboard was 9 m wide, and is now its column.

Changed the files? Raise `?v=` in `scene/shading.js` and `nfs/index.html`, or visitors keep the old ones.

Check: `node scripts/test-nfs-models.mjs`.

## 25. Choosing a car

Main menu, **Select Car**. Nine cars from Sketchfab: the M3 GTR, which was there already, and eight more. Credits are in the menus and in `public/nfs/car-LICENSE.txt`: keep both if you change them. Six of the eight, and the M3, are CC BY-NC-SA: no commercial use.

- **The screen** (`ui/Cars.jsx`) follows videos of the 2005 game: a still camera on the yard, the class at the left with its up and down arrows, the name between gold chevrons, a count, three segmented bars, and an empty yard for a moment between two cars. Left and right go through the cars, up and down through the classes, Enter takes one, Esc leaves without. 3 is the showcase: arrows or a drag move the camera, 9 and 0 or the wheel zoom. On a phone: swipe, or tap the arrows. Unlike the game, makers are named in plain lettering, not with their badges.
- **`garage.js`** is the list. `top`, `accel` and `grip` multiply the M3's figures in `physics.js`, and are what the bars show. The M3 is 1, 1, 1, and drives exactly as before. `wide` widens the car for collisions; `cyl`, `rough` and `red` are for the engine sound; `plate`, `tips` and `tail` are where the number plate, flames and light trails go. Delete a line and the car is gone, along with its file.
- **The files** in `public/nfs/cars/` have the same parts and material names as `car.glb`, 41,000 to 148,000 triangles and 1.2 to 2.1 MB each, and carry their wheel positions and nose in the scene's `extras`. The wheels are stored upright, and how far each leans (camber) is the fifth number of its `hubs`: the lean stands still while the wheel turns inside it. Only the chosen car is fetched at the start. In the menu its neighbours are fetched ahead, and four are kept in memory. A car that leaves the yard is taken off the graphics card.
- **Surfaces.** Parts coloured by corner (`plain`, `rim`) have no uv: in its place each corner has its own roughness and metal (`own` in `surface()`).
- **Reflections.** `Street` in `scene/post.jsx` takes a small picture of the street in one of six directions each frame, without the sky and the small things. Paint, glass and rims (`street` in `surface()`) lay it over the weather's sky. It costs about 2 ms of processor time and under 1 ms of graphics, on High and Low.
- **Thin edges.** Where a panel bends within a pixel it would glitter, so there only its plain colour is drawn. Real multisampling on High cost 7 to 9 ms a frame on a laptop.
- **The choice** is saved with the settings, so "Reset" in Options brings back the M3.

Changed a file? Raise `?v=` in `garage.js`, or visitors keep the old one.

Check: `node scripts/test-nfs-cars.mjs`.

## 26. Tarmac close to

`stones()` in `scene/shading.js` makes one small picture of crushed stone, with the slope of every stone. Roads (`worn`) lay it down at two sizes and two angles so that the repeat does not show, and the sun catches it. Far off it averages out by itself.

Tyre smoke thins out towards the ground by its real height, so it has no straight edge, and the yard's smoke goes when you leave the menus.

## 27. Recorded sound

`public/nfs/sound/*.mp3`: four engines and one sheet of effects, 850 kB in all; a player fetches the effects and the engine of the car in front of them (340 to 380 kB), after the first tap, so nothing waits for it. All CC0: `LICENSE.txt` there says whose. Where things are in them: `src/nfs/sounds.js`.

Each engine was cut from a real pull through the revs. Its firing was followed through the recording, the sound laid out evenly by engine turn instead of by time, and one steady loop cut at each of 9 to 12 speeds. Every loop holds whole engine cycles. In `engine.js` they all run at once, driven by one source, so they stay in step; only the two nearest the engine's speed are heard. `sound` in `garage.js` says which a car has:

| Recording | Cars | Recorded from |
|---|---|---|
| `six` | Skyline, GT-R, M2 | Toyota Supra on a dyno |
| `muscle` | Corvette, Challenger | Corvette idle, Maserati V8 low down, 1700 hp V8 on a dyno |
| `euro` | M3 GTR | Maserati V8 low down, the same 1700 hp V8 above |
| `exotic` | Murciélago, F40, SF90 | Maserati V8 low down, a V10 supercar above |

The synthesised engine is still there: alone until the recording has loaded, under about 70 firings a second for the sixes, whose recording starts higher, and faintly underneath otherwise. Lifting off is the same loops, quieter and duller: there is no recording of it.

## 28. Radio

`src/nfs/tunes.js` plays from [Audius](https://docs.audius.org/api), which needs no key. Four stations are public playlists there (`lists` in `NET`): change an id to change a station. My Station is what a visitor has picked by searching; it is kept in their browser. Station 3 is still Off, so older saves keep their choice.

Songs are streamed, never stored. Audius is only contacted when someone searches or turns to one of its stations. The artist is always named, with a link. If a song fails the next is tried, and after four the display says No signal. The first song takes 4 to 6 seconds, with static meanwhile.

Limits: mostly independent artists, and many well-known songs only as remixes or covers. Playlists belong to other people and can change or go; some songs have strong language.

## 29. Nine different cars

`garage.js` says how each car drives, as differences from `STOCK`, which is the M3. Every new term in `physics.js` is exactly 1 or 0 for it, so the M3 drives as it always has: `test-nfs-cars.mjs` keeps a record of where it ends up, made with the older physics.

| Car | Driven | Gears | What you notice |
|---|---|---|---|
| M3 GTR | rear | 6 | The measure for the rest |
| Corvette | rear | 6, long | Pulls from low down |
| Skyline | all | 6 | Waits for its turbos, good on dirt |
| GT-R | all | 6, quick | Quickest start, smallest drift angle |
| M2 | rear | 8, short | Easy to slide |
| Challenger | rear | 8 | Latest to stop, loosest tail, leans most |
| Murciélago | all | 6 | Pulls hardest near the red line; tail steps out on letting go of the gas |
| F40 | rear | 5, slow | Slowest start, then the turbos arrive; stops soonest |
| SF90 | all | 8, no gap | No waiting |

- `pull` is not a taste: it is set so that 0 to 100 km/h takes what the Acceleration bar says. Change gears, turbo, band, shift or launch and it has to be found again; the test says so.
- Weight sets braking, coasting, how fast the steering answers and who wins a collision with traffic.
- `loose` and `lift` push the tail out in a bend, but stop short of the 0.4 at which a drift holds itself. Only the handbrake starts a drift.
- Weights are rounded from published figures, which differ between sources by up to 10%.
- The turbo whistle and the supercharger whine are made in code.

**Springs.** `ride.js` moves each wheel with the ground under it, and the body above them. It is only for the eye: grip does not change over bumps.

**Gamepad.** `gamepad.js`. Sticks and triggers go to the car; every other button sends the key that does the same, so menus need no code of their own. Only pads the browser reports in the "standard" layout. Prompts on screen follow whatever was used last.

**Change Car** in the pause menu borrows the yard of the main menu (`parked` in the store). The car in the city waits where it was and keeps its speed.
