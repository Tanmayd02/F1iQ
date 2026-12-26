# Third-party assets

- `env/*.hdr`: HDR sky images from [Poly Haven](https://polyhaven.com) (CC0, public domain),
  as shipped in the three.js examples (`examples/textures/equirectangular`):
  quarry_01, venice_sunset, moonless_golf, pedestrian_overpass, spruit_sunrise, blouberg_sunrise_2.
- `waternormals.jpg`: water normal map from the three.js examples (MIT licence, © three.js authors).
- `vendor/three.min.js`: three.js r187 (MIT), including the Sky, Water and HDRLoader add-ons.
- `vendor/three.min.js` also includes the EffectComposer, GTAO, SMAA, bloom and output passes (MIT).
- `cars/sf26.glb`: "2026 Ferrari SF-26" by [Dave Love SketchFab](https://sketchfab.com/Tyler_Dave),
  [source](https://sketchfab.com/3d-models/2026-ferrari-sf-26-e5ca6cecdc42449283f4bed27360f2a7),
  licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- `cars/vf26.glb`: "2026 Haas VF-26" by [Dave Love SketchFab](https://sketchfab.com/Tyler_Dave),
  [source](https://sketchfab.com/3d-models/2026-haas-vf-26-1f41e03886724bc6acd16c92402989bc),
  licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- `cars/audi26.glb`: "F1 2026 Audi" by [kevin (ケビン)](https://sketchfab.com/sohyalebret),
  [source](https://sketchfab.com/3d-models/f1-2026-audi-fom-6a36c9e1790941fdaa9cb97173a06f90),
  licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- `cars/mac26.glb`: "2026 Cadillac MAC-26" by [Dave Love SketchFab](https://sketchfab.com/Tyler_Dave),
  [source](https://sketchfab.com/3d-models/2026-cadillac-mac-26-95bcd37aa7c649779efc33b90b6c023e), CC BY 4.0.
- `cars/rb22.glb`: "2026 Red Bull RB-22" by [Abu Saif](https://sketchfab.com/abuhossain844),
  [source](https://sketchfab.com/3d-models/2026-red-bull-rb-22-41d08dd88c41498082909e64f6267324), CC BY 4.0.
- `cars/amr26.glb`: "2026 Aston Martin AMR-26" by [Abu Saif](https://sketchfab.com/abuhossain844),
  [source](https://sketchfab.com/3d-models/2026-aston-martin-amr-26-08d942c6b3fd4c51bda243feda3678e2), CC BY 4.0.
- `cars/2010/car01-12.glb`: "Free F1 2010 Pack" by [Dave Love SketchFab](https://sketchfab.com/Tyler_Dave),
  [source](https://sketchfab.com/3d-models/free-f1-2010-pack-6f8e799915ce4a4b8617c7ee67411603), CC BY 4.0.
  Split into one file per car (01 Virgin, 02 Toro Rosso, 03 Sauber, 04 Renault, 05 Red Bull, 06 Mercedes,
  07 McLaren, 08 HRT, 09 Force India, 10 Lotus, 11 Ferrari, 12 Williams).
- Changes to the car models: meshes simplified to about a third of their triangles, textures
  shrunk to 1024 px WebP, and in the game every team without its own model drives the Audi body
  repainted in that team's colours. The Red Bull and Aston Martin files have no paint, so the game paints
  them in the team colours, and teams with no model of their own drive the Red Bull body in their colours.
- `blueprints/*`: line drawings and part outlines made from the six 2026 car models above by
  `tools/car_drawings.mjs`. They are adaptations of those models and carry the same credits and licence:
  sf26, vf26 and mac26 by Dave Love, audi26 by kevin, rb22 and amr26 by Abu Saif, CC BY 4.0.
- In the Garage, 2026 teams with no model of their own are shown on the Audi body in their own colours, and the page says so.
