# Third-party software

nexdesign itself is under the AGPL-3.0 (`LICENSE`). This lists what it brings along from others and that is not
fetched by the package managers alone: files that lie in this repository or go into the image as they are.

| What | Where | Authors | License | Text |
|---|---|---|---|---|
| Lucide icons in the interface (`lucide-react`) | in the built frontend | Lucide Contributors, Cole Bemis (Feather) | ISC | `frontend/public/licenses/lucide.txt` |
| Lucide icons as elements of designs (`lucide-static` 0.546.0: the icons' SVG nodes and tags, a chunk of their own loaded when "Elemente" opens; an icon put on a page is copied into the design) | in the built frontend and in designs | Lucide Contributors, Cole Bemis (Feather) | ISC | `frontend/public/licenses/lucide.txt` |
| Inter for the interface (`@fontsource-variable/inter`) | in the built frontend | The Inter Project Authors | OFL-1.1 | `frontend/public/licenses/fonts.txt` |
| SQLite 3.54.1, the database, built from sqlite.org's source by `docker/sqlite.sh` (instead of Debian's older library) | `/usr/local/lib/libsqlite3.so.0` in the image | The SQLite developers (sqlite.org) | Public Domain | none needed, see https://sqlite.org/copyright.html |

## Graphics in "Elemente"

These sets lie in the repository as paths (`frontend/src/designs/graphics/data/`), made from their SVGs by
`frontend/scripts/graphic-sets.py`. Each set is a chunk of its own beside the app, loaded when "Elemente" shows it;
a graphic put on a page is copied into the design. The other graphics there (gradients, blobs, waves, patterns,
confetti, tape, seals, labels, frames, brush strokes, arrows) are nexdesign's own, drawn in code.

| What | Where | Authors | License | Text |
|---|---|---|---|---|
| Phosphor Icons, `@phosphor-icons/core` 2.1.1, weights fill and duotone (1,434 icons each) | in the built frontend and in designs | Phosphor Icons | MIT | `frontend/public/licenses/phosphor.txt` |
| Microsoft Fluent Emoji, flat style, github.com/microsoft/fluentui-emoji at `1ffb34c` (1,577 emoji; those with masks or clipping left out) | in the built frontend and in designs | Microsoft Corporation | MIT | `frontend/public/licenses/fluent-emoji.txt` |
| Unicode CLDR 49 annotations (`cldr-annotations-full`, `cldr-annotations-derived-full` 49.0.0): the emoji's German names | in the built frontend | Unicode, Inc. | Unicode-3.0 | `frontend/public/licenses/unicode-cldr.txt` |
| Open Peeps, the assembled peeps of openpeeps.com (93) | in the built frontend and in designs | Pablo Stanley | CC0-1.0 | `frontend/public/licenses/open-peeps.txt` |
| Humaaans, "Flat Assets" of github.com/Calinou/humaaans at `818f184` (38) | in the built frontend and in designs | Pablo Stanley | CC BY 4.0 (the copy used; humaaans.com itself offers them freely) | `frontend/public/licenses/humaaans.txt` |

## Moving downloads (MP4, WebM, GIF)

Videos and GIFs are made in the browser: the browser's own `VideoEncoder` (WebCodecs) encodes the frames, these
libraries put them into a file. Each is a chunk of its own, loaded when such a download starts.

| What | Where | Authors | License | Text |
|---|---|---|---|---|
| `mp4-muxer` 5.2.2, the MP4 file around the H.264 frames | in the built frontend | Vanilagy | MIT | `frontend/public/licenses/motion.txt` |
| `webm-muxer` 5.1.4, the WebM file where the browser writes no H.264 | in the built frontend | Vanilagy | MIT | `frontend/public/licenses/motion.txt` |
| `gifenc` 1.0.3, palette and GIF encoder | in the built frontend | Matt DesLauriers | MIT | `frontend/public/licenses/motion.txt` |

## Removing backgrounds in the browser

| What | Where | Authors | License |
|---|---|---|---|
| `@imgly/background-removal` 1.7.0, the tool | in the built frontend (a worker of its own) | IMG.LY GmbH | AGPL-3.0 |
| onnxruntime-web 1.21.0, runs the model (`ort-wasm-simd-threaded.wasm`/`.mjs`) | `/bgtool/1.7.0/` and the built frontend | Microsoft Corporation | MIT |
| The model `isnet_quint8` (IS-Net, as IMG.LY packs it) | `/bgtool/1.7.0/` | Xuebin Qin et al. (DIS, IS-Net); IMG.LY | Apache-2.0 (IS-Net); as distributed by IMG.LY with the tool |

The files under `/bgtool/` are fetched from IMG.LY's server by `frontend/scripts/fetch-bgtool.mjs` while the image is
built, checked against their SHA-256, and served by nexdesign itself: a browser never asks another server for them.

## Python packages with a binary inside

| Package | What it does here | License |
|---|---|---|
| Pillow | reads and makes pictures (profile pictures) | MIT-CMU |
| pillow-heif | reads HEIC profile pictures from iPhones; BSD-3-Clause for its own code, the binary wheels are **GPLv2** as a whole, see below | BSD-3-Clause / GPL-2.0 |
| Brotli | unpacks WOFF2 fonts uploaded into brand sets (with fontTools, MIT) | MIT |
| Playwright | starts the server's own browser that draws designs for the API, MCP and other nex apps; brings its Node.js driver | Apache-2.0 |
| Chromium headless shell | that browser, installed into the image by Playwright (with Debian's libraries it needs) | BSD-3-Clause and others, see `/opt/playwright` |

### HEIC pictures: pillow-heif and the libraries it brings

Its binary wheels, and so the container image, contain:

| Library | License |
|---|---|
| libheif | LGPL-3.0 |
| libde265 | LGPL-3.0 |
| x265 | GPL-2.0-or-later |

The wheel ships these notices in `pillow_heif-*.dist-info/licenses/`. GPL-2.0-or-later and LGPL-3.0 may be combined
with an AGPL-3.0 work, and the source of every part is public.

## Python packages added by features

| Package | What it does here | License |
|---|---|---|
| tzdata 2026.6 | the time zones by name, so that every account's own zone counts | Apache-2.0 |

## Programs in the image

| Program | What it does here | License |
|---|---|---|
| gosu (Debian `gosu`) | drops root at the start, so nexdesign runs as `PUID`/`PGID` | Apache-2.0 |
| curl (Debian `curl`) | the container's health check | curl (MIT-style) |

## Photos in the built-in templates

The built-in templates use photos from [Unsplash](https://unsplash.com) under the
[Unsplash License](https://unsplash.com/license): free to use, also commercially, without asking. The license does
not require a credit; nexdesign names each photographer anyway, in the credit line on the page and in the photo's
origin. Each template carries its photos inside its file (`backend/app/builtin_templates`).

| Template | File | Photographer | Photo |
|---|---|---|---|
| 61, 91, 417 | `balloons-blue.jpg` | audrey martin | https://unsplash.com/photos/low-angle-photo-of-blue-balloons-FJpHcqMud_Y |
| 61, 415 | `balloons-gold.jpg` | Shamblen Studios | https://unsplash.com/photos/a-group-of-balloons-with-streamers-and-confetti-SYfH2bqf1yk |
| 61, 90, 287 | `balloons-pink.jpg` | Shamblen Studios | https://unsplash.com/photos/person-holding-pink-and-white-balloon-pJ_DCj9KswI |
| 62, 145, 146, 413 | `rings.jpg` | Daniel Gutko | https://unsplash.com/photos/a-close-up-of-two-people-holding-hands-kV8c_1YvTzs |
| 63 | `cafe.jpg` | Nathan Dumlao | https://unsplash.com/photos/high-angle-photo-of-two-green-mugs-filled-with-coffee-c2Y16tC3yO8 |
| 64, 119, 259, 266, 429 | `pasta.jpg` | Ionut Vlad | https://unsplash.com/photos/a-colorful-pasta-dish-with-vegetables-and-olives-3yhkCoP0plE |
| 65, 175, 331, 456 | `football.jpg` | Mike Cho | https://unsplash.com/photos/an-overhead-view-of-a-soccer-field-with-a-soccer-goal-7tM-Mw6doxE |
| 66, 127, 193, 194, 364 | `alps-lake.jpg` | Thierry Lemaitre | https://unsplash.com/photos/a-clear-blue-lake-surrounded-by-grassy-hills-and-mountains-mR0cXPSMMC4 |
| 66, 198, 316, 369 | `lake-view.jpg` | SOHAM BANERJEE | https://unsplash.com/photos/lake-nestled-between-mountains-and-a-village-j_Evb9O00Vc |
| 67, 568 | `flowers.jpg` | Sixteen Miles Out | https://unsplash.com/photos/pink-and-white-flowers-in-tilt-shift-lens-v5wPpg7ydPE |
| 68, 226, 300, 380 | `tree-lights.jpg` | Jakub Čihák | https://unsplash.com/photos/a-christmas-tree-with-lights-in-the-background-982lWKI5auQ |
| 69, 127, 180, 284, 364, 369 | `forest-path.jpg` | Johannes Plenio | https://unsplash.com/photos/forest-during-golden-hour-time-sPt5RIjKfpk |
| 70, 119 | `brunch.jpg` | Colin Michel | https://unsplash.com/photos/sliced-bread-on-white-ceramic-plate-7N8amvEYF-0 |
| 71, 90, 420 | `cupcake.jpg` | Angèle Kamp | https://unsplash.com/photos/taper-candle-on-cupcake-poH6OvcEeXE |
| 72, 443, 489 | `mv-chairs.jpg` | Dele Oke | https://unsplash.com/photos/blue-padded-brown-wooden-chairs-xsLspDntmw0 |
| 73, 80, 172, 328 | `run-street.jpg` | Martin Gleizes | https://unsplash.com/photos/person-running-in-bright-athletic-shoes-DoNxm6IS7So |
| 74, 80, 332 | `tennis-court.jpg` | Sam Hojati | https://unsplash.com/photos/green-tennis-ball-w6-_hcmVhYA |
| 75, 489, 599 | `garden-lights.jpg` | Ella de Kross | https://unsplash.com/photos/green-wooden-bench-near-green-trees-during-night-time-vRKwnApuqkg |
| 76, 171, 667 | `yoga-mats.jpg` | Margaret Young | https://unsplash.com/photos/rolled-yoga-mats-in-a-woven-basket-with-plants-ZySBZ2_XS2A |
| 77, 80, 314, 390, 392, 452 | `team-hands.jpg` | Hannah Busing | https://unsplash.com/photos/group-stacking-hands-in-colorful-sweaters-Zyx1bK9mqmA |
| 78 | `flea-china.jpg` | Mats Hagwall | https://unsplash.com/photos/assorted-ceramic-mugs-on-stainless-steel-rack-7f0nfLisUtk |
| 78, 354 | `flea-clocks.jpg` | Eduardo Rodriguez | https://unsplash.com/photos/black-and-brown-vintage-camera-on-brown-wooden-table-sNQ5Sn73Pqo |
| 78, 354 | `flea-frames.jpg` | Nikola Đuza | https://unsplash.com/photos/gold-and-silver-trophy-on-brown-wooden-shelf-fi6kmznklGQ |
| 78, 454, 576 | `kraft-paper.jpg` | Heather Green | https://unsplash.com/photos/a-piece-of-paper-that-has-been-wrinkled-uy59x-4dSsA |
| 79, 80, 173, 333 | `pool-lanes.jpg` | Thomas Park | https://unsplash.com/photos/swimming-pool-close-up-photography-QGdRrty4054 |
| 80, 176, 393, 456 | `trophy.jpg` | Giorgio Trovato | https://unsplash.com/photos/yellow-and-white-trophy-_XTY6lD8jgM |
| 81, 174, 334 | `bike-road.jpg` | Éole Wind | https://unsplash.com/photos/a-person-riding-a-bike-down-a-dirt-road-d-ncDQ45CYk |
| 82, 304 | `confetti.jpg` | Mel Poole | https://unsplash.com/photos/multicolored-fabric-pad-lot-TocLTCixeAw |
| 83, 418 | `gift-boxes.jpg` | Ubaid E. Alyafizi | https://unsplash.com/photos/a-group-of-three-colorful-gift-boxes-with-ribbons-gQhrrWOG60c |
| 84, 303, 711 | `champagne.jpg` | Billy Huynh | https://unsplash.com/photos/gold-chalice-set-saS98jKhVjA |
| 85, 235, 426 | `gift-kraft.jpg` | Jess Bailey | https://unsplash.com/photos/brown-gift-box-with-pink-ribbon-f94JPVrDbnY |
| 86, 144, 302 | `sparkler.jpg` | Anil Jose Xavier | https://unsplash.com/photos/a-firework-exploding-in-the-night-sky-K9hkBFOT27M |
| 87, 607, 698 | `cozy-lights.jpg` | Stacy | https://unsplash.com/photos/cozy-christmas-scene-with-cat-hot-chocolate-and-gifts-RnmGMk7HklU |
| 88, 179, 689 | `garden-flowers.jpg` | Bruno Ngarukiye | https://unsplash.com/photos/a-beautifully-set-table-with-floral-arrangements-for-an-event-3nj-jsGwjVg |
| 88, 284, 443 | `garden-table.jpg` | Bruno Ngarukiye | https://unsplash.com/photos/outdoor-table-setting-with-floral-centerpiece-and-lemons-ogSlX2-5XIY |
| 89, 345 | `popcorn.jpg` | hello aesthe | https://unsplash.com/photos/a-bunch-of-popcorn-sitting-on-top-of-a-red-table-DWsHmxcVWIU |
| 90, 419 | `birthday-cake.jpg` | Deva Williamson | https://unsplash.com/photos/macaroon-on-cake-tW0Ix_Ajg6Y |
| 90, 728 | `gift-pink.jpg` | eskay lim | https://unsplash.com/photos/red-gift-box-with-pink-ribbon-EtVAsOcadU4 |
| 92 | `baby-shoes.jpg` | Madhuri Mohite | https://unsplash.com/photos/red-and-white-polka-dot-flip-flops-on-white-textile-kWJm2a6DbAw |
| 93, 408 | `wedding-table.jpg` | Chasse Sauvage | https://unsplash.com/photos/white-pillar-candle-on-brown-wooden-table-wuZnwi-rEaQ |
| 94, 293 | `bouquet-peach.jpg` | Marina Abrosimova | https://unsplash.com/photos/pink-and-white-flower-bouquet-QmwV53wTxHc |
| 94, 712 | `bouquet-white.jpg` | The Now Time | https://unsplash.com/photos/a-bouquet-of-white-flowers-sitting-on-top-of-a-table-mcHcSEI77NU |
| 94, 710 | `wedding-flowers.jpg` | Stefan Maass | https://unsplash.com/photos/pink-and-white-roses-in-clear-glass-vase-on-table-w4RKzC4W0V0 |
| 95, 614 | `house-keys.jpg` | Tierra Mallorca | https://unsplash.com/photos/white-and-red-wooden-house-miniature-on-brown-table-rgJ1J8SDEAY |
| 96, 297, 917 | `easter-nest.jpg` | Annie Spratt | https://unsplash.com/photos/easter-eggs-on-brown-nest-43o1KVbOWXA |
| 97, 213, 286 | `pencils.jpg` | Tamanna Rumee | https://unsplash.com/photos/multi-colored-pencils-on-pink-background-tYnnY7gKyZs |
| 98, 182, 378 | `white-blossoms.jpg` | Sophie Z. | https://unsplash.com/photos/a-close-up-of-a-white-flower-on-a-tree-TkpaP0sywN4 |
| 99, 225, 691 | `fireworks.jpg` | Lewis Zhao | https://unsplash.com/photos/low-angle-photography-of-fireworks-jNZerYJNESg |
| 100, 127, 364 | `beach-dunes.jpg` | Thomas Konings | https://unsplash.com/photos/a-beach-with-sand-and-plants-KqkCj_TdTXA |
| 100, 195, 364, 372 | `beach-hut.jpg` | Paolo Bendandi | https://unsplash.com/photos/yellow-wooden-lifeguard-stall-gJMR3bsAsqw |
| 100, 197, 284 | `beach-sunset.jpg` | Sean Oulashin | https://unsplash.com/photos/seashore-during-golden-hour-KMn4VEeEPR8 |
| 100, 196 | `beach-umbrella.jpg` | Ferran Feixas | https://unsplash.com/photos/a-couple-of-people-sitting-on-top-of-a-beach-under-an-umbrella-itVVB95og1A |
| 100, 371, 639 | `beach-waves.jpg` | Mink Mingle | https://unsplash.com/photos/seashore-under-clear-blue-sky-during-daytime-g0Qdolm3K14 |
| 101 | `baby-clothes.jpg` | jackson kondili | https://unsplash.com/photos/baby-clothes-hanging-on-a-rack-with-shoes-below-shoes-x5VhI538fII |
| 102, 399 | `sunglasses.jpg` | Orion | https://unsplash.com/photos/brown-framed-sunglasses-m_T5fWmYSWw |
| 103, 220, 395 | `clothing-rack.jpg` | Thom Bradley | https://unsplash.com/photos/clothing-racks-with-neutral-toned-garments-mwa_nzFpnJw |
| 104, 294, 397 | `shopping-bags.jpg` | Tamanna Rumee | https://unsplash.com/photos/red-and-gold-beaded-necklace-eD1RNYzzUxc |
| 105, 177, 265, 266 | `vegetables.jpg` | Skön Communication | https://unsplash.com/photos/a-wooden-crate-filled-with-lots-of-different-types-of-vegetables-okh4GVtiJDU |
| 106, 178, 292 | `tulips.jpg` | Slava | https://unsplash.com/photos/red-and-green-flower-petals-on-brown-paper-bag-6-12MRO2ru0 |
| 107, 214, 285, 346, 387, 438, 442 | `books.jpg` | Rey Seven | https://unsplash.com/photos/brown-books-closeup-photography-_nm_mZ4Cs2I |
| 108, 181, 383 | `plants.jpg` | Annie Spratt | https://unsplash.com/photos/green-plant-in-white-pot-JruJFy08KB8 |
| 109, 347, 442 | `ceramics.jpg` | Vladimir Gladkov | https://unsplash.com/photos/white-and-brown-ceramic-bowls-NPPIq1XFdck |
| 110, 221, 396 | `spa.jpg` | Anna Keibalo | https://unsplash.com/photos/a-couple-of-rolled-up-towels-sitting-on-top-of-a-bed--kYCpF55lIg |
| 111, 215, 404, 425 | `workshop.jpg` | Alexander Andrews | https://unsplash.com/photos/black-hammer-on-brown-wood-c91LS-JK7cw |
| 112, 260 | `pizza.jpg` | Narek Petrosyan | https://unsplash.com/photos/a-plate-of-food--0nj85eRLPk |
| 113 | `cocktail.jpg` | Olena Bohovyk | https://unsplash.com/photos/a-drink-sitting-on-top-of-a-wooden-table-6nG7m9AYbio |
| 114, 263 | `wine.jpg` | Saman Taheri | https://unsplash.com/photos/red-wine-in-clear-wine-glass-MXMs8q2OjeA |
| 115 | `burger.jpg` | David Foodphototasty | https://unsplash.com/photos/burger-with-lettuce-and-tomato-Fn6dPYtPUMc |
| 116, 264, 445 | `ice-cream.jpg` | ian dooley | https://unsplash.com/photos/strawberry-ice-cream-on-cone-TLD6iCOlyb0 |
| 117, 447, 597 | `bread.jpg` | DDP | https://unsplash.com/photos/baked-bread-HJ3tXZpY1Qw |
| 118, 262 | `ramen.jpg` | ikhsan baihaqi | https://unsplash.com/photos/ramen-bowl-with-egg-and-chili-RwAXb8Hv_sU |
| 119, 596 | `buffet.jpg` | Jason Leung | https://unsplash.com/photos/platter-of-mini-burgers-and-bruschetta-appetizers-jUEbV0C1XYc |
| 120, 398 | `coffee.jpg` | Nathan Dumlao | https://unsplash.com/photos/top-view-photography-of-heart-latte-coffee-XOhI_kW_TaM |
| 121, 261 | `pancakes.jpg` | Amber Fisher | https://unsplash.com/photos/a-stack-of-pancakes-covered-in-blueberries-and-syrup-krqTbKwuFgw |
| 122, 355, 438 | `orchestra.jpg` | Myznik Egor | https://unsplash.com/photos/musicians-in-an-orchestra-preparing-to-play-their-instruments-ZWhL9qTf9i0 |
| 123, 440, 647 | `spiral-stairs.jpg` | Ibrahim Abazid | https://unsplash.com/photos/people-walking-on-white-spiral-staircase-HYsXj18eEkk |
| 124, 224, 416 | `sparkler-hand.jpg` | Warren | https://unsplash.com/photos/photo-of-person-holding-lighted-sparkler-kMRMcUcO81M |
| 125, 699 | `gift-yellow.jpg` | khampha phimmachak | https://unsplash.com/photos/a-wrapped-gift-box-with-a-ribbon-on-a-yellow-background-QRVx6D5fbpE |
| 126, 152, 433 | `green-door.jpg` | Alexander Kaufmann | https://unsplash.com/photos/elegant-dark-green-door-with-heart-wreath-and-vibrant-flowers-xXWq1UaTbzk |
| 128, 317, 440 | `modern-house.jpg` | Arthur BAUDRY | https://unsplash.com/photos/modern-house-exterior-glows-with-lights-4vioYQ9Nn9Y |
| 129, 216, 566 | `salon-arches.jpg` | Barney Goodman | https://unsplash.com/photos/a-modern-hair-salon-interior-with-stylish-chairs-and-mirrors-_Fy7Kq0w6OI |
| 130, 222 | `coat-arch.jpg` | Mina Rad | https://unsplash.com/photos/two-women-in-elegant-abayas-standing-indoors-adOqgac8v6U |
| 130, 222 | `coat-stairs.jpg` | Mina Rad | https://unsplash.com/photos/woman-in-a-long-beige-coat-stands-on-stairs-2O2cXJemDmo |
| 130, 222 | `coat-door.jpg` | The AW Creative Digital Marketing | https://unsplash.com/photos/woman-in-brown-coat-standing-beside-black-wooden-door-ydT30WRWeEc |
| 131, 714 | `martini.jpg` | Brandee Taylor | https://unsplash.com/photos/a-martini-with-olives-on-a-wooden-surface-mb-CRfKZDFY |
| 132, 270 | `taco-yellow.jpg` | Alimentos Fotogénicos | https://unsplash.com/photos/hand-holding-taco-against-yellow-background-U_1wqcqnW54 |
| 133, 253, 588 | `coffee-scoop.jpg` | Wojciech Pacześ | https://unsplash.com/photos/a-spoon-full-of-coffee-beans-on-top-of-a-table-OgJYC8q7QSE |
| 134, 269 | `noodle-soup.jpg` | Kirill Tonkikh | https://unsplash.com/photos/a-bowl-of-noodle-soup-with-chopsticks-on-the-side-NFQi_2HUNRI |
| 135, 146, 412, 454 | `wed-bw.jpg` | Kevin Andre | https://unsplash.com/photos/man-and-woman-holding-hands-6c_HPOZcuCU |
| 136, 146, 407 | `wed-moon.jpg` | Hector Reyes | https://unsplash.com/photos/a-man-and-a-woman-standing-next-to-each-other-Rd-3aKo5HyU |
| 137, 411 | `wed-peonies.jpg` | Diana Light | https://unsplash.com/photos/three-flowers-and-a-card-on-a-table-IP70EVPkjNs |
| 138, 146, 414 | `wed-aisle.jpg` | Sergio Butko | https://unsplash.com/photos/an-outdoor-ceremony-set-up-with-chairs-and-rugs-f-AFdkhAk0I |
| 139, 143, 146, 410 | `wed-forest.jpg` | Ozkan Guner | https://unsplash.com/photos/a-man-and-woman-posing-for-a-picture-d1jKNTxKk4A |
| 140, 409 | `wed-arch.jpg` | Giorgi Khatchapuridze | https://unsplash.com/photos/outdoor-wedding-ceremony-setup-with-floral-arch-and-mountain-backdrop-D6ZzpJZgkBs |
| 142 | `wed-stationery.jpg` | Ahmad Budi | https://unsplash.com/photos/wedding-ring-on-paper-with-palm-leaf-shadows-9goZh2u8FLc |
| 147, 149, 440 | `facade-white.jpg` | Joel Filipe | https://unsplash.com/photos/white-modern-cement-building-under-blue-sky-RFDP7_80v5A |
| 147, 155, 160, 306, 311, 312, 401 | `pro-man.jpg` | Dũng văn | https://unsplash.com/photos/man-in-blue-blazer-with-arms-crossed-VhK7DuJi5e8 |
| 148, 359 | `living-beige.jpg` | Spacejoy | https://unsplash.com/photos/a-living-room-filled-with-furniture-and-a-mirror-c0JoR_-2x3E |
| 149, 318 | `living-bright.jpg` | Spacejoy | https://unsplash.com/photos/white-and-gray-sofa-chair-near-window-Kh4tedFdHz4 |
| 149, 151 | `living-arch.jpg` | Pipcke | https://unsplash.com/photos/a-living-room-with-a-white-couch-and-chairs-SZ-DsEZxzlg |
| 150, 440, 451 | `facade-curve.jpg` | Mika Ruusunen | https://unsplash.com/photos/white-and-black-glass-building-JQUrgUn_pr4 |
| 154, 155, 305, 352, 401 | `pro-woman.jpg` | Shoham Avisrur | https://unsplash.com/photos/a-woman-in-a-black-blazer-and-top-oXmlT46UIuo |
| 155, 159, 163, 166, 312, 405 | `office-lounge.jpg` | Copernico | https://unsplash.com/photos/modern-office-workspace-with-two-people--8DAN9_oi8g |
| 155, 158, 306, 307 | `pro-satin.jpg` | DIEGO SÁNCHEZ | https://unsplash.com/photos/woman-in-white-satin-halter-top-0ZyDJJyzH14 |
| 155, 157, 161, 164, 165, 310, 352, 401 | `office-bright.jpg` | Raj Rana | https://unsplash.com/photos/chairs-beside-table-zCQsBI7ZltQ |
| 169, 329, 678 | `gym-dumbbells.jpg` | Aadesh Padave | https://unsplash.com/photos/metal-dumbbells-on-gym-rack-s3Vri0RGevM |
| 170, 330, 662 | `gym-pullup.jpg` | Edgar Chaparro | https://unsplash.com/photos/grayscale-photo-of-man-working-out-sHfo3WOgGTU |
| 183, 486 | `sax-bw.jpg` | Konstantin Aal | https://unsplash.com/photos/man-playing-saxophone-Otx5FHbr3OE |
| 184, 421, 445 | `crowd-pink.jpg` | Roger Harris | https://unsplash.com/photos/crowd-raising-their-hands-Sj_FOinWBPI |
| 185, 477 | `sax-red.jpg` | dimitri.photography | https://unsplash.com/photos/man-playing-saxophone-ryFLoYs9YS4 |
| 186, 493 | `vinyl-white.jpg` | Brett Jordan | https://unsplash.com/photos/black-vinyl-record-on-white-background-aZVuQWEtX5Y |
| 187, 343 | `sax-blue.jpg` | Gracious Adebayo | https://unsplash.com/photos/a-silhouette-of-a-man-playing-a-saxophone-zAPbXrhIfTU |
| 188, 339 | `crowd-beams.jpg` | Dominic Hampton | https://unsplash.com/photos/people-inside-building-having-a-party-SPuLUQDZp3k |
| 189, 340 | `crowd-orange.jpg` | Tijs van Leur | https://unsplash.com/photos/people-raising-their-hands-on-concert-Qnlp3FCO2vc |
| 190, 363 | `palm-beach.jpg` | Kelly Sikkema | https://unsplash.com/photos/palm-tree-on-beach-shore-during-daytime-NfwsYUzoFW8 |
| 191, 367, 439 | `palm-lagoon.jpg` | Shreyas Sane | https://unsplash.com/photos/infinity-pool-in-front-coconut-tree-G9QPsPvw63g |
| 192, 356 | `city-yellow.jpg` | Neil Bates | https://unsplash.com/photos/a-narrow-street-with-buildings-and-balconies-5esDxfHX67E |
| 192, 362 | `city-cobble.jpg` | Abby Rurenko | https://unsplash.com/photos/man-walking-in-alley-oVLo352HdpY |
| 193, 360, 439 | `mountain-tent.jpg` | Adam Young | https://unsplash.com/photos/a-couple-of-tents-sitting-on-top-of-a-mountain-eUzo0iylFJs |
| 193, 335, 376, 454 | `mountain-misty.jpg` | Kathrine Coonjohn | https://unsplash.com/photos/mountain-ranges-near-lake-twG_u1iugdA |
| 199, 337 | `physio.jpg` | Marc Zeman | https://unsplash.com/photos/a-woman-getting-a-back-massage-from-a-man-uLWW09LLG04 |
| 200, 336, 485 | `bowl.jpg` | David Foodphototasty | https://unsplash.com/photos/corn-and-sliced-tomato-on-white-ceramic-bowl-zhkhwGrqilw |
| 201, 323 | `meditation.jpg` | Ian Stauffer | https://unsplash.com/photos/man-sitting-on-cliff-uftqFbfWGFY |
| 202, 321 | `practice.jpg` | Lisa Anna | https://unsplash.com/photos/a-kitchen-with-a-counter-chairs-and-a-bar-oLtNPzG0_uU |
| 203, 322 | `back.jpg` | Vitaly Gariev | https://unsplash.com/photos/woman-in-yoga-pose-on-mat-indoors-HF3dwty75uk |
| 204, 309, 320, 443 | `carpenter.jpg` | Craft Kitties | https://unsplash.com/photos/person-marking-wooden-board-with-pencil-GfYA6q5ESLI |
| 205, 747 | `roof.jpg` | Michael Jasmund | https://unsplash.com/photos/dark-grey-roof-tiles-pattern-m_vEaZizd2s |
| 206, 347, 571 | `painter.jpg` | Andrew Itaga | https://unsplash.com/photos/a-person-using-a-paint-roller-to-paint-a-wall-rMVjOX8nm2U |
| 207, 319 | `tools.jpg` | Minh Đức | https://unsplash.com/photos/various-woodworking-tools-neatly-arranged-on-a-dark-wall-WWLuyDP3t1U |
| 209, 567 | `pottery-terra.jpg` | Earl Wilcox | https://unsplash.com/photos/person-holding-round-clay-pot--aebrWVmr80 |
| 210, 442, 580 | `pottery-vase.jpg` | Courtney Cook | https://unsplash.com/photos/person-holding-white-clay-pot-nXYmYO_-JUk |
| 211, 494, 555 | `language.jpg` | Kelly Sikkema | https://unsplash.com/photos/a-cup-of-coffee-and-a-pen-on-a-wooden-table-qFapey8qgtc |
| 212, 296, 311, 406 | `laptop.jpg` | Daniil Komov | https://unsplash.com/photos/laptop-with-code-plant-and-coffee-cup-on-desk-K6Y3xEjRuh0 |
| 217 | `barber-chair.jpg` | Joshua Lawrence | https://unsplash.com/photos/black-and-silver-barber-chair-dU6eE_j2My8 |
| 218 | `makeup-peach.jpg` | Shamblen Studios | https://unsplash.com/photos/pink-and-brown-makeup-brush-set-xwM61TPMlYk |
| 219 | `jewel-neck.jpg` | Cat Han | https://unsplash.com/photos/woman-in-black-blazer-wearing-gold-necklace-Ks6wd1Zyf1o |
| 219, 730 | `jewel-rings.jpg` | Mariano Rivas | https://unsplash.com/photos/gold-wedding-bands-on-fabric-ZYet8yoepik |
| 219, 564 | `jewel-shell.jpg` | Nataliya Melnychuk | https://unsplash.com/photos/gold-twisted-hoop-earrings-on-stones-5ngCICAXiH0 |
| 223 | `barber-comb.jpg` | Gulom Nazarov | https://unsplash.com/photos/barber-trimming-hair-with-thinning-shears-DrG4V5skbMY |
| 227, 301 | `xmas-cookies.jpg` | Hamideh Jafari | https://unsplash.com/photos/a-tray-of-decorated-christmas-cookies-on-a-table-Uob05epD1qg |
| 228, 299 | `advent-red.jpg` | Jonas Von Werne | https://unsplash.com/photos/a-group-of-red-candles-sitting-on-top-of-a-christmas-tree-nJwQGZW-b10 |
| 229, 281, 385 | `candle-white.jpg` | Katriona McCarthy | https://unsplash.com/photos/a-candle-with-a-flame-llmooo9BnP0 |
| 230, 298 | `easter-speckled.jpg` | Annie Spratt | https://unsplash.com/photos/chocolate-mini-eggs-reU05EIlNCQ |
| 231 | `easter-grass.jpg` | Olena Somak_ua | https://unsplash.com/photos/a-bunch-of-eggs-that-are-in-the-grass-YpepqwvnEZY |
| 232, 288 | `pumpkins.jpg` | Łukasz Nieścioruk | https://unsplash.com/photos/jack-o-lantern-on-brown-wooden-table-xVG-TpHG2NY |
| 233, 424 | `lantern.jpg` | Vladimir Fedotov | https://unsplash.com/photos/lighted-kerosene-lantern-aPdUKy65qWE |
| 234, 290, 291 | `roses.jpg` | Paolo Bendandi | https://unsplash.com/photos/red-and-black-abstract-painting-WmI8mPEBu9A |
| 236, 422 | `party-table.jpg` | Dragon White Munthe | https://unsplash.com/photos/festive-holiday-table-setting-with-golden-chairs-and-lights-9b1Jum6uw2g |
| 237, 250, 447 | `dessert-dark.jpg` | Sophie Lee-Tin-Yien | https://unsplash.com/photos/two-gourmet-desserts-featuring-fruit-ice-cream-and-pastries-e1yQbGc0RnQ |
| 237, 267, 447 | `steak-plating.jpg` | Urban Gyllström | https://unsplash.com/photos/chef-pouring-sauce-over-plated-steak-MaWMfm-HCqQ |
| 238, 445, 747 | `latte-top.jpg` | Phil Desforges | https://unsplash.com/photos/cafe-latte-Nw8wbiDE3gU |
| 239, 268 | `pastry-board.jpg` | tabitha turner | https://unsplash.com/photos/pastries-and-baking-tools-for-breakfast-Ns2aJ5OXKds |
| 240 | `croissant-dark.jpg` | Mae Mu | https://unsplash.com/photos/two-brown-croissants-m9pzwmxm2rk |
| 241 | `sushi-flat.jpg` | Mahmoud Fawzy | https://unsplash.com/photos/green-and-red-floral-plastic-pack-SY6kOypwGMM |
| 242 | `sushi-board.jpg` | Bladimir Garcia | https://unsplash.com/photos/sliced-bread-with-sliced-fruits-on-brown-wooden-tray-YyVxoeJFBBY |
| 243 | `martini-spot.jpg` | Brandee Taylor | https://unsplash.com/photos/a-martini-with-olives-on-a-wooden-surface-mb-CRfKZDFY |
| 244, 603 | `sour-dark.jpg` | Sandie Clarke | https://unsplash.com/photos/sepia-toned-cocktail-with-foam-in-a-coupe-glass-TpLLgNQ2Jv4 |
| 245 | `whisky-bar.jpg` | Callum Mullin | https://unsplash.com/photos/a-glass-of-whiskey-with-ice-on-a-wooden-bar-eEvdnaLCTjM |
| 246, 247 | `charcuterie.jpg` | Anto Meneghini | https://unsplash.com/photos/sliced-fruits-on-brown-wooden-bowl-YiaDJAjD1S0 |
| 247 | `cheese-wood.jpg` | Daniel | https://unsplash.com/photos/a-plate-of-cheese-and-crackers-on-a-wooden-table-uftGdvvlsys |
| 248 | `donuts-pastel.jpg` | Heather Ford | https://unsplash.com/photos/six-assorted-flavor-doughnuts-Fq54FqucgCE |
| 249 | `donuts-dark.jpg` | Pushpak Dsilva | https://unsplash.com/photos/chocolate-doughnut-with-sprinkles-on-top-kD0_LMuCg3o |
| 251 | `barista-pour.jpg` | Caramel | https://unsplash.com/photos/a-person-holding-a-cup-of-coffee-in-their-hand-UBoH66BA48c |
| 252 | `latte-dark.jpg` | pariwat pannium | https://unsplash.com/photos/a-cappuccino-with-a-heart-in-it-WJp_QjM537Q |
| 255 | `ribs-dark.jpg` | Diego Arenas de Rodrigo | https://unsplash.com/photos/close-up-of-glazed-ribs-with-sesame-seeds-and-dill-gxpy8GZgm3Q |
| 256, 592 | `dinner-candles.jpg` | Raúl Mermans García | https://unsplash.com/photos/candles-and-wine-glasses-on-a-table-at-a-dimly-lit-table-3J689M7eWAc |
| 257, 604 | `restaurant-room.jpg` | Joseph Sung | https://unsplash.com/photos/restaurant-dining-room-with-tables-and-chairs-4OcwZ7SwsJI |
| 271, 539 | `kids-drawing.jpg` | Stephen Andrews | https://unsplash.com/photos/a-little-boy-that-is-sitting-at-a-table-with-some-crayons-6NbSIxwZ3_4 |
| 272, 448, 538 | `crayons.jpg` | William Leucht | https://unsplash.com/photos/a-close-up-of-a-red-and-yellow-tube-plEueXFrX00 |
| 273, 553 | `kids-class.jpg` | Jenna Burghart | https://unsplash.com/photos/children-in-school-uniforms-drawing-QTvl7ptXev0 |
| 274, 747 | `grad-sky.jpg` | Ugip | https://unsplash.com/photos/a-man-in-a-graduation-gown-throwing-a-hat-in-the-air-huHkFmVglLk |
| 275 | `grad-group.jpg` | Pang Yuhao | https://unsplash.com/photos/people-throwing-hats-on-air-_kd5cxwZOK4 |
| 276 | `grad-sunset.jpg` | Joan Kwamboka | https://unsplash.com/photos/woman-in-black-long-sleeve-shirt-holding-heart-shaped-paper-hvL7qlvZ5T4 |
| 277 | `baby-feet.jpg` | Luma Pimentel | https://unsplash.com/photos/baby-covered-with-white-blanket-1vnB2l7j3bY |
| 278, 611 | `baby-wrap.jpg` | Taksh | https://unsplash.com/photos/child-covered-with-brown-blanket-Ss3bXajj-po |
| 279 | `baby-hands.jpg` | Igor Rodrigues | https://unsplash.com/photos/grayscale-photo-of-man-and-woman-kissing-babys-leg-BL-XTRjVXaA |
| 280 | `elder-path.jpg` | micheile henderson | https://unsplash.com/photos/man-and-woman-walking-on-road-during-daytime-PpZasS086os |
| 282, 454, 617 | `golden-couple.jpg` | Godz1 | https://unsplash.com/photos/elderly-couple-in-wedding-attire-holding-hands-outdoors-cIFVt0YblWc |
| 283, 504 | `elder-hands.jpg` | Narissa de Villiers | https://unsplash.com/photos/a-close-up-of-two-people-holding-hands-nh6gux2AW-I |
| 324, 449 | `dog-groom.jpg` | Erik Mclean | https://unsplash.com/photos/wet-puppy-being-held-in-hands-during-bath-time-LaLIxDwT4tk |
| 325, 449 | `dog-run.jpg` | Jan Gustavsson | https://unsplash.com/photos/a-dog-running-in-a-field-with-trees-in-the-background-n0lxw1T5d50 |
| 326, 616 | `cat-window.jpg` | Oksana Lysenko | https://unsplash.com/photos/fluffy-brown-tabby-cat-on-windowsill-xtMo3su6dIY |
| 327, 449, 725 | `cat-sleep.jpg` | Alexandru Zdrobău | https://unsplash.com/photos/brown-and-white-cat-on-white-textile-_STvosrG-pw |
| 341, 438, 467 | `theatre-stage.jpg` | nooooodles 1337 | https://unsplash.com/photos/red-curtain-stage-m3th3rIQ9-w |
| 344 | `dj.jpg` | Scarlett Alt | https://unsplash.com/photos/teal-and-purple-nightclub-spotlights-QOajY0MNp8Y |
| 357, 631 | `van-road.jpg` | Jan Kopřiva | https://unsplash.com/photos/a-car-parked-in-a-field-JKAF7EwIlMc |
| 358, 607 | `hotel-room.jpg` | Antonio Araujo | https://unsplash.com/photos/a-bedroom-with-a-white-bed-and-a-wooden-headboard-WWYF8Lts8Ho |
| 361, 631 | `snow-ski.jpg` | Hendrik Morkel | https://unsplash.com/photos/a-man-riding-skis-down-a-snow-covered-slope-tOfSrHC6n8A |
| 366, 439, 454 | `lighthouse.jpg` | Ethan Dow | https://unsplash.com/photos/white-lighthouse-on-green-grass-field-near-body-of-water-during-daytime-loagcQJf9-8 |
| 368, 607, 632 | `desert-road.jpg` | Brent Pace | https://unsplash.com/photos/gray-concrete-road-near-green-grass-field-under-blue-sky-during-daytime-lxuFX5laZWg |
| 373, 463, 570 | `marble.jpg` | Jocelyn Morales | https://unsplash.com/photos/white-and-black-abstract-painting-sUFVSodUHfo |
| 374, 631 | `autumn-forest.jpg` | Johannes Plenio | https://unsplash.com/photos/autumn-trees-H3_GQYwcyH8 |
| 377, 607 | `night-sky.jpg` | Nadine Marfurt | https://unsplash.com/photos/milky-way-over-a-mountain-reflected-in-water-8CunQ9GcUwo |
| 381 | `library.jpg` | J. Balla Photography | https://unsplash.com/photos/a-large-ornate-room-with-many-arches-EovEY0OePp0 |
| 382, 571 | `sofa-plant.jpg` | Олег Мороз | https://unsplash.com/photos/a-white-couch-sitting-on-top-of-a-wooden-floor-A8vT--OAjHY |
| 432, 629 | `dog-portrait.jpg` | Jay Wennington | https://unsplash.com/photos/white-long-coated-dog-lying-on-red-textile-vXjNwYi2B8M |
| 435 | `xmas-dough.jpg` | Dari lli | https://unsplash.com/photos/brown-wooden-heart-shaped-ornament-zf8yjaSHMis |
| 437 | `cv-planner.jpg` | amirreza momennia | https://unsplash.com/photos/a-woman-wearing-glasses-and-a-black-shirt-QuDxxWypu9U |
| 438 | `cv-editor.jpg` | Beatriz Cattel | https://unsplash.com/photos/a-smiling-woman-with-long-brown-hair--UQ85UBIfwo |
| 439 | `cv-travel.jpg` | Brooke Balentine | https://unsplash.com/photos/a-smiling-woman-poses-in-front-of-a-wall-xSEFkIAopxA |
| 440 | `cv-architect.jpg` | Vitaly Gariev | https://unsplash.com/photos/man-with-beard-and-glasses-BrZevstmhAo |
| 441 | `cv-designer.jpg` | Daniel Stiel | https://unsplash.com/photos/black-and-white-portrait-of-a-young-woman-RAfAsA3Fn8k |
| 442 | `cv-curator.jpg` | Freddy Rezvanian | https://unsplash.com/photos/a-close-up-of-a-woman-with-red-hair-kPT-WYSSW0g |
| 443 | `cv-carpenter.jpg` | Paul Schafer | https://unsplash.com/photos/man-leaning-on-gray-wooden-fence-NDcN_8JiAqw |
| 444 | `cv-nurse.jpg` | Beatriz Mendez | https://unsplash.com/photos/a-woman-in-blue-scrubs-with-glasses-smiles-_4xStiTXY1o |
| 445 | `cv-social.jpg` | Isaiah McClean | https://unsplash.com/photos/woman-looking-back-while-smiling-DrVJk1EaPSc |
| 446 | `cv-developer.jpg` | Vitaly Gariev | https://unsplash.com/photos/man-in-blue-suit-and-shirt-fLqt89Z7Yng |
| 447 | `cv-chef.jpg` | Levi Meir Clancy | https://unsplash.com/photos/a-man-with-a-headband-on-smiling-at-the-camera-4X-zGgWgiy0 |
| 448 | `cv-teacher.jpg` | Ernest Flowers | https://unsplash.com/photos/smiling-man-in-light-blue-shirt-RtKn1I85Nhw |
| 449 | `cv-trainee.jpg` | Nika Sidor | https://unsplash.com/photos/smiling-woman-1PddDkYZ2Fw |
| 450 | `cv-cfo.jpg` | Bj Pearce | https://unsplash.com/photos/man-in-black-suit-smiling-vF2jKeF3cbc |
| 450, 510 | `facade-dark.jpg` | Ryunosuke Kikuno | https://unsplash.com/photos/blue-and-white-concrete-building-zU3TfyW9WhY |
| 451 | `cv-lawyer.jpg` | DarceyStone Photography | https://unsplash.com/photos/a-woman-with-her-arms-crossed-standing-in-front-of-a-building-KmRM8RkL2ZI |
| 452 | `cv-hr.jpg` | Christina @ wocintechchat.com M | https://unsplash.com/photos/smiling-woman-sitting-on-black-chair-kXmKqYOGA4Y |
| 453 | `cv-analyst.jpg` | Abhishek Rai | https://unsplash.com/photos/a-man-with-black-hair-and-a-beard-smiling-eucPfcmTQig |
| 454 | `cv-photographer.jpg` | Brooke Balentine | https://unsplash.com/photos/a-smiling-woman-poses-for-a-portrait-cdZcNIca4w0 |
| 455 | `cv-lab.jpg` | Tony Luginsland | https://unsplash.com/photos/a-person-with-a-grey-sweater-ZAo0cKz_IKM |
| 456 | `cv-coach.jpg` | ThisisEngineering | https://unsplash.com/photos/man-in-red-crew-neck-shirt-leaning-on-black-metal-fence-33iHByNG4Vc |
| 457 | `concert-stage.jpg` | ActionVance | https://unsplash.com/photos/crowd-facing-lighted-stage-eXVd7gDPO9A |
| 460, 470 | `theatre-curtain.jpg` | Barry Weatherall | https://unsplash.com/photos/red-and-yellow-stage-Hm_iFim94bw |
| 462 | `telescope.jpg` | Conner Baker | https://unsplash.com/photos/stardust-on-sky-bEX9z0Y4ZAI |
| 464 | `gallery-wall.jpg` | Neon Wang | https://unsplash.com/photos/a-room-with-a-lot-of-paintings-on-the-walls-PmF9EcHvFB0 |
| 465, 496 | `book-open.jpg` | Olga Tutunaru | https://unsplash.com/photos/open-book-with-fanned-pages-JMATuFkXeHU |
| 469 | `brick-mic.jpg` | De An Sun | https://unsplash.com/photos/spotlight-on-textured-red-brick-wall-I2xrIJuBHsw |
| 471 | `dance-feet.jpg` | Preillumination SeTh | https://unsplash.com/photos/couple-dancing-ballroom-on-a-wooden-floor-fLovySG_2l0 |
| 475 | `lecture-hall.jpg` | Beau Carpenter | https://unsplash.com/photos/lecture-hall-with-wooden-chairs-kj93W30zuXk |
| 476 | `violin.jpg` | Juan Pablo | https://unsplash.com/photos/close-up-of-a-vintage-violin-with-intricate-details-2xV0SY4mqTw |
| 482 | `mountain-ridge.jpg` | Chris Herath | https://unsplash.com/photos/snow-capped-mountain-peak-in-mist-FcvIlm3I2Ts |
| 483 | `fashion-portrait.jpg` | Galih Jelih | https://unsplash.com/photos/young-woman-wearing-white-rimmed-sunglasses-cOFUbRX6Y_g |
| 490 | `wind-turbines.jpg` | Abby Anaday | https://unsplash.com/photos/white-windmill-Nnn2Dc6niVU |
| 503 | `portrait-man-smile.jpg` | Lance Reis | https://unsplash.com/photos/a-man-with-a-beard-pp76Y6Fq6xw |
| 505 | `podcast-guest.jpg` | Soundtrap | https://unsplash.com/photos/woman-in-black-tank-top-sitting-on-chair-in-front-of-microphone-n30_i7mx62o |
| 506 | `bookshop.jpg` | Elimende Inagella | https://unsplash.com/photos/books-on-white-wooden-shelf-JCx11EJ9sXc |
| 507 | `team-meeting.jpg` | Kelly Sikkema | https://unsplash.com/photos/a-person-writing-on-a-piece-of-paper-Z95lOyaciWg |
| 509 | `studio-desk.jpg` | Brecht Corbeel | https://unsplash.com/photos/a-drafting-table-with-a-transparent-stool-and-yellow-lamp-IpRs2nl065A |
| 512 | `speaker-woman.jpg` | Ufoma Ojo | https://unsplash.com/photos/a-woman-speaks-into-a-microphone-at-a-podium-IdlNlU8PQmU |
| 517 | `film-camera.jpg` | Eun Jun Kim | https://unsplash.com/photos/a-wooden-table-topped-with-lots-of-money-CRz-HkVM7b4 |
| 521 | `calculator-desk.jpg` | 2H Media | https://unsplash.com/photos/a-wooden-table-topped-with-papers-and-a-pen-spScdgWY-_c |
| 522 | `coworkers-laugh.jpg` | Azwedo L.LC | https://unsplash.com/photos/a-group-of-men-standing-next-to-each-other-in-a-room-FhMYB8g-ar4 |
| 524 | `coworking.jpg` | Copernico | https://unsplash.com/photos/modern-lounge-interior-with-plants-and-chairs-p_kICQCOM4s |
| 525 | `client-portrait.jpg` | Nolan Manning | https://unsplash.com/photos/smiling-woman-at-wooden-table-Ll9YOG20UFI |
| 530 | `hands-stack.jpg` | Rineshkumar Ghirao | https://unsplash.com/photos/team-stacking-hands-together-in-unity-UdDjFekHQuk |
| 536 | `fern-leaf.jpg` | Massimiliano Morosinotto | https://unsplash.com/photos/green-leaf-plant-in-close-up-photography-sLGfG-pOBeY |
| 542 | `disco-ball.jpg` | Dustin Tramel | https://unsplash.com/photos/hanging-mirror-ball-jXkeRL4k6-g |
| 543 | `piano-keys.jpg` | Amir Doreh | https://unsplash.com/photos/grayscale-photography-of-piano-cHUBZFjY13g |
| 550 | `kids-yoga.jpg` | Desiray Green | https://unsplash.com/photos/a-couple-of-girls-stretching-on-a-blanket-in-a-grassy-field-qXRUy66pzl8 |
| 551 | `craft-paper.jpg` | Vitaly Gariev | https://unsplash.com/photos/a-boy-and-a-boy-are-making-crafts-together-Mt7W3gxcaGs |
| 552 | `lab-colors.jpg` | Alex | https://unsplash.com/photos/three-assorted-color-liquid-filled-laboratory-apparatuses-yS3XM9qx3hQ |
| 557 | `facial-treatment.jpg` | kimia kazemi | https://unsplash.com/photos/facial-treatment-with-brush-applying-white-cream-to-face-Xxs9WvkUPLo |
| 559 | `manicure.jpg` | Ellie Eshaghi | https://unsplash.com/photos/persons-hand-with-white-manicure-DtoWpHt2_d8 |
| 562 | `fashion-rack.jpg` | Moses Janga | https://unsplash.com/photos/gray-crew-neck-shirt-on-white-clothes-hanger-WV80-Rf-a3A |
| 563 | `knit-sweater.jpg` | Meg MacDonald | https://unsplash.com/photos/a-stack-of-sweaters-sitting-on-top-of-each-other-9cxiJMMUJZ4 |
| 565 | `skincare-bottles.jpg` | Cosmin Ursea | https://unsplash.com/photos/three-bottles-of-essential-oils-sitting-on-a-shelf-yoxlQMq-Sbk |
| 578 | `singing-bowl.jpg` | DrematiNap | https://unsplash.com/photos/person-holding-brass-colored-song-bowl-set-HqPEr7aGDzc |
| 580 | `stoneware.jpg` | cafeconcetto | https://unsplash.com/photos/a-small-metal-container-4fXPCj0_828 |
| 584 | `pizza-oven.jpg` | Fabrizio Pullara | https://unsplash.com/photos/pizza-baking-in-wood-fired-oven-vHRFraV4U00 |
| 585 | `dumplings.jpg` | Kaitlin 99 | https://unsplash.com/photos/steamed-soup-dumplings-xiaolongbao-in-a-bamboo-steamer-ZfH-MG-FzNc |
| 586 | `bubble-tea.jpg` | Rosalind Chang | https://unsplash.com/photos/two-clear-glass-jars-with-straws-P_wPicZYoPI |
| 590 | `chef-hands.jpg` | Margaret Jaszowska | https://unsplash.com/photos/person-holding-stainless-steel-fork-and-knife-slicing-vegetable-Fkvz1ys02U4 |
| 593 | `harvest-crate.jpg` | Skön Communication | https://unsplash.com/photos/a-wooden-crate-filled-with-assorted-fruits-and-vegetables-OqXXSSPs4zw |
| 594 | `smoothie.jpg` | Denis | https://unsplash.com/photos/pink-smoothie-hsTwPUzFegQ |
| 623 | `grandmother.jpg` | Hosein Sediqi | https://unsplash.com/photos/an-older-woman-with-white-hair-and-a-smile-sBkSyfPzakI |
| 624 | `street-party.jpg` | Margo Evardson | https://unsplash.com/photos/people-gathered-for-an-outdoor-meal-on-a-street-kNEef9YEaC8 |
| 633 | `airplane-window.jpg` | Marissa Lewis | https://unsplash.com/photos/white-airplane-C8fj1NKC_MI |
| 634 | `lisbon-tram.jpg` | Mehmet Bozgedik | https://unsplash.com/photos/a-yellow-tram-travels-down-a-cobblestone-street-c-ibE7UOpGQ |
| 635 | `alpine-hut.jpg` | Jan Suchánek | https://unsplash.com/photos/wooden-cabin-on-alpine-meadow-ZRRDQLvvRcA |
| 636 | `climbing-rope.jpg` | Jef Willemyns | https://unsplash.com/photos/man-climbing-on-gray-mountain-mluUYXoTotY |
| 637 | `surf-wave.jpg` | Knut Robinson | https://unsplash.com/photos/woman-surfing-on-pink-board-DTHtjyRuozs |
| 638 | `campfire.jpg` | Mike Erskine | https://unsplash.com/photos/people-having-a-bonfire-S_VbdMTsdiA |
| 641 | `iceland-waterfall.jpg` | Lukas Tennie | https://unsplash.com/photos/waterfalls-on-green-grass-covered-mountain-during-daytime-54Pfu4EK4pc |
| 642 | `hot-air-balloon.jpg` | AARON JONES | https://unsplash.com/photos/a-colorful-hot-air-balloon-flying-in-the-sky-z0uSs-Q1EkI |
| 644 | `greek-village.jpg` | Ana-Maria Stancu | https://unsplash.com/photos/pink-flowers-overlook-a-bay-with-sailboats-and-coastal-village-SpK1x3PQzv8 |
| 644 | `santorini.jpg` | Brad Switzer | https://unsplash.com/photos/a-scenic-view-of-a-town-on-the-edge-of-a-cliff-MAGEG1r5mdQ |
| 645 | `train-window.jpg` | Ephraim Mayrena | https://unsplash.com/photos/a-view-of-a-field-through-a-window-3hl2IdWECMI |
| 651 | `fjord.jpg` | Krisjanis Mezulis | https://unsplash.com/photos/body-of-water-between-mountains-zSRqJsMcrAc |
| 654 | `beach-huts.jpg` | Jacob Narkiewicz | https://unsplash.com/photos/colorful-beach-huts-line-a-wide-sandy-beach-at-sunset-wtOLR62HAuM |
| 655 | `lake-boat.jpg` | Frantisek Duris | https://unsplash.com/photos/a-boat-floating-on-top-of-a-lake-surrounded-by-mountains-phUA473IW_8 |
| 656 | `aurora.jpg` | Vincent Guth | https://unsplash.com/photos/silhouette-photo-of-aurora-borealis-uhoILl3HUZM |
| 660 | `stadium-lights.jpg` | Abigail  Keenan | https://unsplash.com/photos/group-of-people-playing-soccer-on-soccer-field-8-s5QuUBtyM |
| 663 | `martial-arts.jpg` | Ashima Pargal | https://unsplash.com/photos/man-in-white-button-up-shirt-and-green-necktie-o3KQX_VLhVY |
| 664 | `aqua-fitness.jpg` | Nelka | https://unsplash.com/photos/people-stretching-inside-pool-room-sGIp9xdj7kA |
| 665 | `road-cycling.jpg` | Atul Pandey | https://unsplash.com/photos/cyclist-blurred-by-motion-at-night-with-light-streaks-pCS5gimk5B8 |
| 669 | `boxing-gloves.jpg` | Moustafa Neamatalla | https://unsplash.com/photos/two-brown-leather-boxing-gloves-held-up-G-ChBzcwNJA |
| 671 | `team-huddle.jpg` | Outward Bound Costa Rica | https://unsplash.com/photos/a-group-of-people-putting-their-hands-together-DZpptolimCg |
| 674 | `golf-green.jpg` | Atte Grönlund | https://unsplash.com/photos/golf-green-with-a-flag-and-some-trees-bB4VjPHsv08 |
| 675 | `horse.jpg` | Thomas-Olivier Guimond | https://unsplash.com/photos/close-up-of-a-light-brown-horses-face-tbwcFgOFT3o |
| 685 | `holi-powder.jpg` | Adam Whitlock | https://unsplash.com/photos/people-holding-pouches-with-colored-powders-I9j8Rk-JYFM |
| 693 | `easter-blue.jpg` | Dessy Dimcheva | https://unsplash.com/photos/blue-egg-on-brown-wooden-surface-DJ4WsGAYikg |
| 696 | `snowy-pines.jpg` | Aleksi Partanen | https://unsplash.com/photos/a-snow-covered-pine-tree-in-the-middle-of-a-field-oWVT6BANgTI |
| 697 | `cherry-blossom.jpg` | Philip Myrtorp | https://unsplash.com/photos/map-z3w58XVI5ww |
| 703 | `church-organ.jpg` | Kristijan Arsov | https://unsplash.com/photos/a-large-pipe-organ-in-a-large-building-gFGwCZXb0pM |
| 713 | `wedding-kiss.jpg` | Alexander Mass | https://unsplash.com/photos/bride-and-groom-kissing-under-veil-in-veil-outdoors-BpXjTmvDLLg |
| 715 | `couple-field.jpg` | Alexander Mass | https://unsplash.com/photos/a-bride-and-groom-walking-in-a-field-at-sunset-p4uGFc1ZlIk |
| 721 | `garden-feast.jpg` | Bruno Ngarukiye | https://unsplash.com/photos/a-beautifully-set-outdoor-dining-table-with-floral-arrangements-fCeXqhv_6bo |
| 723 | `confetti-hands.jpg` | Jorge Rosales | https://unsplash.com/photos/woman-blowing-confettis-jldjmVGi4AM |
| 741 | `photographer.jpg` | Djan MacAlister | https://unsplash.com/photos/silhouette-of-man-taking-picture-9sFCB8NAQ88 |
| 751 | `garden-bed.jpg` | Ulrike R. Donohue | https://unsplash.com/photos/a-lush-green-field-filled-with-lots-of-plants-JN8yHig26sM |

The holiday templates (numbers 757 and up) take most of their photos from Unsplash under the same license. Those
marked CC0 were found through [Openverse](https://openverse.org) on Wikimedia Commons, where their photographers
released them under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/); each was checked on its Commons
page.

| Template | File | Photographer | License | Photo |
|---|---|---|---|---|
| 758 | `xmas-family-tree.jpg` | Vitaly Gariev | Unsplash License | https://unsplash.com/photos/family-decorating-christmas-tree-in-apartment-6A4vyeKuXu0 |
| 759 | `xmas-snow-village.jpg` | Livia | Unsplash License | https://unsplash.com/photos/a-town-with-a-church-lit-up-at-night-NEFZEwCTyb0 |
| 760 | `xmas-bauble-red.jpg` | Philippe AWOUTERS | Unsplash License | https://unsplash.com/photos/a-red-ornament-hanging-from-a-christmas-tree-YHzf4vb_ra0 |
| 766, 792 | `xmas-tree-lot.jpg` | Ross Sneddon | Unsplash License | https://unsplash.com/photos/two-people-carrying-a-large-tree-down-a-street-4CNjGJAnJLo |
| 769, 794 | `xmas-gift-wrap.jpg` | Jess Bailey | Unsplash License | https://unsplash.com/photos/gift-wrapping-with-scissors-and-ribbon-30c8EkH54gk |
| 770 | `xmas-child-window.jpg` | Shaylyn | Unsplash License | https://unsplash.com/photos/a-little-girl-standing-in-front-of-a-window-BE5FICm81AU |
| 771 | `xmas-cookies-plate.jpg` | Kira auf der Heide | Unsplash License | https://unsplash.com/photos/cookies-on-white-plate-r2JGiTmn5gc |
| 774 | `xmas-baking-kids.jpg` | Michal Balog | Unsplash License | https://unsplash.com/photos/a-person-with-a-brush-is-making-cookies-A-HJtZbhwmw |
| 775 | `xmas-lights-bokeh.jpg` | Zyanya BMO | Unsplash License | https://unsplash.com/photos/a-blurry-photo-of-a-bunch-of-lights-O-LfOsGhOU0 |
| 777 | `xmas-dog-hat.jpg` | Alsu Vershinina | Unsplash License | https://unsplash.com/photos/a-dog-wearing-a-santa-hat-j7E61Ls6rdw |
| 779 | `xmas-candles-dark.jpg` | David Monje | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=62234131 |
| 782 | `xmas-ornaments-gold.jpg` | R. G | Unsplash License | https://unsplash.com/photos/golden-christmas-ornament-on-a-snowy-tree-branch-G-HSjbZL0pg |
| 783, 832 | `xmas-roast.jpg` | Claudio Schwarz | Unsplash License | https://unsplash.com/photos/baked-chicken-fXxsNyiqTio |
| 785 | `xmas-mulled-wine.jpg` | Anna Kumpan | Unsplash License | https://unsplash.com/photos/a-glass-of-tea-sitting-on-top-of-a-table-75qN2UD5a08 |
| 787 | `xmas-flatlay.jpg` | Annie Spratt | Unsplash License | https://unsplash.com/photos/christmas-tree-decors-KbaOHcM-N5Q |
| 790, 841 | `xmas-winter-forest.jpg` | Gérôme Bruneau | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61889441 |
| 795, 827 | `xmas-straw-star.jpg` | Bernd Dittrich | Unsplash License | https://unsplash.com/photos/christmas-tree-ornaments-with-warm-festive-lights-Xl7n71rkz2g |
| 796 | `xmas-cocoa.jpg` | Nature Zen | Unsplash License | https://unsplash.com/photos/person-holding-white-ceramic-mug-with-brown-and-white-beans-q-7bNhmWVv4 |
| 798 | `xmas-office-party.jpg` | AllGo - An App For Plus Size People | Unsplash License | https://unsplash.com/photos/people-sitting-and-toasting-indoors-itAjRl5ykq8 |
| 799 | `xmas-dinner-table.jpg` | Libby Penner | Unsplash License | https://unsplash.com/photos/white-candles-on-round-table-4CnaFQRDI0A |
| 803 | `xmas-church.jpg` | Sen Is not a man | Unsplash License | https://unsplash.com/photos/interior-of-a-grand-church-with-stained-glass-windows-yjcvg26itfY |
| 804 | `nikolaus-boots.jpg` | Cphotos | Unsplash License | https://unsplash.com/photos/a-pair-of-red-socks-fnNppd9YSik |
| 810 | `xmas-market-night.jpg` | Yuri Krupenin | Unsplash License | https://unsplash.com/photos/christmas-lights-and-ornaments-hanging-outdoors-JJV2fzJ-6OA |
| 824 | `xmas-fir-snow.jpg` | Aaron Burden | Unsplash License | https://unsplash.com/photos/green-tree-with-snow-selective-photography-IIcj-56W_T8 |
| 825 | `xmas-door-wreath.jpg` | Joanna Haag | Unsplash License | https://unsplash.com/photos/yellow-door-with-wreath-in-snowy-setting-yTPkbyvw8Bk |
| 828 | `xmas-sledge.jpg` | Brendan Beale | Unsplash License | https://unsplash.com/photos/man-in-black-jacket-riding-yellow-snow-sled-on-snow-covered-ground-during-daytime-0JxioPoC9S4 |
| 829 | `xmas-gingerbread.jpg` | Julia Vivcharyk | Unsplash License | https://unsplash.com/photos/a-gingerbread-house-is-on-a-table-with-decorations-SIdRCpDUDP8 |
| 836 | `xmas-advent-wreath.jpg` | David Abrams | Unsplash License | https://unsplash.com/photos/three-white-candles-sitting-on-top-of-a-table-KUBOcqcImJo |
| 842 | `xmas-tree-living.jpg` | Frames For Your Heart | Unsplash License | https://unsplash.com/photos/green-christmas-tree-with-baubles--TW-dtkOO60 |
| 845, 880 | `nye-fireworks.jpg` | Vernon Raineil Cenzon | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=62092445 |
| 848 | `nye-sparklers.jpg` | Bhushan Sadani | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61801045 |
| 849 | `nye-champagne.jpg` | Sergei Tokarev | Unsplash License | https://unsplash.com/photos/two-glasses-of-champagne-ilxBTfnmzIg |
| 851 | `nye-planner.jpg` | NordWood Themes | Unsplash License | https://unsplash.com/photos/teal-ceramic-teacup-filled-with-black-liquid-beside-potted-maroon-plant-on-white-table-ha9Jp_eZB7A |
| 852 | `nye-clover.jpg` | Peter Burdon | Unsplash License | https://unsplash.com/photos/a-single-lucky-shamrock-sits-on-a-surface-5aJi4Dw2_Gs |
| 855, 884 | `nye-sunrise.jpg` | David Becker | Unsplash License | https://unsplash.com/photos/lone-pine-tree-on-snowy-hill-at-sunrise-8Lp_S_0vfcA |
| 857, 867 | `nye-confetti.jpg` | Aakash Dhage | Unsplash License | https://unsplash.com/photos/a-bunch-of-balloons-floating-in-the-air-fB3cXQieOhU |
| 861 | `nye-sparkler-heart.jpg` | Kitty Hutchinson | Unsplash License | https://unsplash.com/photos/a-heart-shaped-sparkler-on-a-black-background--svftXER6mA |
| 870 | `nye-party-friends.jpg` | Vitaly Gariev | Unsplash License | https://unsplash.com/photos/silhouettes-of-friends-celebrating-with-sparklers-at-sunset-et4Y5yfsF-A |
| 885 | `carnival-confetti.jpg` | Damiano Lingauri | Unsplash License | https://unsplash.com/photos/colorful-confetti-against-blue-sky-uW_oj3jOPRg |
| 887 | `carnival-kid.jpg` | Ernesto Carrazana | Unsplash License | https://unsplash.com/photos/girl-in-black-mini-dress-2rIXZx3-GF8 |
| 888, 899 | `carnival-masks.jpg` | Fer Troulik | Unsplash License | https://unsplash.com/photos/a-decorative-venetian-mask-with-a-jesters-hat-2947jb7vICU |
| 889 | `carnival-krapfen.jpg` | Aneta Voborilova | Unsplash License | https://unsplash.com/photos/brown-round-food-on-brown-wooden-table-QwZ6xlYW4ic |
| 890 | `carnival-parade.jpg` | Gabriel Mihalcea | Unsplash License | https://unsplash.com/photos/people-in-costumes-playing-drums-in-a-nighttime-parade-I-TzY6JcuIQ |
| 897, 906 | `carnival-facepaint.jpg` | Rajesh Rajput | Unsplash License | https://unsplash.com/photos/young-girl-with-green-butterfly-face-paint-6GvfgV8giOQ |
| 910 | `carnival-balloons.jpg` | Sofiya Levchenko | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61855165 |
| 919 | `easter-rabbit.jpg` | Ray Hennessy | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=62274158 |
| 920, 946 | `easter-brunch.jpg` | Kateryna Hliznitsova | Unsplash License | https://unsplash.com/photos/a-table-topped-with-eggs-next-to-a-vase-of-flowers-eIuCJCfRcvI |
| 924, 952 | `easter-tulips.jpg` | Nadine Gern | Unsplash License | https://unsplash.com/photos/pink-tulips-with-easter-decorations-in-a-vase-YzTxFAC57rA |
| 925 | `easter-painting.jpg` | Kelly Sikkema | Unsplash License | https://unsplash.com/photos/boy-holding-blue-and-green-painted-egg-shells-k4xoACkQZiw |
| 928 | `easter-bread.jpg` | melanie boers | Unsplash License | https://unsplash.com/photos/a-loaf-of-bread-on-a-cooling-rack-l8L9EppV320 |
| 931 | `easter-lamb.jpg` | Rod Long | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=62274207 |
| 934 | `easter-branch.jpg` | Yves Cedric Schulze | Unsplash License | https://unsplash.com/photos/yellow-and-white-round-fruits-on-brown-tree-branch-RKYPRNMCBsY |
| 935, 939 | `easter-eggs-basket.jpg` | Doriana Popa | Unsplash License | https://unsplash.com/photos/a-basket-filled-with-colorful-speckled-eggs-on-top-of-a-table-guvtC0-h6JA |
| 942 | `easter-bonfire.jpg` | Colin Lloyd | Unsplash License | https://unsplash.com/photos/time-lapse-photography-of-fireworks-during-night-time-Myt9A6gI3W0 |
| 944 | `easter-chocolate.jpg` | martin fenton | Unsplash License | https://unsplash.com/photos/chocolate-egg-broken-open-with-cocoa-powder-and-candies-0AyTrI3vNs8 |
| 951 | `easter-nest-moss.jpg` | Joanna Kosinska | Unsplash License | https://unsplash.com/photos/four-brown-and-black-egg-close-up-photography-TT28vvE-zZ8 |
| 961, 966 | `valentine-roses.jpg` | Ameen Fahmy | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61813693 |
| 963 | `valentine-dinner.jpg` | Stefan Johnson | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61664191 |
| 967 | `valentine-hands.jpg` | Redd Angelo | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61706874 |
| 969 | `valentine-chocolates.jpg` | Anita Austvika | Unsplash License | https://unsplash.com/photos/a-heart-shaped-box-of-chocolates-on-a-red-background-_dXp2DzONi4 |
| 973 | `mother-bouquet.jpg` | Jackie Best | Unsplash License | https://unsplash.com/photos/a-woman-holding-a-bouquet-of-flowers-next-to-a-little-girl-qokVuhYGv_w |
| 975, 976 | `mother-breakfast.jpg` | freestocks.org | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=131376711 |
| 981 | `father-outdoor.jpg` | Filios Sazeides | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61706315 |
| 982 | `father-bbq.jpg` | Kirsty TG | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61665788 |
| 986, 991 | `halloween-pumpkins.jpg` | Beth Teutschmann | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61774246 |
| 988 | `halloween-costumes.jpg` | Paige Cody | Unsplash License | https://unsplash.com/photos/girl-wearing-black-witch-costume-holding-brown-plant-Es6I-4eHVug |
| 990 | `halloween-candy.jpg` | Tolgahan Akbulut | Unsplash License | https://unsplash.com/photos/a-white-plate-topped-with-lots-of-halloween-candies-wZHFmk1jvUs |
| 998 | `martin-lanterns.jpg` | Vida Huang | Unsplash License | https://unsplash.com/photos/a-little-girl-walking-down-a-street-at-night-kLgN3NOjR4c |
| 1004, 1007 | `harvest-table.jpg` | Scott Webb | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61790754 |
| 1011, 1017 | `oktoberfest-pretzel.jpg` | Daniel Schludi | Unsplash License | https://unsplash.com/photos/baked-heart-shaped-bread-l5lCxvZfwcQ |
| 1014 | `oktoberfest-hearts.jpg` | Jens Riesenberg | Unsplash License | https://unsplash.com/photos/heart-shaped-cookies-hanging-from-a-display-iG1fuQEluq0 |
| 1019 | `thanksgiving-table.jpg` | Megan Watson | Unsplash License | https://unsplash.com/photos/white-ceramic-bowl-with-rice-and-green-vegetable-ZBlGrPvGiHg |
| 1022 | `unity-gate.jpg` | Dmitry Shyrokoff | Unsplash License | https://unsplash.com/photos/the-brandenburg-gate-stands-proudly-in-berlin-cO3s_QwkAT0 |
| 1025 | `ramadan-lantern.jpg` | Sachin Mittal | Unsplash License | https://unsplash.com/photos/a-light-from-a-string-rmxB9kCHCwI |
| 1026 | `eid-dates.jpg` | Berke Citak | Unsplash License | https://unsplash.com/photos/a-bowl-of-food-KIKBaDToxCM |
| 1031 | `pentecost-peonies.jpg` | Alexandra Seinet | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61811544 |
| 1033 | `maypole.jpg` | Edelmauswaldgeist | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=97122636 |
| 1036 | `lunar-lanterns.jpg` | wiroj | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=99449646 |
| 1037 | `lunar-dumplings.jpg` | Charles Deluvio | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61730339 |
| 1041 | `diwali-diyas.jpg` | Framedtwinkles | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=146945174 |
| 1045 | `hanukkah-menorah.jpg` | Evgeni Tcherkasski | Unsplash License | https://unsplash.com/photos/lit-menorah-candles-_1ch9lsvhIo |
| 1049 | `womens-day-flowers.jpg` | rawpixel.com | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61807491 |
| 1052 | `anniversary-glasses.jpg` | Frederick Medina | Unsplash License | https://unsplash.com/photos/person-holding-clear-wine-glass-L2NHfwRKu8E |
| 1053 | `anniversary-couple.jpg` | Junior REIS | Unsplash License | https://unsplash.com/photos/a-man-and-woman-standing-next-to-each-other-near-a-tree-YGXrPe7WvkA |

The templates of the fifth premium set (numbers 1061 and up: gastronomy, fashion, beauty, real estate,
fitness, travel, music) take their new photos from Unsplash under the same license, and some from
[Openverse](https://openverse.org) under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) or
the [Public Domain Mark](https://creativecommons.org/publicdomain/mark/1.0/), each checked on its source
page. Photos named in the tables above may appear in these templates as well.

| Template | File | Photographer | License | Photo |
|---|---|---|---|---|
| 1061, 1076 | `dine-plating.jpg` | Duane Mendes | Unsplash License | https://unsplash.com/photos/person-holding-stainless-steel-spoon-and-fork-eating-on-black-table--g5jWce3HUQ |
| 1062, 1069 | `dessert-gold.jpg` | Monaz Hastam | Unsplash License | https://unsplash.com/photos/a-chocolate-dessert-with-gold-leaf-on-a-white-plate-IktuOHz9S7A |
| 1062, 1083 | `kitchen-steam.jpg` | Duane Mendes | Unsplash License | https://unsplash.com/photos/black-frying-pan-on-stove-KlR6vX1R0fQ |
| 1063, 1085 | `wine-cellar.jpg` | Jeff Higdon | Unsplash License | https://unsplash.com/photos/wine-tasting-table-with-stacked-barrels-FxMT6AvIwPo |
| 1063, 1073 | `wine-trio.jpg` | Daniel | Unsplash License | https://unsplash.com/photos/three-glasses-of-wine-are-sitting-on-a-table-5ZjqoPcL7sA |
| 1064, 1078 | `wine-pour.jpg` | sander traa | Unsplash License | https://unsplash.com/photos/a-person-pouring-a-glass-of-wine-into-a-wine-glass-5snn6txRME0 |
| 1065, 1084 | `cocktail-flower.jpg` | Createasea | Unsplash License | https://unsplash.com/photos/a-fancy-cocktail-decorated-with-a-beautiful-flower-EizR1xLba_I |
| 1071 | `salad-bowl.jpg` | FOCA Stock | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/salad-bowl-PLOA1CWIRK |
| 1072 | `brunch-berries.jpg` | Candace McDaniel | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/brunch-breakfast-GPNAYQCHQV |
| 1072 | `brunch-mimosa.jpg` | Candace McDaniel | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/brunch-breakfast-1FN4OKZCTQ |
| 1072 | `brunch-pour.jpg` | Candace McDaniel | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/brunch-breakfast-JPIUG5MXSD |
| 1074 | `herb-coolers.jpg` | Matt Bango | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/alcohol-cocktail-NEKGIFYCL4 |
| 1075 | `bar-back.jpg` | Evan Wise | Unsplash License | https://unsplash.com/photos/a-bar-with-a-lot-of-bottles-of-liquor-9DncEx6AXPg |
| 1075 | `edison-bulbs.jpg` | Patrick Tomasso | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/lights-lightbulbs-G741OMOBO3 |
| 1075 | `table-glasses.jpg` | Michael Browning | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/places-restaurant-P8Q51D175I |
| 1077 | `vine-grapes.jpg` | USDAgov | Public Domain Mark (Flickr) | https://www.flickr.com/photos/41284017@N08/51352631409 |
| 1080 | `espresso-martinis.jpg` | Matt Bango | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/espresso-martini-P3CXM17Z0E |
| 1081 | `bar-pour.jpg` | Hybrid Storytellers | Unsplash License | https://unsplash.com/photos/bartender-pouring-amber-liquid-into-a-glass-with-ice-x07Im_cq6tY |
| 1086 | `latte-black.jpg` | Maury Page | Unsplash License | https://unsplash.com/photos/brown-and-white-ceramic-mug-with-brown-liquid-1SbH_XnDo38 |
| 1087, 1110 | `bread-baguettes.jpg` | lee seunghyub | Unsplash License | https://unsplash.com/photos/freshly-baked-baguettes-on-display-BAUX41-9B_E |
| 1087 | `bread-crumb-dark.jpg` | Robert Stump | Unsplash License | https://unsplash.com/photos/a-loaf-of-bread-sitting-on-top-of-a-wooden-cutting-board-DNqwLdfo0b8 |
| 1088 | `bread-hands.jpg` | Nathan Dumlao | Unsplash License | https://unsplash.com/photos/person-holding-toasted-bread-YUzSjKG9QmU |
| 1089 | `coffee-pour-hand.jpg` | Louis Hansel | Unsplash License | https://unsplash.com/photos/person-pouring-coffee-on-cup-vD9gZXbmRP4 |
| 1090, 1109 | `food-stall-neon.jpg` | TJ Dragotta | Unsplash License | https://unsplash.com/photos/tacos-food-stall-wGm2-XxaDCY |
| 1091 | `tacos-turquoise.jpg` | Gonzalo Mendiola | Unsplash License | https://unsplash.com/photos/sliced-pizza-on-green-plate-dzn37nOmki4 |
| 1098, 1108 | `latte-red-marble.jpg` | Holly Landkammer | Unsplash License | https://unsplash.com/photos/a-cup-of-coffee-with-a-swirl-in-it-Hvehlz3P2BE |
| 1099 | `cake-sprinkles.jpg` | Altered Reality | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/birthday-cake-W7T1J6B7DM |
| 1109 | `taco-tray.jpg` | Ella Christenson | Unsplash License | https://unsplash.com/photos/brown-bread-with-green-vegetable-and-meat-UIVpd9jfxno |
| 1111, 1133 | `fashion-bw-light.jpg` | Ilona Panych | Unsplash License | https://unsplash.com/photos/woman-in-white-long-sleeve-shirt-eseAbGE9DQ8 |
| 1111, 1121 | `flannel-forest.jpg` | Benjamin Combs | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/girl-woman-4B5U95JDWJ |
| 1111, 1113, 1121 | `hat-birch.jpg` | Demetrius Washington | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/girl-woman-CNKX126N9M |
| 1112, 1114 | `fashion-orange-wall.jpg` | sammy swae | Unsplash License | https://unsplash.com/photos/woman-in-black-suit-with-purse-leans-against-wood-wall-jK0OuSmqr34 |
| 1112, 1115, 1133 | `fashion-pink-sit.jpg` | Reza Roshan | Unsplash License | https://unsplash.com/photos/woman-in-pink-outfit-and-sunglasses-sits-in-chair-MVVO2OCLsIc |
| 1113, 1121, 1134 | `jeans-sneakers.jpg` | Brooke Cagle | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/girl-woman-BD31KHIDA7 |
| 1118, 1123, 1135 | `hangers-wood.jpg` | Matt Bango | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/wooden-hangers-LTQSRPX2A4 |
| 1119 | `shoes-antique.jpg` | rijksmuseum | CC0 1.0 (rawpixel) | https://www.rawpixel.com/image/13750784/pair-high-heeled-womens-shoes-c-1690-1710-anonymous |
| 1119, 1132 | `tailor-plate.jpg` | rijksmuseum | CC0 1.0 (rawpixel) | https://www.rawpixel.com/image/13739406/image-paper-cartoon-face |
| 1120, 1130, 1133 | `fashion-black-dress.jpg` | ola szkolda | Unsplash License | https://unsplash.com/photos/blonde-woman-in-black-dress-touching-her-hair-eAYv02ewbsI |
| 1122, 1124, 1131 | `portrait-blue.jpg` | Kelly Cristine | Unsplash License | https://unsplash.com/photos/woman-with-dark-hair-wearing-a-black-turtleneck-and-necklace-OS8ax0WNzWc |
| 1127 | `suit-navy.jpg` | Michal Kulesza | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/suit-tie-OERP9XI9YB |
| 1127 | `tie-stripe.jpg` | Matt Bango | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/man-suit-YXILCH8OVI |
| 1136, 1146, 1152 | `hair-brush.jpg` | Jenna Oslin | Unsplash License | https://unsplash.com/photos/hand-styling-blonde-hair-with-brush-MmDO1-ezCE4 |
| 1136, 1152 | `hair-flow.jpg` | Theme Photos | Unsplash License | https://unsplash.com/photos/woman-wearing-black-top-SYXxlEP5KAA |
| 1136, 1158 | `hair-snip.jpg` | Matt Moloney | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/hairdresser-cut-S7UEWWIRTD |
| 1137, 1147, 1152 | `hair-rollers.jpg` | engin akyurt | Unsplash License | https://unsplash.com/photos/woman-in-black-long-sleeve-shirt-BExlr7BbvdM |
| 1140 | `nail-flatlay.jpg` | Sarah Pflug | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/background-fashion-S6RLOBPAOZ |
| 1141, 1156 | `serum-dropper.jpg` | Authentic Stock | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/cosmetics-care-GZAJOCOQCW |
| 1141 | `skin-towel.jpg` | Authentic Stock | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/woman-skin-GRQG0LUZMW |
| 1142 | `spa-candle-towels.jpg` | Anna Keibalo | Unsplash License | https://unsplash.com/photos/a-couple-of-candles-sitting-on-top-of-a-table-q8xEBCO6DQg |
| 1142, 1159 | `spa-flatlay.jpg` | Healthy Living | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/flatlay-spa-2HEUUNACGX |
| 1143, 1159 | `bath-salts.jpg` | Marina Pershina | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/aromatherapy-spa-SJX0UPY4VO |
| 1143, 1149 | `spa-massage.jpg` | Authentic Stock | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/woman-massage-VH22RVC5UT |
| 1144 | `face-green.jpg` | Amirhossein Soltani | Unsplash License | https://unsplash.com/photos/a-woman-with-her-eyes-wide-open-UjmfamGVeMI |
| 1144, 1147, 1153 | `powder-compact.jpg` | Matt Moloney | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/cosmetics-makeup-J5SNYQ3FQK |
| 1145, 1152 | `hair-scissors.jpg` | Daria Andriianova | Unsplash License | https://unsplash.com/photos/a-woman-is-cutting-her-hair-with-scissors-Mq2t2Qe7OFk |
| 1148 | `spa-oil-bottle.jpg` | Maria Kovalets | Unsplash License | https://unsplash.com/photos/a-bottle-of-oil-sitting-next-to-a-white-towel-VMDlsmJDW7U |
| 1150 | `fade-comb.jpg` | Agustin Fernandez | Unsplash License | https://unsplash.com/photos/man-in-black-and-white-shirt-Sb5TuW7Nr1o |
| 1152 | `hair-bob.jpg` | museumofnewzealand | CC0 1.0 (rawpixel) | https://www.rawpixel.com/image/13029665/price-hairdresser-september-1930-cuba-photographic-studio |
| 1154 | `spa-salt-candle.jpg` | Maria Kovalets | Unsplash License | https://unsplash.com/photos/a-couple-of-candles-sitting-on-top-of-a-table-OGiLrFM4x_M |
| 1155 | `beard-trim.jpg` | Mr Shave | Unsplash License | https://unsplash.com/photos/barber-trimming-beard-in-salon-4k60yfGy7fU |
| 1155 | `shave-lather.jpg` | Arthur Humeau | Unsplash License | https://unsplash.com/photos/grayscale-photo-of-man-shaving-his-beard-Twd3yaqA2NM |
| 1161, 1168, 1180 | `interior-red-chair.jpg` | Bilal Mansuri | Unsplash License | https://unsplash.com/photos/a-living-room-with-a-red-chair-and-a-white-table-pes0_kuwsOU |
| 1161, 1168, 1178 | `interior-teal-sofa.jpg` | Kam Idris | Unsplash License | https://unsplash.com/photos/blue-sofa-beside-brown-wooden-table-wF9NH87U-2E |
| 1161 | `villa-wood-tall.jpg` | Andre Morales Kalamar | Unsplash License | https://unsplash.com/photos/a-large-white-building-with-wooden-doors-and-windows-Is9zywNUhKg |
| 1162 | `house-white-garden.jpg` | Pixasquare | Unsplash License | https://unsplash.com/photos/white-concrete-house-near-green-tree-during-daytime-4ojhpgKpS68 |
| 1163, 1182, 1185 | `interior-arch-white.jpg` | Inside Weather | Unsplash License | https://unsplash.com/photos/black-and-brown-leather-padded-tub-sofa-Uxqlfigh6oE |
| 1165, 1172 | `bath-green.jpg` | Travel Adventures | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/modern-bathroom-F4CZ0LN5OO |
| 1165, 1183 | `kitchen-window.jpg` | Jordan Sanchez | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/kitchen-stove-T79SNT9MGV |
| 1166, 1167, 1176 | `interior-yellow.jpg` | Bilal Mansuri | Unsplash License | https://unsplash.com/photos/a-living-room-with-a-yellow-couch-and-a-blue-table-neyTn2TcyiY |
| 1169, 1171 | `villa-pool-white.jpg` | John Fornander | Unsplash License | https://unsplash.com/photos/modern-white-villa-with-swimming-pool-Id7u0EkTjBE |
| 1172 | `bedroom-light.jpg` | Burst | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/bedroom-clean-OE0F9BHXJQ |
| 1172 | `kitchen-galley.jpg` | Matt Bango | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/kitchen-interior-3ZX53UFU8B |
| 1177 | `balcony-pink.jpg` | The Building Envelope | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/building-balconies-OZWP6E0R12 |
| 1179 | `townhouse-tree.jpg` | Meri Vasilevski | Unsplash License | https://unsplash.com/photos/a-house-with-a-tree-in-front-of-it-4KXEQrDUizs |
| 1181 | `cabin-aframe.jpg` | Alex Robert | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/cabin-house-FPE8G2EQCN |
| 1181 | `lake-chalet.jpg` | Dino Reichmuth | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/nature-landscape-FWO7Y49Q5M |
| 1185 | `bedroom-cabin.jpg` | Matt Bango | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/bed-bedroom-NNZ04PGNFD |
| 1186, 1189 | `battle-ropes.jpg` | Scott Webb | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/girl-woman-MRTPJW5I7U |
| 1186, 1198 | `stretch-loft-window.jpg` | Daria Shevtsova | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/woman-stretch-MVCPFTBOTT |
| 1186 | `yoga-class-loft.jpg` | Bruce Mars | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/woman-yoga-NK0FIGBQJM |
| 1186, 1203 | `yoga-white.jpg` | Matthew Henry | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/people-woman-AYWO7QN7K7 |
| 1187 | `yoga-beach.jpg` | Aral Tasher | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/yoga-pose-PDCKFINKM5 |
| 1187 | `yoga-rock-sea.jpg` | Burst | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/yoga-stretch-OYD9ZOOCCQ |
| 1188 | `fit-profile-dark.jpg` | Scott Webb | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/girl-woman-373LUTBH99 |
| 1190 | `gym-flatlay-white.jpg` | Healthy Living | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/fitness-weights-TDRGG50ZRR |
| 1191, 1209 | `track-lane-1500.jpg` | Mateusz Dach | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/running-track-TTPC0MC6RF |
| 1192 | `run-road-legs.jpg` | kinkate | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/people-running-2USDVKPSWS |
| 1193 | `gym-lift-dark.jpg` | Jakub Klucký | Unsplash License | https://unsplash.com/photos/a-man-lifts-a-dumbbell-at-the-gym-TLQWp9q45lI |
| 1193 | `shoe-lacing.jpg` | JESHOOTS.com | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/running-shoes-645GI8G1W4 |
| 1194 | `bowl-fruit-oats.jpg` | JESHOOTS.com | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/breakfast-bowl-V9AOG26R2W |
| 1194 | `juice-marble.jpg` | Healthy Living | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/healthy-smoothie-49CRAQPKUQ |
| 1194 | `smoothie-leaves.jpg` | Tohm Brigitte | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/raspberry-blackberry-8X2LVKANB9 |
| 1195 | `gym-woman-red.jpg` | SALAH PICTURES | Unsplash License | https://unsplash.com/photos/a-woman-holding-two-red-dumbs-in-her-hands-X2xV00F5534 |
| 1196 | `gym-hall-bright.jpg` | HANS-Y | Unsplash License | https://unsplash.com/photos/gym-with-weight-machines-and-skyline-TcEhAievoNI |
| 1198 | `yoga-mat-roll.jpg` | JESHOOTS.com | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/woman-yoga-O5USQD0F3M |
| 1200 | `coach-senior-stretch.jpg` | Direct Media | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/stretching-exercises-XUK1TN40FB |
| 1200 | `run-senior.jpg` | Direct Media | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/senior-running-V1UPRPKBSO |
| 1201 | `run-skyline.jpg` | Burst | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/woman-running-J5OPJDPN2R |
| 1208 | `smoothie-dark.jpg` | Lisa Fotios | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/glass-strawberry-6R7WQNCE7Q |
| 1209 | `sprint-blocks.jpg` | Braden Collum | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/running-people-G443L74KXK |
| 1210 | `dumbbell-row-teal.jpg` | Jason Grant | Unsplash License | https://unsplash.com/photos/a-row-of-dumbs-in-a-gym-m4Jqyv5VwqY |
| 1211 | `lake-mirror.jpg` | Tricia Gray | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/mountains-lake-PW0UP8VIQZ |
| 1211 | `lake-peaks-dusk.jpg` | Burst | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/mountain-lake-PPC5CYC0DG |
| 1213, 1226 | `suite-warm.jpg` | World Travel Adventures | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/modern-room-ORRHZ1VULX |
| 1214 | `breakfast-basket.jpg` | Matt Bango | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/breakfast-table-ICNU11Y45B |
| 1217 | `hiker-ridge.jpg` | Ales Krivec | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/girl-woman-LOJD881EX1 |
| 1218 | `tent-view.jpg` | Elliott Chau | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/camping-tent-OCXLY7U3OG |
| 1218 | `tents-valley.jpg` | Dino Reichmuth | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/sunlight-sunny-5SB1IJ2O5M |
| 1220 | `lake-turquoise.jpg` | Aukje Leermakers | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/mountain-lake-5IGV8IZMBT |
| 1222 | `palm-sun.jpg` | Joe deSousa | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/tropical-beach-807SY1FTFT |
| 1223 | `beach-palms.jpg` | Matt Moloney | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/tropical-beach-4ASM8GQGNN |
| 1226 | `hotel-bed-red.jpg` | sarahstierch | CC0 1.0 (Flickr) | https://www.flickr.com/photos/7633518@N08/54786700012 |
| 1226 | `resort-pool.jpg` | World Travel Adventures | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/pool-resort-GFB7BAKJV5 |
| 1228 | `infinity-pool.jpg` | Matt Bango | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/sunset-infinity-HJXKE7B6E9 |
| 1229 | `palms-dusk.jpg` | Joe deSousa | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/tropical-beach-MJT2YTIXHC |
| 1238, 1256 | `concert-confetti.jpg` | Pablo Heimplatz | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/confetti-concert-IHNJQ2HEXD |
| 1238, 1256 | `concert-heart.jpg` | Anthony Delanoix | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/crowd-people-IUJP9OI22I |
| 1240, 1256 | `concert-blue.jpg` | Desi Mendoza | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/band-singer-2BE6B9D920 |
| 1242, 1252 | `guitar-play-purple.jpg` | Suvan Chowdhury | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/electric-guitar-45VQJS6717 |
| 1245 | `concert-stagedive.jpg` | Jesse Darland | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/people-man-191P2Z8N6I |
| 1246 | `concert-glow.jpg` | Yvette de Wit | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/people-party-AWAFB2ZLMS |
| 1247, 1250 | `guitar-hollow.jpg` | Thomas Kelley | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/electric-guitar-SQ2DL1GFQF |
| 1248 | `mic-spot.jpg` | Oscar Keys | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/microphone-performance-D0X50HUEQF |
| 1249 | `mic-pink.jpg` | Suvan Chowdhury | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/mic-microphone-Q0LOIKU7GM |
| 1252, 1259 | `mic-cymbals.jpg` | Vidsplay | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/microphone-drums-N06ELOLAT9 |
| 1256 | `festival-night.jpg` | Matt Bango | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/concert-band-9OE1NIPQTX |
| 1256 | `mic-bokeh.jpg` | Freestocks.org | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/microphone-music-8KQC04JDT0 |
| 1256 | `stage-pedals.jpg` | Freestocks.org | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/music-band-RW2XCG8CY7 |
| 1257 | `records-crate.jpg` | Artificial Photography | CC0 1.0 (StockSnap) | https://stocksnap.io/photo/records-albums-H38BP2XKUK |

The templates of the sixth premium set (numbers 1261 and up: occasions such as weddings, birthdays,
babies, graduations, farewells, conferences and openings) take their new photos from Unsplash under the
same license, and others from
[Openverse](https://openverse.org) under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) or
the [Public Domain Mark](https://creativecommons.org/publicdomain/mark/1.0/), each checked on its source
page. Each of these photos appears in one template only.

| Template | File | Photographer | License | Photo |
|---|---|---|---|---|
| 1261 | `a-ring-hands.jpg` | Samantha Gades | Unsplash License | https://unsplash.com/photos/woman-touch-mans-hand-N1CZNuM_Fd8 |
| 1263 | `a-bouquet-moody.jpg` | Nathan Dumlao | Unsplash License | https://unsplash.com/photos/groom-beside-bride-holding-bouquet-flowers-5BB_atDT4oA |
| 1265 | `a-boho-couple.jpg` | Jonathan Borba | Unsplash License | https://unsplash.com/photos/man-in-white-dress-shirt-holding-brown-flower-bouquet-aC5_EFhq7Fs |
| 1266 | `a-couple-hills-walk.jpg` | Foto Pettine | Unsplash License | https://unsplash.com/photos/a-bride-and-groom-walking-on-a-hill-IfjHaIoAoqE |
| 1267 | `a-veil-beach-bw.jpg` | Hisu lee | Unsplash License | https://unsplash.com/photos/grayscale-shot-of-bride-and-groom-FTW8ADj5igs |
| 1272 | `a-stewartia-plate.jpg` | Mary Vaux Walcott | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=112625480 |
| 1273 | `a-vineyard-terrace.jpg` | Gerda Arendt | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=154066004 |
| 1274 | `a-hands-suit-dress.jpg` | Nathan Dumlao | Unsplash License | https://unsplash.com/photos/man-in-suit-holding-hands-with-woman-in-white-skirt-rGHO4XSF0Qk |
| 1275 | `a-wheat-sunset.jpg` | Erik-Jan Leusink | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61849791 |
| 1277 | `a-still-life-flowers.jpg` | Rijksmuseum | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=83530643 |
| 1278 | `a-hands-sunlit.jpg` | aranprime | Unsplash License | https://unsplash.com/photos/man-and-woman-hands-holding-XRzUf1SGWEI |
| 1279 | `a-veil-kiss-sun.jpg` | Jakob Owens | Unsplash License | https://unsplash.com/photos/woman-in-white-wedding-dress-mLIurLmSRAY |
| 1280 | `a-blue-eyed-plate.jpg` | Mary Vaux Walcott | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=112624311 |
| 1280 | `a-delphinium-plate.jpg` | Mary Vaux Walcott | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=112624785 |
| 1280 | `a-gentian-plate.jpg` | Mary Vaux Walcott | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=112624322 |
| 1283 | `a-dunes-sunset.jpg` | Erik Joling | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/107630a263/ |
| 1284 | `a-lemon-drawing.jpg` | Rijksmuseum | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=146997771 |
| 1285 | `a-barn-misty.jpg` | Fritz Bielmeier | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=62280226 |
| 1288 | `b-bouquet-eucalyptus.jpg` | Karen Cann | Unsplash License | https://unsplash.com/photos/a-large-bouquet-of-flowers-on-a-table-qoEl30StL3A |
| 1291 | `b-table-dusk.jpg` | Brittney Weng | Unsplash License | https://unsplash.com/photos/long-wooden-table-set-for-celebration-1tCM_oBKja0 |
| 1292 | `b-long-table-couple.jpg` | Lachlan Rennie | Unsplash License | https://unsplash.com/photos/a-long-table-with-a-couple-standing-behind-it-rng4Glt1YoY |
| 1297 | `b-sneakers-bw.jpg` | photo-nic.co.uk nic chiro | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61707573 |
| 1299 | `b-coupes-dark.jpg` | Myriam Zilles | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=95147280 |
| 1300 | `b-lemons-table.jpg` | Bruno Ngarukiye | Unsplash License | https://unsplash.com/photos/lemons-and-yellow-flowers-on-a-teal-tablecloth-OhyYlHZhcVs |
| 1302 | `b-bridge-couple.jpg` | Scott Webb | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61646594 |
| 1303 | `b-lake-couple.jpg` | Brian Hartley | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61708042 |
| 1304 | `b-veil-embrace.jpg` | Scott Webb | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61708230 |
| 1305 | `b-flowers-jar.jpg` | Reyes Martínez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/532622cf65/ |
| 1305 | `b-gold-rings-wood.jpg` | Rgaudin | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=30574945 |
| 1305 | `b-pink-long-table.jpg` | pingjarupat | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/256693d10a/ |
| 1305 | `b-place-setting-sprig.jpg` | freestocks.org from Olsztyn, Poland | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=131377866 |
| 1306 | `b-light-tunnel.jpg` | bezils | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/859694919e/ |
| 1308 | `b-elder-bw-dress.jpg` | Godz1 | Unsplash License | https://unsplash.com/photos/elderly-couple-holding-hands-in-garden-i0D2Cuf-7LA |
| 1310 | `b-elder-autumn.jpg` | Jackie Best | Unsplash License | https://unsplash.com/photos/a-man-and-woman-standing-next-to-each-other-in-a-field-ik34RApLqXc |
| 1310 | `b-elder-embrace.jpg` | Hector Reyes | Unsplash License | https://unsplash.com/photos/man-in-white-dress-shirt-hugging-woman-in-white-dress-deRqTSOWY0Y |
| 1313 | `c-macaron-cake.jpg` | priyawurm | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/69963ef014/ |
| 1317 | `c-kids-candles.jpg` | Nathan Dumlao | Unsplash License | https://unsplash.com/photos/boy-and-girl-blowing-candles-As8zq82LBpw |
| 1319 | `c-lantern-lights.jpg` | Shubham Patil | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/408690c327/ |
| 1320 | `c-gold-balloons.jpg` | Manjil Aryal | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/613695b961/ |
| 1321 | `c-disco-tinsel.jpg` | No Revisions | Unsplash License | https://unsplash.com/photos/person-holding-red-and-black-ball-UbujEmVOTXg |
| 1322 | `c-adult-now.jpg` | M. Brauer | Unsplash License | https://unsplash.com/photos/man-in-gray-crew-neck-sweater-cKpgIQ40kL4 |
| 1322 | `c-child-then.jpg` | Annie Spratt | Unsplash License | https://unsplash.com/photos/a-young-boy-blowing-out-the-candles-on-a-birthday-cake-wSJyJxTGJTc |
| 1324 | `c-roses-gerbera.jpg` | wernertrujillo | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4266afb878/ |
| 1325 | `c-senior-cheer.jpg` | Vann | Unsplash License | https://unsplash.com/photos/a-woman-holding-a-stick-j6Z3rbBrw9g |
| 1326 | `c-sweet-table.jpg` | Arjun MJ | Unsplash License | https://unsplash.com/photos/a-table-topped-with-lots-of-cakes-and-cupcakes-UEeiZeKFlks |
| 1327 | `c-candles-glow.jpg` | Hamid Roshaan | Unsplash License | https://unsplash.com/photos/lighted-candles-on-brown-wooden-table-BQrzI0vi9x0 |
| 1329 | `c-glitter-friends.jpg` | sujan khalifa | Unsplash License | https://unsplash.com/photos/time-lapse-photography-of-two-women-splashing-glitters-LO1lToLGGFA |
| 1331 | `c-cake-sparkler.jpg` | Storiès | Unsplash License | https://unsplash.com/photos/cake-with-lit-sparkling-stick-ys8qztLjJyg |
| 1332 | `c-red-balloons.jpg` | Alina Kakshapati | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/55769ad3d8/ |
| 1333 | `c-sparkler-hand.jpg` | Midhun P | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/20166d8a4b/ |
| 1335 | `c-balloon-ceiling.jpg` | Adi Goldstein | Unsplash License | https://unsplash.com/photos/selective-focus-photography-of-assorted-color-balloons-Hli3R6LKibo |
| 1336 | `d-feet-hands.jpg` | Rene Asmussen | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=71608930 |
| 1337 | `d-swaddled-white.jpg` | Garrett Jackson | Unsplash License | https://unsplash.com/photos/woman-in-white-knit-sweater-lying-on-bed-oOnJWBMlb5A |
| 1338 | `d-finger-grip.jpg` | Wayne Evans | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=71608893 |
| 1339 | `d-wrapped-fluffy.jpg` | Liviu Boldis | Unsplash License | https://unsplash.com/photos/a-newborn-baby-wrapped-in-a-white-blanket-FDZNTej8O_g |
| 1342 | `d-belly-babygrow.jpg` | Petr Kratochvil | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=85465307 |
| 1346 | `d-belly-orchard.jpg` | Arteida MjESHTRI | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61775011 |
| 1347 | `d-white-blossom.jpg` | reza shayestehpour | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61653339 |
| 1350 | `d-candle-brass.jpg` | Janko Ferlič | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=62278475 |
| 1351 | `d-church-aisle.jpg` | Annie Spratt | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61734417 |
| 1353 | `d-long-table.jpg` | Annie Spratt | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61804602 |
| 1354 | `d-daisy-vase.jpg` | SnapbyThree MY | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=62109329 |
| 1355 | `d-prayer-candles.jpg` | Igor Ovsyannykov | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61777437 |
| 1356 | `d-notebook-shavings.jpg` | Angelina Litvin | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61802443 |
| 1358 | `d-school-kid.jpg` | mujuonly | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/76167e11b5/ |
| 1359 | `d-pencil-jar.jpg` | Joe Shillington | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61731228 |
| 1362 | `e-caps-dresses.jpg` | Geert Willemarck | Unsplash License | https://unsplash.com/photos/graduates-are-throwing-their-caps-into-the-air-6MfUGB4PB-0 |
| 1363 | `e-hallway-long.jpg` | Shawn Hooper | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/38365088dd/ |
| 1364 | `e-cap-hand-white.jpg` | RUT MIIT | Unsplash License | https://unsplash.com/photos/graduation-cap-held-before-university-building-RpxgkJRqg5I |
| 1366 | `e-cap-toss-sky.jpg` | Caleb Holden | Unsplash License | https://unsplash.com/photos/graduate-tossing-cap-into-sky-IK07skiu2QY |
| 1367 | `e-grads-behind-bw.jpg` | Seljan Salim | Unsplash License | https://unsplash.com/photos/a-couple-of-people-that-are-standing-in-the-street-e5ydZWQOFnY |
| 1367 | `e-lecture-hall-wood.jpg` | Slashme | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=169764303 |
| 1368 | `e-workshop-wood.jpg` | Christoph Braun | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=15054262 |
| 1369 | `e-class-garden.jpg` | Unknown author | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=159282312 |
| 1370 | `e-lockers-blue.jpg` | Erwin Brouwer | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4606711089/ |
| 1373 | `e-class-mounted.jpg` | Rijksmuseum | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=146984637 |
| 1374 | `e-friends-field.jpg` | Joshua Koblin | Unsplash License | https://unsplash.com/photos/two-happy-women-hugging-in-a-grassy-field-oAbvkTcystE |
| 1377 | `e-house-roses.jpg` | Rudolph Buch | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=15532329 |
| 1379 | `e-house-gable-white.jpg` | Rudolph Buch | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=15532333 |
| 1381 | `e-balcony-night.jpg` | Ajith R N | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4796523c8d/ |
| 1382 | `e-boxes-room.jpg` | Vitaly Gariev | Unsplash License | https://unsplash.com/photos/a-couple-of-people-laying-on-a-rug-in-a-room-iP-724D21CY |
| 1383 | `e-keys-hand.jpg` | Jakub Żerdzicki | Unsplash License | https://unsplash.com/photos/hand-holding-house-keys-over-miniature-houses-t0CRdNl_mTg |
| 1385 | `e-door-green.jpg` | Meanwhile In San Diego | Unsplash License | https://unsplash.com/photos/green-door-with-terracotta-roof-and-lush-plants-RDvcnFnnNIs |
| 1386 | `f-grass-path-oak.jpg` | Josh Pollock | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/17654c5df4/ |
| 1388 | `f-hammock-garden.jpg` | Aina Kuleviciute | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/78769d78cb/ |
| 1389 | `f-sea-peach-shore.jpg` | Jahirul Islam | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8916a749b7/ |
| 1391 | `f-wing-clouds.jpg` | Silvia Fernanda Marin Giraldo | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/2376aa6b3d/ |
| 1392 | `f-tulips-kraft.jpg` | Daria Sukhorukova | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61811005 |
| 1394 | `f-garden-table-gingham.jpg` | Oksana Demenko | Unsplash License | https://unsplash.com/photos/pancakes-with-fruit-and-cream-served-outdoors-tDL0gmzpppw |
| 1397 | `f-forest-mist.jpg` | Laura Lefurgey-Smith | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61732914 |
| 1398 | `f-tree-fog-meadow.jpg` | Ted Moravec | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=169114573 |
| 1399 | `f-tulips-white.jpg` | Beni Krausz | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61810087 |
| 1400 | `f-tree-bare-snow.jpg` | Ted Moravec | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=143892774 |
| 1401 | `f-dandelion-dark.jpg` | cbaile19 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6026823ed0/ |
| 1402 | `f-sea-sun-low.jpg` | Vishnu Chandra | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/77369d7f7e/ |
| 1404 | `f-skewers-kettle-garden.jpg` | Z Grills Australia | Unsplash License | https://unsplash.com/photos/sliced-carrots-on-black-round-bowl-s5OO22aGaNQ |
| 1405 | `f-bulb-dusk-trees.jpg` | Carson Arias | Unsplash License | https://unsplash.com/photos/low-angle-photo-of-lighted-lamp-EMB-s2f5c0A |
| 1407 | `f-bulbs-blue-sky.jpg` | Jasper Garratt | Unsplash License | https://unsplash.com/photos/lighted-string-lights-CsQ_YrzcsYQ |
| 1409 | `f-lights-crowd-trees.jpg` | Matthew Buchanan | Unsplash License | https://unsplash.com/photos/people-under-trees-with-string-lights-Xaz9hnAl7qg |
| 1411 | `g-sky-cheers.jpg` | Quan Nguyen | Unsplash License | https://unsplash.com/photos/people-holding-clear-glass-bottles-during-daytime-yDSe7sggb9Q |
| 1413 | `g-hands-toast.jpg` | Klara Kulikova | Unsplash License | https://unsplash.com/photos/person-in-black-pants-holding-brown-glass-bottle-btLfJlj1jbI |
| 1415 | `g-old-corner-shop.jpg` | Spaarnestad | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=129127488 |
| 1416 | `g-gold-scissors.jpg` | Winston Chen | Unsplash License | https://unsplash.com/photos/silver-scissors-on-red-textile-xJEl6NI4OgY |
| 1418 | `g-cafe-arch.jpg` | Sudeep S | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/807640e093/ |
| 1419 | `g-lobby-chairs.jpg` | sunil | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/191670d480/ |
| 1420 | `g-clay-cups.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6006a36cab/ |
| 1421 | `g-tool-cabinet.jpg` | Lukasz Jasinski | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4136662eec/ |
| 1422 | `g-school-bags.jpg` | Saurabh Mention | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/20764bce52/ |
| 1423 | `g-highland-calf.jpg` | Sadie-Michaela Harris | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/73964fb50e/ |
| 1428 | `g-balloons-mono.jpg` | Rich Tabor | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/779628e683/ |
| 1429 | `g-gala-toast-bw.jpg` | Thomas William | Unsplash License | https://unsplash.com/photos/grayscale-photo-of-people-rising-a-drinking-glasses-K8V2NDNJDYo |
| 1430 | `g-ferris-night.jpg` | Shahana | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9765c06893/ |
| 1431 | `g-hall-lights.jpg` | Al Elmes | Unsplash License | https://unsplash.com/photos/people-raising-wine-glass-in-selective-focus-photography-ULHxWq8reao |
| 1433 | `g-chandelier-ceiling.jpg` | Mohammed Kateregga | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/2446ad122a/ |
| 1434 | `g-runners.jpg` | Miguel A Amutio | Unsplash License | https://unsplash.com/photos/a-group-of-people-running-in-an-urban-marathon-QyhWAiNPIX8 |
| 1436 | `h-stage-screen.jpg` | Topher | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6586469417/ |
| 1437 | `h-audience-back.jpg` | Kevin Gonzalez | Unsplash License | https://unsplash.com/photos/audience-watching-speaker-on-bright-screen--NXNaE9lu6w |
| 1439 | `h-speaker-white-shirt.jpg` | Diego Suarez | Unsplash License | https://unsplash.com/photos/smiling-man-in-white-shirt-with-arms-crossed-VkdH0Eemwqs |
| 1442 | `h-hall-rows.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/429678e16c/ |
| 1443 | `h-auditorium-curve.jpg` | Jakub Pawelec | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/43645e3739/ |
| 1444 | `h-audience-laugh.jpg` | wes lewis | Unsplash License | https://unsplash.com/photos/diverse-group-at-professional-seminar-zt6OxRORM2g |
| 1445 | `h-speaker-white-blouse.jpg` | Joecalih | Unsplash License | https://unsplash.com/photos/a-smiling-woman-in-a-white-shirt-and-black-skirt-zte_MS0BT04 |
| 1447 | `h-lamp-drops.jpg` | Abishkaar Chettri | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/58368de359/ |
| 1448 | `h-glass-hall.jpg` | Lesekreis | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=38192859 |
| 1449 | `h-lamp-wire.jpg` | Mohammed Kateregga | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6796ad226c/ |
| 1451 | `h-fair-stage.jpg` | Tyler Witkin | Unsplash License | https://unsplash.com/photos/a-crowd-of-people-sitting-in-front-of-a-stage-ojiceL6CWRQ |
| 1451 | `h-fair-talk.jpg` | Antenna | Unsplash License | https://unsplash.com/photos/people-sitting-on-chair-ohNCIiKVT1g |
| 1451 | `h-lamp-trio.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5376aa996b/ |
| 1452 | `h-laptop-above.jpg` | Minal Agarwal | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/27464819a1/ |
| 1453 | `h-host-glasses.jpg` | Vitaly Gariev | Unsplash License | https://unsplash.com/photos/woman-with-glasses-wearing-a-white-shirt-N9HrmdEH_js |
| 1455 | `h-headphones.jpg` | Topher | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4656879089/ |
| 1456 | `h-mic-live.jpg` | Kane Reinholdtsen | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61689997 |
| 1457 | `h-sticky-wall.jpg` | Vitaly Gariev | Unsplash License | https://unsplash.com/photos/team-brainstorming-ideas-on-a-glass-wall-with-sticky-notes-2kHqlCwj35E |

The templates of the seventh premium set (numbers 1461 and up: invitations, certificates and thank-you
notes) take their new photos from Unsplash under the
same license, and others from
[Openverse](https://openverse.org) under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) or
the [Public Domain Mark](https://creativecommons.org/publicdomain/mark/1.0/), each checked on its source
page. Each of these photos appears in one template only.

| Template | File | Photographer | License | Photo |
|---|---|---|---|---|
| 1462 | `p3a-wine-vault.jpg` | Rita Robles Loaiza | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/44069fad5d/ |
| 1463 | `p3a-breakfast-spread.jpg` | Samana Budhathoki | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3566a532e6/ |
| 1464 | `p3a-chef-board.jpg` | Roberto Vazquez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/42267aba73/ |
| 1466 | `p3a-cheese-slate.jpg` | Aliona Gumeniuk | Unsplash License | https://unsplash.com/photos/sliced-cheese-on-black-plate-beside-wine-glass-jeAjT87nbjM |
| 1467 | `p3a-picnic.jpg` | Kyrie Isaac | Unsplash License | https://unsplash.com/photos/a-picnic-blanket-with-food-and-drinks-on-it-8GLhNBMa7OA |
| 1475 | `p3a-tagliatelle.jpg` | ChrisEdwardsCE | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7276329e1a/ |
| 1476 | `p3a-dessert-plate.jpg` | KafleG | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9676616084/ |
| 1479 | `p3a-brick-bistro.jpg` | Bijay Kumal | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/74069319ca/ |
| 1480 | `p3a-candle-cheese.jpg` | olimpia campean | Unsplash License | https://unsplash.com/photos/a-wooden-cutting-board-topped-with-lots-of-cheese-okRmz12kVVc |
| 1483 | `p3a-semolina-cake.jpg` | brianzajac | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/776639b86b/ |
| 1484 | `p3a-glass-kitchen.jpg` | Olesja Debrova | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/321690fcea/ |
| 1485 | `p3a-carrots-board.jpg` | Roy Tanck | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/950657f3cf/ |
| 1486 | `p3b-crackle-vase.jpg` | Uttkrista Chhetri | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/81869c7eca/ |
| 1486 | `p3b-gypsophila-vase.jpg` | Tilak Bahadur Karki | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4016a0c06d/ |
| 1486 | `p3b-ring-vase.jpg` | Carlos Moreno | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6766ade860/ |
| 1487 | `p3b-book-stack.jpg` | Francisco Mora | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/436ae93293/ |
| 1488 | `p3b-red-curtain.jpg` | Rob Laughter | Unsplash License | https://unsplash.com/photos/red-theater-curtain-WW1jsInXgwM |
| 1489 | `p3b-globe-courtyard.jpg` | Fatima | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/175677e462/ |
| 1491 | `p3b-violin-dark.jpg` | The Metropolitan Museum of Art | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=57858428 |
| 1493 | `p3b-studio-mic.jpg` | rafabendo | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=75147043 |
| 1501 | `p3b-red-seats.jpg` | fatma jarghon | Unsplash License | https://unsplash.com/photos/a-row-of-red-seats-in-a-theater-8ELU74vnhPg |
| 1502 | `p3b-paint-box.jpg` | Daderot | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=30169481 |
| 1503 | `p3b-lilac-peony.jpg` | Jebulon | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=14883344 |
| 1504 | `p3b-hall-applause.jpg` | Sean Lee | Unsplash License | https://unsplash.com/photos/people-standing-on-stage-with-lights-turned-on-during-nighttime-eOYjTbizxBo |
| 1508 | `p3b-ribbed-vases.jpg` | Manjil Aryal | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7786a0c299/ |
| 1510 | `p3b-lantern-terrace.jpg` | Sagar Pansuriya | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/906686175a/ |
| 1510 | `p3b-merci-bouquet.jpg` | Olesja Debrova | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/78169383cd/ |
| 1510 | `p3b-piano-keys.jpg` | Leonardus Nugraha | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1826309b9c/ |
| 1511 | `p3c-bubbles-trees.jpg` | Andrew Keymaster | Unsplash License | https://unsplash.com/photos/green-and-white-bubbles-during-daytime-3vf0fBw15HY |
| 1514 | `p3c-block-tower.jpg` | Tilak Bahadur Karki | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9856a13251/ |
| 1514 | `p3c-paint-palette.jpg` | Tawhid Sadman | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/38769d268d/ |
| 1514 | `p3c-pinwheel.jpg` | Rashed Hossain | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/42667b2e32/ |
| 1520 | `p3c-open-book.jpg` | Mabel Amber | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=69852475 |
| 1521 | `p3c-hopscotch.jpg` | Juan Pablo Martinez Gamboa | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/806a72a850/ |
| 1523 | `p3c-block-tower-tall.jpg` | Prabhat Aryal | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/41167ef733/ |
| 1524 | `p3c-microscope.jpg` | Acagastya | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=39763002 |
| 1526 | `p3c-single-bubble.jpg` | Braedon McLeod | Unsplash License | https://unsplash.com/photos/a-close-up-of-a-soap-bubble-with-trees-in-the-background-zjq0I3XupiI |
| 1527 | `p3c-colored-paper.jpg` | Hendrik Luehrsen | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/31161bc9f4/ |
| 1530 | `p3c-latte.jpg` | Chevanon Photography | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=99398997 |
| 1532 | `p3c-brass-keys.jpg` | Anonimski | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=29956650 |
| 1533 | `p3c-yellow-boots.jpg` | Danielle Zarcaro | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/296685f5c5/ |
| 1535 | `p3c-daisies.jpg` | Daragang Nagueña | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=150938658 |
| 1537 | `p3d-floodlight-mast.jpg` | Skg29 | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=94260361 |
| 1538 | `p3d-tennis-ball.jpg` | Miscellaneous contributor | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=69353855 |
| 1540 | `p3d-misty-rowboats.jpg` | Mario Ho | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=62168084 |
| 1541 | `p3d-training-cone.jpg` | mdburnette | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7262032e68/ |
| 1543 | `p3d-beach-volley-nets.jpg` | Wikideas1 | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=55213057 |
| 1544 | `p3d-lake-steamer.jpg` | Stephen Crowley | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61754052 |
| 1547 | `p3d-degas-horse-rider.jpg` | Edgar Degas | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=77166546 |
| 1548 | `p3d-running-track.jpg` | Mikepascoe | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=176714947 |
| 1553 | `p3d-stadium-dusk.jpg` | Samdiamond12345 | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=175463972 |
| 1554 | `p3d-fans-silhouette.jpg` | Steven Collomb-Clerc | Unsplash License | https://unsplash.com/photos/a-crowd-of-people-watching-a-soccer-game-URMjG3N9C6w |
| 1559 | `p3d-pool-lanes.jpg` | Shane Eckert | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8366e9fe42/ |
| 1560 | `p3d-tug-of-war.jpg` | L E X commons | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=31874862 |
| 1561 | `p3e-toast-glasses.jpg` | David von Diemar | Unsplash License | https://unsplash.com/photos/a-row-of-wine-glasses-sitting-on-top-of-a-table-GraEtZd6VVk |
| 1562 | `p3e-dusk-roofs.jpg` | Pablo Jimenez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6166a23581/ |
| 1563 | `p3e-sparkler-party.jpg` | Myriam Zilles | Unsplash License | https://unsplash.com/photos/yellow-fireworks-in-the-sky-during-nighttime-L3FwT4qMeT0 |
| 1564 | `p3e-bulbs-sky.jpg` | Tawhid Sadman | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/890691748b/ |
| 1566 | `p3e-croissant-plate.jpg` | Reyes Martínez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/48622cf2ae/ |
| 1567 | `p3e-hands-wood.jpg` | Samuel Cruz | Unsplash License | https://unsplash.com/photos/a-man-working-on-a-piece-of-wood-o8C5SxNCGaw |
| 1569 | `p3e-light-walkway.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/109675adfb/ |
| 1574 | `p3e-chisels.jpg` | Dominik Scythe | Unsplash License | https://unsplash.com/photos/hand-tools-on-top-of-table-v8vz-Roj8zo |
| 1578 | `p3e-glitter-flute.jpg` | Anastasiia Rozumna | Unsplash License | https://unsplash.com/photos/gold-glitter-PgP9L5CWI38 |
| 1580 | `p3e-pallets.jpg` | W.carter | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=59740890 |
| 1584 | `p3e-latte-pour.jpg` | Kim Sanso | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=70214602 |
| 1585 | `p3e-pink-toast.jpg` | Shamblen Studios | Unsplash License | https://unsplash.com/photos/person-holding-clear-martini-glass-lJt-3NUFng4 |
| 1587 | `p3f-wrench-wall.jpg` | Jennifer Bourn | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/395634db9b/ |
| 1590 | `p3f-carousel.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/52767d2e10/ |
| 1591 | `p3f-book-shelf.jpg` | ChrisEdwardsCE | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1906322013/ |
| 1592 | `p3f-park-cleanup.jpg` | Vitaly Gariev | Unsplash License | https://unsplash.com/photos/young-woman-smiling-while-cleaning-forest-with-volunteers-QhYYE7-VI2k |
| 1593 | `p3f-wall-painting.jpg` | Amélie Aronson | Unsplash License | https://unsplash.com/photos/a-woman-paints-a-wall-smiling-at-the-camera-sh-pZunoprQ |
| 1594 | `p3f-coffee-table.jpg` | shreyadhakal | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9366a1af98/ |
| 1600 | `p3f-dog-window.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/394665d863/ |
| 1602 | `p3f-honey-bee.jpg` | werkform | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/116662e097/ |
| 1603 | `p3f-baby-hand.jpg` | Diana Polekhina | Unsplash License | https://unsplash.com/photos/persons-hand-on-top-of-blue-textile-ICVr6RnYpGg |
| 1605 | `p3f-soup-bowl.jpg` | KafleG | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/110685c7de/ |
| 1607 | `p3f-visiting-service.jpg` | Centre for Ageing Better | Unsplash License | https://unsplash.com/photos/a-woman-talking-to-another-woman-in-a-hospital-hallway-PuCtm8SOqLo |
| 1608 | `p3f-red-hydrant.jpg` | Moses Cursor Ssebunya | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1956ab0039/ |
| 1614 | `p3g-dog-meadow.jpg` | Tilak Bahadur Karki | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4046a1f0f5/ |
| 1614 | `p3g-tabby-sitting.jpg` | Ricardo Ulate Alpizar | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6406ae14ba/ |
| 1615 | `p3g-open-road.jpg` | Alexandra | Unsplash License | https://unsplash.com/photos/paved-road-through-rolling-golden-fields-xb-mKN8jRaM |
| 1617 | `p3g-moka-pot.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5826356f84/ |
| 1620 | `p3g-piano-hall.jpg` | Martin Sauter | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/79261dd47f/ |
| 1621 | `p3g-picnic-trees.jpg` | esteban0912 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4586a09000/ |
| 1622 | `p3g-lake-jetty.jpg` | Elsa Tapia | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7636a21749/ |
| 1622 | `p3g-lake-trees.jpg` | Dr Maureen Wright | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/84866d9c61/ |
| 1622 | `p3g-marshmallow-fire.jpg` | mdburnette | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/52261edfa7/ |
| 1625 | `p3g-bell-tent.jpg` | Sadie-Michaela Harris | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/826652a7cd/ |
| 1627 | `p3g-family-sunset.jpg` | ollyfeldman | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3516841559/ |
| 1628 | `p3g-oma-hug.jpg` | Vitaly Gariev | Unsplash License | https://unsplash.com/photos/grandmother-and-granddaughter-smiling-in-the-kitchen-JKAVK_oMM_s |
| 1632 | `p3g-baby-feet.jpg` | Shahana | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/79765bf821/ |
| 1634 | `p3g-garden-room-table.jpg` | Da Chakrapan | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5263ef2c3c/ |
| 1635 | `p3g-friends-sunset.jpg` | NEERAJ K | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/20969ef2e1/ |
| 1636 | `p3h-library-stacks.jpg` | LingLass | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=153694365 |
| 1637 | `p3h-chandelier.jpg` | Uttkrista Chhetri | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/226975ffc4/ |
| 1639 | `p3h-velvet-curtain.jpg` | Rick Barrett (Ambitious Studio) | Unsplash License | https://unsplash.com/photos/a-red-curtain-with-a-black-background-AwsdyjRm-kw |
| 1640 | `p3h-botanical-sprig.jpg` | Mary Vaux Walcott | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=112645457 |
| 1641 | `p3h-gala-tables.jpg` | Katie Puzatova | Unsplash License | https://unsplash.com/photos/a-beautifully-set-table-with-candles-and-flowers-G4tIbJ7wi0Q |
| 1643 | `p3h-festsaal.jpg` | Marco Del Torchio 95 | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=147015413 |
| 1650 | `p3h-goldsmith-engraving.jpg` | Rijksmuseum | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=84759992 |
| 1655 | `p3h-concert-hall.jpg` | Radek Grzybowski | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61692619 |
| 1657 | `p3h-chandelier-ring.jpg` | Uttkrista Chhetri | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5469760559/ |
| 1659 | `p3h-bouquet-print.jpg` | Louis Charles Ruotte | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=77877004 |

The templates of the eighth premium set (numbers 1661 and up: marketing and retail, shops and online shops,
products and packaging, sales and video) take their new photos from Unsplash under the same license, and others
from the WordPress Photo Directory and Wikimedia Commons under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), each checked on its source page. Each of these
photos appears in one template only.

| Template | File | Photographer | License | Photo |
|---|---|---|---|---|
| 1661 | `p4a-old-books.jpg` | Clem Onojeghuo | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=58867737 |
| 1662 | `p4a-gerbera-bouquet.jpg` | Tawhid Sadman | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/2369638fcc/ |
| 1663 | `p4a-wire-glasses.jpg` | Mehul Dabgar | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4876ad09c1/ |
| 1664 | `p4a-tool-wall.jpg` | camera obscura | Unsplash License | https://unsplash.com/photos/workshop-wall-with-tools-and-workbench-v-LAxH7JSzI |
| 1665 | `p4a-rainbow-stacker.jpg` | ev0llution | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/117667f492/ |
| 1669 | `p4a-bolga-baskets.jpg` | Jennifer Bourn | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/84962ac9f6/ |
| 1669 | `p4a-green-basket.jpg` | Arjun Gurung | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3976a2b81d/ |
| 1670 | `p4a-enamel-skillet.jpg` | Jesse Kojo Kuntoh | Unsplash License | https://unsplash.com/photos/blue-speckled-enamel-frying-pan-tyW5qcTjyk8 |
| 1674 | `p4a-rose-carnation.jpg` | dumanag | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4896a6029d/ |
| 1676 | `p4a-bike-hands.jpg` | Bohdan Kadun | Unsplash License | https://unsplash.com/photos/a-close-up-of-a-person-working-on-a-bike-d284XSho6gU |
| 1677 | `p4a-pencils-pink.jpg` | Artsy Crafty | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=171235010 |
| 1679 | `p4a-kitten-tray.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/21761b9297/ |
| 1680 | `p4a-sunglasses-rock.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9216841492/ |
| 1683 | `p4a-knife.jpg` | Alex Nikolov | Unsplash License | https://unsplash.com/photos/chef-knife-on-wooden-cutting-board-h7JKX_ei0T0 |
| 1684 | `p4a-cocoa-hands.jpg` | Pablo Merchán Montes | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=125511705 |
| 1685 | `p4a-knit-stitch.jpg` | Kawan856 | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=186841553 |
| 1686 | `p4b-glaze-bowls.jpg` | khloe arledge | Unsplash License | https://unsplash.com/photos/assorted-bowls-on-brown-surface-ypi0l7vP0Vw |
| 1687 | `p4b-cushions-shelf.jpg` | Silvana Alejandra Tejera | Unsplash License | https://unsplash.com/photos/a-row-of-pillows-sitting-on-top-of-a-wooden-shelf-sZwukhL9ySo |
| 1687 | `p4b-fringe-throw.jpg` | Mary Borysova | Unsplash License | https://unsplash.com/photos/white-textile-on-brown-wooden-table-I1SVn76PB2I |
| 1687 | `p4b-linen-bedding.jpg` | Giulia Bertelli | Unsplash License | https://unsplash.com/photos/a-dried-plant-sitting-on-top-of-a-bed-TUSQKH2PKqo |
| 1689 | `p4b-spiral-notebook.jpg` | soycelycruz | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/2664712340/ |
| 1691 | `p4b-snake-plant.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/358687d150/ |
| 1693 | `p4b-bike-chainring.jpg` | Roberto Vazquez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/57067aa425/ |
| 1694 | `p4b-boardwalk-moor.jpg` | Leonhard Lenz | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=144428735 |
| 1699 | `p4b-pine-trail.jpg` | Angelle Marie | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4406657948/ |
| 1700 | `p4b-spice-bowls.jpg` | Merve Sehirli Nasir | Unsplash License | https://unsplash.com/photos/assorted-spices-in-clear-glass-containers-dSbUXPQ8Sm8 |
| 1701 | `p4b-dracaena-desk.jpg` | anogh | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/339663c6dd/ |
| 1705 | `p4b-green-tableware.jpg` | Toa Heftiba | Unsplash License | https://unsplash.com/photos/green-ceramic-mug-on-green-ceramic-saucer-yN33yGmulWE |
| 1705 | `p4b-vase-shelf.jpg` | Chloe Bolton | Unsplash License | https://unsplash.com/photos/ceramic-vases-on-wooden-surface-R0qthXq3jec |
| 1705 | `p4b-wheel-bowl.jpg` | Monika Bienert | Unsplash License | https://unsplash.com/photos/a-person-making-a-bowl-on-a-pottery-wheel-EETgT0lmAiQ |
| 1707 | `p4b-chihuahua-knit.jpg` | Danylo Harmatiy | Unsplash License | https://unsplash.com/photos/a-small-dog-wearing-a-sweater-on-a-sidewalk-BLNHWpPG3HU |
| 1708 | `p4b-pendant-lamp.jpg` | poudelaman4 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6496a17feb/ |
| 1709 | `p4b-tea-cup-terracotta.jpg` | Olga Gleckler | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/56362fcf20/ |
| 1710 | `p4b-knit-baby-bag.jpg` | Mx. Granger | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=153896926 |
| 1713 | `p4c-serum.jpg` | Alia Hasan | Unsplash License | https://unsplash.com/photos/a-bottle-of-perfume-sitting-on-top-of-a-table-cDGxPQLVmzo |
| 1717 | `p4c-vineyard.jpg` | Jo Leonhardt | Unsplash License | https://unsplash.com/photos/green-trees-on-green-grass-field-during-daytime-qbKXOQ42z0k |
| 1720 | `p4c-bath.jpg` | Mailchimp | Unsplash License | https://unsplash.com/photos/cosmetic-ingredients-and-tools-arranged-on-an-orange-surface-XKNiI-alPyM |
| 1721 | `p4c-handcream.jpg` | Towfiqu barbhuiya | Unsplash License | https://unsplash.com/photos/red-tomato-on-white-ceramic-plate-vuctv0AnlwY |
| 1722 | `p4c-studio-cup.jpg` | Alina Kakshapati | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5836a0b368/ |
| 1723 | `p4c-dog.jpg` | Sandy Andrade | Unsplash License | https://unsplash.com/photos/a-small-white-dog-wrapped-in-a-towel-SpAdugxTZVQ |
| 1724 | `p4c-lipbalm.jpg` | Carolyn Delacorte | Unsplash License | https://unsplash.com/photos/purple-and-black-round-fruit-A0MJtXJpjV8 |
| 1725 | `p4c-lavender-dusk.jpg` | Alvaro Gómez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/28861f1b03/ |
| 1726 | `p4c-candle.jpg` | Rebecca Peterson-Hall | Unsplash License | https://unsplash.com/photos/lighted-candles-aN-zGYlxiCI |
| 1727 | `p4c-yarn-skeins.jpg` | Topher | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/222680e1f2/ |
| 1730 | `p4c-beer-glass.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/250679fab0/ |
| 1731 | `p4c-tea-field.jpg` | Saifullah Nakih | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/156a36225b/ |
| 1733 | `p4c-gin.jpg` | Jos Velasco | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/27769f109d/ |
| 1734 | `p4c-wax.jpg` | Kati Hoehl | Unsplash License | https://unsplash.com/photos/person-holding-silver-spoon-on-white-ceramic-teacup-EmViSe3ivZM |
| 1735 | `p4c-soap.jpg` | Brooke Lark | Unsplash License | https://unsplash.com/photos/green-vegetable-beside-ceramic-bowl-kXQ3J7_2fpc |
| 1738 | `p4d-veg-crates.jpg` | Ashley Winkler | Unsplash License | https://unsplash.com/photos/different-vegetables-on-display-and-women-standing-near-vegetable-cz4rC-IRfxw |
| 1739 | `p4d-coffee-beans-pile.jpg` | Evan-Amos | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=16894154 |
| 1741 | `p4d-market-asparagus-apples.jpg` | Shelley Pauls | Unsplash License | https://unsplash.com/photos/green-asparagus-beside-apples-during-daytime-G7WdvR8rDPg |
| 1743 | `p4d-cheese-wheels-stone.jpg` | Alexander Maasch tiefenscharf | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=62054126 |
| 1744 | `p4d-tomahawk-grill.jpg` | Flo2323 | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=94114002 |
| 1745 | `p4d-olive-oil-cruet.jpg` | Roberta Sorge robertina | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=62280912 |
| 1746 | `p4d-pasta-machine.jpg` | Jorge Zapata | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61665711 |
| 1748 | `p4d-choc-strawberries.jpg` | Popo le Chien | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=32900748 |
| 1749 | `p4d-antipasti.jpg` | Geoffrey Moffett | Unsplash License | https://unsplash.com/photos/a-cheese-board-olives-bread-and-wine-are-present-Zbb9MiYDZz8 |
| 1752 | `p4d-carrots-beets-stall.jpg` | Bovia & Co. Photography | Unsplash License | https://unsplash.com/photos/a-bunch-of-carrots-and-other-vegetables-on-a-table-dIlK7zN4M6I |
| 1753 | `p4d-radish-carrots-dark.jpg` | Tolga Ahmetler | Unsplash License | https://unsplash.com/photos/red-round-fruits-on-brown-wooden-table-HqbptzjszGs |
| 1754 | `p4d-jam-jar-spoon.jpg` | Nutrition, Food Safety & Health | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=100903277 |
| 1756 | `p4d-spice-market-sacks.jpg` | Christophe Schindler | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=98969795 |
| 1757 | `p4d-honey-clementine.jpg` | Roberta Sorge | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61660904 |
| 1758 | `p4d-coffee-beans-close.jpg` | Mx. Granger | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=90435771 |
| 1761 | `p4e-oak-surface.jpg` | Topher | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/517634dde9/ |
| 1763 | `p4e-wall-sockets.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/572679bd8b/ |
| 1764 | `p4e-lawn-ground.jpg` | Faisal Ahammad | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1986acd559/ |
| 1765 | `p4e-clean-kitchen.jpg` | Yam B Chhetri | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/286819bc67/ |
| 1767 | `p4e-frost-tire.jpg` | developerjustin | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3406372462/ |
| 1768 | `p4e-slate-frost.jpg` | vatoyiit | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/2964060092/ |
| 1769 | `p4e-azulejo-green.jpg` | bruxonama | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/52162f6297/ |
| 1769 | `p4e-bathtub-dark.jpg` | Michael Burridge | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/379622a369/ |
| 1770 | `p4e-spotlight-wall.jpg` | Alina Kakshapati | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/23868d2232/ |
| 1772 | `p4e-hand-cream.jpg` | Birgith Roosipuu | Unsplash License | https://unsplash.com/photos/a-tube-of-cream-sitting-on-top-of-a-white-plate-4uN0JxJGRQE |
| 1774 | `p4e-open-window.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3468fa5519/ |
| 1775 | `p4e-fluffy-dog.jpg` | Saurabh Mention | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/30565e3816/ |
| 1777 | `p4e-carpenter-plane.jpg` | Minh Đức | Unsplash License | https://unsplash.com/photos/carpenter-working-on-wood-with-tools-in-workshop-lQIUbkn6jj4 |
| 1778 | `p4e-paint-roller.jpg` | Anup Neupane | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8756a21a02/ |
| 1782 | `p4e-joinery-workshop.jpg` | Adam Patterson | Unsplash License | https://unsplash.com/photos/brown-wooden-table-with-white-printer-papers-v13x0qU4afA |
| 1783 | `p4e-brake-disc.jpg` | Stephen Dumba | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/34869495e5/ |
| 1785 | `p4e-thread-wheel.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3796a775c6/ |
| 1786 | `p4f-blazer-colour-wall.jpg` | Vitaly Gariev | Unsplash License | https://unsplash.com/photos/man-in-blazer-in-modern-workspace-AJZk71b8CqM |
| 1788 | `p4f-smiling-desk-man.jpg` | Francis Odeyemi | Unsplash License | https://unsplash.com/photos/a-man-sitting-at-a-desk-with-a-laptop-u1QJm4o7cXk |
| 1789 | `p4f-two-colleagues-laptop.jpg` | Vitaly Gariev | Unsplash License | https://unsplash.com/photos/two-colleagues-collaborating-on-a-project-at-a-laptop-tRvuRPE8cr4 |
| 1791 | `p4f-standing-desk-night.jpg` | Puneet Kaul | Unsplash License | https://unsplash.com/photos/a-man-works-at-a-desk-with-headphones-vr6-o_1u0QY |
| 1792 | `p4f-plant-corner.jpg` | Alina Kakshapati | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/2346a53b34/ |
| 1794 | `p4f-concrete-desk-laptop.jpg` | Mina Rad | Unsplash License | https://unsplash.com/photos/a-man-sitting-at-a-table-using-a-laptop-computer-eR3W3BouGL4 |
| 1796 | `p4f-design-table-top.jpg` | Vitaly Gariev | Unsplash License | https://unsplash.com/photos/people-collaborating-in-creative-workspace-TnoFfF45eeA |
| 1797 | `p4f-headphones-learner.jpg` | Vitaly Gariev | Unsplash License | https://unsplash.com/photos/young-woman-wearing-headphones-using-laptop-at-desk-4JFBqeP3VRQ |
| 1799 | `p4f-headphones-desk-woman.jpg` | Vitaly Gariev | Unsplash License | https://unsplash.com/photos/young-woman-wearing-headphones-works-on-laptop-at-desk-LKr1vVCKBLc |
| 1800 | `p4f-orange-cowork.jpg` | Croissant | Unsplash License | https://unsplash.com/photos/man-and-woman-using-laptop-on-table-oUKiDSdTTyg |
| 1802 | `p4f-sticky-brainstorm.jpg` | Vitaly Gariev | Unsplash License | https://unsplash.com/photos/team-brainstorms-using-sticky-notes-on-glass-wall-n7tKiugbzaM |
| 1803 | `p4f-headphones-man-desk.jpg` | Vitaly Gariev | Unsplash License | https://unsplash.com/photos/man-wearing-headphones-works-on-laptop-at-desk-qOHFI6Nb4Uk |
| 1804 | `p4f-headset-support.jpg` | Vitaly Gariev | Unsplash License | https://unsplash.com/photos/woman-typing-on-laptop-in-workspace-mNcK6DZIrNo |
| 1808 | `p4f-curly-laptop-smile.jpg` | Vitaly Gariev | Unsplash License | https://unsplash.com/photos/woman-working-on-a-laptop-at-a-desk-F1unDIA5fkY |
| 1812 | `p4g-yellow-armchair.jpg` | Kam Idris | Unsplash License | https://unsplash.com/photos/brown-wooden-framed-yellow-padded-chair-_HqHX3LBN18 |
| 1813 | `p4g-rainbow-carrots.jpg` | Mary Jane Duford | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/491654d9c6/ |
| 1814 | `p4g-hand-tools.jpg` | Igor Ovsyannykov | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=62126370 |
| 1815 | `p4g-red-roses.jpg` | Manjil Aryal | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6706a07f3e/ |
| 1819 | `p4g-white-bike.jpg` | Natasza Remesz | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61734878 |
| 1820 | `p4g-pendant-lamps.jpg` | Vishnu Chandra | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/15469f6fd0/ |
| 1822 | `p4g-green-towels.jpg` | Tomwsulcer | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=32161259 |
| 1823 | `p4g-bakeware.jpg` | Manjil Aryal | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5926990110/ |
| 1824 | `p4g-sofa-hall.jpg` | Prydumano Design | Unsplash License | https://unsplash.com/photos/a-modern-living-room-with-a-large-window-6ybDmGNE2Yg |
| 1827 | `p4g-long-kitchen.jpg` | Jason Briscoe | Unsplash License | https://unsplash.com/photos/white-wooden-kitchen-island-and-cupboard-cabinets-near-glass-panel-door-AQl-J19ocWE |
| 1828 | `p4g-bedroom.jpg` | Mark Solarski | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61824326 |
| 1829 | `p4g-glowing-tent.jpg` | mdburnette | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9616205897/ |
| 1830 | `p4g-pool-loungers.jpg` | mdburnette | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/562622432b/ |
| 1836 | `p4h-lens-lake.jpg` | Paul Skorupskas | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61876708 |
| 1837 | `p4h-pan-meadow.jpg` | appealdahal | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7876a26595/ |
| 1838 | `p4h-old-vise.jpg` | Muhammad Ateeb | Unsplash License | https://unsplash.com/photos/a-close-up-of-a-metal-object-with-a-blurry-background-RQzREfCmnHs |
| 1840 | `p4h-chisel-box.jpg` | Gary Tou | Unsplash License | https://unsplash.com/photos/brown-wooden-handle-on-brown-wooden-box-FayJoPgTUOs |
| 1841 | `p4h-mic-tip.jpg` | vatoyiit | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/22965c09f8/ |
| 1844 | `p4h-seedling-pots.jpg` | Daniel Hjalmarsson | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61819612 |
| 1845 | `p4h-bike-brake.jpg` | Alexandra Dech | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61737413 |
| 1845 | `p4h-bike-cassette.jpg` | Wayne Bishop | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61737020 |
| 1845 | `p4h-handlebar-chrome.jpg` | Heng Chiu | Unsplash License | https://unsplash.com/photos/chrome-bicycle-handlebar-with-raindrops-ml71Wh_xhH4 |
| 1845 | `p4h-bike-spokes.jpg` | Pietro De Grandi | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61734816 |
| 1846 | `p4h-yarn-cakes.jpg` | Topher | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/82769094aa/ |
| 1847 | `p4h-ceramic-bottles.jpg` | Jessica Ruscello | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=62084632 |
| 1848 | `p4h-paper-flower.jpg` | shirishpoudel07 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/50568b9410/ |
| 1850 | `p4h-brush-cup.jpg` | Alex Mihis | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61778512 |
| 1850 | `p4h-potter-wheel.jpg` | Jared Sluyter | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=62214199 |
| 1851 | `p4h-podcast-room.jpg` | KafleG | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/535651d347/ |
| 1854 | `p4h-camera-rig.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/514678666a/ |
| 1855 | `p4h-roaster-drum.jpg` | bo smith | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=61712859 |
| 1860 | `p4h-bread-oven.jpg` | Clark Young | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/w/index.php?curid=62280658 |

The templates of the ninth premium set (numbers 1861 and up: learning, clubs, hobbies, technology
and everyday life) take their new photos from Unsplash under the same license, and others from the
[WordPress Photo Directory](https://wordpress.org/photos/) and
[Wikimedia Commons](https://commons.wikimedia.org) under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) or
the [Public Domain Mark](https://creativecommons.org/publicdomain/mark/1.0/), each checked on its source
page. Each of these photos appears in one template only.

| Template | File | Photographer | License | Photo |
|---|---|---|---|---|
| 1866 | `p5a-bee-milkweed.jpg` | Michelle Frechette | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/14866895fe/ |
| 1866 | `p5a-bee-yellow-rose.jpg` | werkform | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/887666576b/ |
| 1866 | `p5a-honeycomb-bees.jpg` | mooyai | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/87665e976f/ |
| 1869 | `p5a-forest-alley.jpg` | Md. Ahsanur Rahaman | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6396b05bfa/ |
| 1870 | `p5a-chard-sunset.jpg` | Luis Méndez Alejo | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6296291465/ |
| 1870 | `p5a-seedling-pots.jpg` | Manjil Aryal | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7046a202b3/ |
| 1870 | `p5a-seedlings-soil.jpg` | Diganta Sarkar | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/156abcfede/ |
| 1871 | `p5a-library-beanbag.jpg` | Duane Loux | Unsplash License | https://unsplash.com/photos/a-black-bean-bag-on-a-wood-floor-in-front-of-a-bookcase-Fn3xGr4vkF4 |
| 1872 | `p5a-leaf-in-stream.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/26668d23cc/ |
| 1872 | `p5a-mountain-stream.jpg` | sserrano2005 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3206b09203/ |
| 1873 | `p5a-fruit-bowl-mix.jpg` | Varsha Singh | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/44665e9a51/ |
| 1875 | `p5a-girls-reading.jpg` | DOKYUNG KIM | Unsplash License | https://unsplash.com/photos/two-young-girls-reading-books-on-stairs-veMg_RoRty8 |
| 1876 | `p5a-classroom-light.jpg` | Faisal Sarker | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/665645fadc/ |
| 1876 | `p5a-classroom-mural.jpg` | gabrielloayza | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6596a6a584/ |
| 1877 | `p5a-orange-slide.jpg` | Nikul Valani | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/72868b293f/ |
| 1881 | `p5a-pencils-radial.jpg` | Orianna Radomile | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/28769c130d/ |
| 1882 | `p5a-reading-nook-teal.jpg` | Michael Schmid | Unsplash License | https://unsplash.com/photos/red-textile-on-blue-and-white-bed-linen-E8WB3y_0WO0 |
| 1882 | `p5a-window-seat-corner.jpg` | Bradley Andrews | Unsplash License | https://unsplash.com/photos/sunlit-playroom-corner-with-toy-shelf-ecqdIW6OaDg |
| 1885 | `p5a-swings-colors.jpg` | jalvarado2715 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/97769e5ada/ |
| 1887 | `p5b-homework-help.jpg` | Vitaly Gariev | Unsplash License | https://unsplash.com/photos/woman-helps-girl-with-homework-at-desk-RX2fFAu0ZIM |
| 1888 | `p5b-asolo-lane.jpg` | Swetha B Chandran | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7346ab4014/ |
| 1888 | `p5b-espresso-wood.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/16065c3b54/ |
| 1889 | `p5b-stone-classroom.jpg` | sweekar7 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9106978ad3/ |
| 1890 | `p5b-keyboard-note.jpg` | Rashed Hossain | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8116a1d3f1/ |
| 1892 | `p5b-tailor-scissors.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/95867eadaa/ |
| 1893 | `p5b-bellows-camera.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/911665fabb/ |
| 1897 | `p5b-milky-trees.jpg` | Jeff Golenski | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/92361d465c/ |
| 1898 | `p5b-bee-blossom.jpg` | Mutebi Ivan Junior | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6876af58bb/ |
| 1902 | `p5b-study-topdown.jpg` | Alexis Brown | Unsplash License | https://unsplash.com/photos/people-reading-and-writing-at-table-omeaHbEFlN4 |
| 1903 | `p5b-lecture-hall.jpg` | mdburnette | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/89165b92cf/ |
| 1904 | `p5b-book-stacks.jpg` | Nahuai Badiola | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/85761efbc4/ |
| 1908 | `p5b-night-laptop.jpg` | Карина Низаметдинова | Unsplash License | https://unsplash.com/photos/a-person-sitting-in-front-of-a-laptop-computer-TtAHLsnbz3o |
| 1909 | `p5b-shelf-aisle.jpg` | Shifat Jaman | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/76768f70bd/ |
| 1910 | `p5b-glacier-wall.jpg` | Diana Brenes | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1326b0e602/ |
| 1911 | `p5c-pitch-dusk.jpg` | Alejandro Cader | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/94668acb7d/ |
| 1917 | `p5c-volleyball-sand.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/559688c942/ |
| 1920 | `p5c-stadium-seats.jpg` | Mohammed Kateregga | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/92169d220a/ |
| 1921 | `p5c-goal-mountains.jpg` | annezazu | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/646520a279/ |
| 1924 | `p5c-indoor-pool.jpg` | Julian Andres Alvarado Alfaro | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6696b176d7/ |
| 1926 | `p5c-steeple-track.jpg` | Tilak Bahadur Karki | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8516a219d8/ |
| 1928 | `p5c-quad-dawn.jpg` | TudorTulok | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Fluidesign_Quad_Rowing_Team_At_Dawn.jpg |
| 1929 | `p5c-hoop-blue-sky.jpg` | mdburnette | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/2426205890/ |
| 1930 | `p5c-yellow-whistle.jpg` | appealdahal | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8896a239d2/ |
| 1931 | `p5c-beach-goal.jpg` | Vishnu Chandra | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7096aaebe3/ |
| 1933 | `p5c-forest-road.jpg` | David Fallas | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6906a624ce/ |
| 1934 | `p5c-keeper-net.jpg` | Dan Gold | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Goalkeeper_through_the_soccer_goal_net_(Unsplash).jpg |
| 1937 | `p5d-hands-songbook.jpg` | Manuel Luikenga | Unsplash License | https://unsplash.com/photos/hands-holding-an-open-songbook-with-musical-notation-FWpBXKOy6qo |
| 1937 | `p5d-red-songbook.jpg` | David Beale | Unsplash License | https://unsplash.com/photos/person-holding-opened-song-book-rU4kvQKjG2o |
| 1939 | `p5d-euphonium-light.jpg` | Supportstorm | Public Domain Mark (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Euphonium_portrait.JPG |
| 1940 | `p5d-copper-horn.jpg` | CupcakePerson13 | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:French_horn_blue_background.jpg |
| 1940 | `p5d-silver-euphonium.jpg` | NetherlandishYankee at English Wikipedia | Public Domain Mark (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Euphonium1.JPG |
| 1940 | `p5d-slide-trumpet.jpg` | The Metropolitan Museum of Art | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Slide_Trumpet_in_E_MET_DP-12679-095.jpg |
| 1941 | `p5d-stationery-desk.jpg` | onikart | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/57467d1217/ |
| 1942 | `p5d-playground-tower.jpg` | 渡邉厚夫(たいちょ渡邉) | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/38869abdaa/ |
| 1943 | `p5d-blue-classroom.jpg` | gabrielloayza | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8676a6e6e5/ |
| 1945 | `p5d-garden-shears.jpg` | Midhun P | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/41466c42f4/ |
| 1945 | `p5d-wheelbarrow-flowers.jpg` | Topher | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/67461f9886/ |
| 1950 | `p5d-alpine-sunset.jpg` | Alen M. | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/2336a912f1/ |
| 1952 | `p5d-tabby-wall.jpg` | Monica Vargas | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9736b17473/ |
| 1953 | `p5d-bonfire-night.jpg` | Utsav Singh Rathour | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1016aacbed/ |
| 1954 | `p5d-calm-lake.jpg` | Corinne Ulrich | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8446a4b77c/ |
| 1956 | `p5d-book-cupboard.jpg` | nitman43 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/11465c999b/ |
| 1958 | `p5d-bench-stone-wall.jpg` | Mohammed Kateregga | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7926a26a4d/ |
| 1958 | `p5d-park-tree-gold.jpg` | Ivan Ottinger | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4636556284/ |
| 1961 | `p5e-harbor-masts.jpg` | Olesja Debrova | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/92468f7962/ |
| 1962 | `p5e-alpine-reflection.jpg` | Sakin Shrestha | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/2206a2acc0/ |
| 1962 | `p5e-fog-hills.jpg` | Asun Adá | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/55968e7db0/ |
| 1962 | `p5e-fog-tree.jpg` | gnude | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9516ac831c/ |
| 1962 | `p5e-misty-mountains.jpg` | Brandon Zhang | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/60690de04d/ |
| 1964 | `p5e-bike-wall.jpg` | Farhan Srambiyan | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/18563fce2c/ |
| 1964 | `p5e-canal-bikes.jpg` | Mitika Kulshreshtha | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/519648cb1a/ |
| 1964 | `p5e-ivy-house-bike.jpg` | katiejrichards | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/347684162b/ |
| 1965 | `p5e-macrame-shelf.jpg` | ra_g_an | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/78066a8d58/ |
| 1969 | `p5e-purple-chili.jpg` | Raúl Castro Acuña | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8976b14fb6/ |
| 1971 | `p5e-kale-droplets.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6836849070/ |
| 1972 | `p5e-autumn-trail-peak.jpg` | annezazu | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/929651c727/ |
| 1974 | `p5e-autumn-path.jpg` | annezazu | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/238651c72f/ |
| 1974 | `p5e-ridge-hikers.jpg` | Sebastian Quesada Ocampo | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/92569e6f67/ |
| 1976 | `p5e-lake-pier-sunset.jpg` | Timi Wahalahti | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/38262d9a05/ |
| 1977 | `p5e-model-railway.jpg` | Napets007 | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Model_Layout_at_supertrain.jpg |
| 1978 | `p5e-rc-planes-field.jpg` | Simon Johansson | Public Domain Mark (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Modellflygplan.jpg |
| 1982 | `p5e-book-pages-flutter.jpg` | Piyush Tekwani | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/843646b4ac/ |
| 1985 | `p5e-bird-bare-branch.jpg` | Brandon Zhang | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4556af5964/ |
| 1990 | `p5f-ethernet-tangle.jpg` | Raysonho @ Open Grid Scheduler / Grid Engine | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:EthernetSwitch.jpg |
| 1991 | `p5f-campfire-dark.jpg` | jose3001 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/756ae39ccb/ |
| 1991 | `p5f-hiker-fog-forest.jpg` | annezazu | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8416a9f5b3/ |
| 1992 | `p5f-capacitor-board.jpg` | Ajith R N | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/98654cf682/ |
| 1996 | `p5f-talk-audience.jpg` | Guste Cibulskyte | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/42468ae307/ |
| 1997 | `p5f-speaker-blue-shirt.jpg` | Christina @ wocintechchat.com M | Unsplash License | https://unsplash.com/photos/smiling-woman-wearing-blue-shirt-sitting-beside-table-wKtu9VLr5JM |
| 1998 | `p5f-dev-green-shirt.jpg` | Samuel Raita | Unsplash License | https://unsplash.com/photos/man-wearing-green-crew-neck-top-and-eyeglasses-with-black-frames-looking-at-side-RiDxDgHg7pw |
| 1998 | `p5f-empty-stage-mic.jpg` | Topher | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6306469410/ |
| 1999 | `p5f-laptop-green-code.jpg` | SACHINRAJ CP | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/73365c4fba/ |
| 2004 | `p5f-commuter-sunset.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/91267d7109/ |
| 2004 | `p5f-station-clock.jpg` | Tawhid Sadman | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/80691747c3/ |
| 2005 | `p5f-server-rack.jpg` | Scott McKeown | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6396305fdf/ |
| 2010 | `p5f-dark-monitors-typing.jpg` | Esten Erbol | Unsplash License | https://unsplash.com/photos/man-typing-on-keyboard-in-front-of-multiple-computer-monitors-Nm_hDwuVtcw |
| 2011 | `p5g-cal-apr-blossom.jpg` | genepine | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/97869d3bb1/ |
| 2011 | `p5g-cal-aug-sunflowers.jpg` | Roberto Vázquez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4066796961/ |
| 2011 | `p5g-cal-dec-larches.jpg` | Charmi Jethva | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/86265f80f4/ |
| 2011 | `p5g-cal-feb-hoarfrost.jpg` | Jefferson Córdoba H | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6086afb937/ |
| 2011 | `p5g-cal-jan-snowpath.jpg` | Carole Olinger | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/108642d392/ |
| 2011 | `p5g-cal-jul-driftwood.jpg` | Raúl Castro Acuña | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5606b16660/ |
| 2011 | `p5g-cal-jun-meadow.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/726632647a/ |
| 2011 | `p5g-cal-mar-plum.jpg` | Lisa Risager | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9306437b0e/ |
| 2011 | `p5g-cal-may-vetch.jpg` | Yukinobu Asakawa | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/60166cd830/ |
| 2011 | `p5g-cal-nov-beechpath.jpg` | Rámon van Raaij | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/44266169f4/ |
| 2011 | `p5g-cal-oct-mushrooms.jpg` | Sam Alderson | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/81667110d9/ |
| 2011 | `p5g-cal-sep-vineyard.jpg` | Mark Howells-Mead | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7316388c87/ |
| 2032 | `p5g-blue-dunes.jpg` | WP Sunshine | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/86864e964c/ |
| 2033 | `p5g-handwritten-notes.jpg` | David Chandra Purnama | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/632620a981/ |
| 2034 | `p5g-latte-tray.jpg` | Alina Kakshapati | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4856abf5d4/ |
| 2036 | `p5h-sunset-horizon.jpg` | Kajal Gohel | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/360640f20d/ |
| 2038 | `p5h-wall-fern.jpg` | jussanchezr | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3296afb57f/ |
| 2038 | `p5h-wall-lilac.jpg` | yessicamg | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9996a657f1/ |
| 2038 | `p5h-wall-maple.jpg` | 渡邉厚夫(たいちょ渡邉) | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1896b11730/ |
| 2039 | `p5h-ice-cracks.jpg` | Roy Tanck | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/897639db28/ |
| 2042 | `p5h-rain-drops.jpg` | Indira Rodríguez Guzmán | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6696aeaa87/ |
| 2044 | `p5h-mut-trail.jpg` | Uttkrista Chhetri | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9246a49194/ |
| 2045 | `p5h-wild-bouquet.jpg` | Tilak Bahadur Karki | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3386a26aee/ |
| 2046 | `p5h-sb-blackberries.jpg` | Sadie-Michaela Harris | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/34368b1183/ |
| 2046 | `p5h-sb-chairs.jpg` | Tommaso G. Scibilia | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/826a5f3659/ |
| 2046 | `p5h-sb-drinks.jpg` | Alina Kakshapati | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6756a2051a/ |
| 2046 | `p5h-sb-harbor.jpg` | Alejandro Cader | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/61468acb9a/ |
| 2046 | `p5h-sb-waves.jpg` | Nahomi Monserrat Clark Varela | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/14469e56f1/ |
| 2046 | `p5h-sb-white-beach.jpg` | mujuonly | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/33969819f3/ |
| 2047 | `p5h-yr-birthday-cake.jpg` | Anushila Basnet | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6236b10f15/ |
| 2047 | `p5h-yr-cherry.jpg` | Aaron Jorbin | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1476434466/ |
| 2047 | `p5h-yr-orange-oak.jpg` | Configify | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/186a0d00d3/ |
| 2047 | `p5h-yr-piping.jpg` | Reyes Martínez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/326622f2f3/ |
| 2047 | `p5h-yr-snow-tree.jpg` | Jefferson Córdoba H | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1026b086a9/ |
| 2047 | `p5h-yr-white-dahlia.jpg` | Raúl Castro Acuña | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7636b15b63/ |
| 2048 | `p5h-pol-chai-cheers.jpg` | Tilak Bahadur Karki | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1876a13133/ |
| 2048 | `p5h-pol-firepit-dusk.jpg` | LeifQ | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3816496031/ |
| 2048 | `p5h-pol-heart-hands.jpg` | Alina Kakshapati | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1966a16b6f/ |
| 2048 | `p5h-pol-jetty-dogs.jpg` | FabiolaOdio | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5576af3b8a/ |
| 2048 | `p5h-pol-leaf-lane.jpg` | Isabella Nottaro Sánchez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7876aa9131/ |
| 2048 | `p5h-pol-marshmallow.jpg` | iruiz90693 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/776adafbc6/ |
| 2049 | `p5h-fam-beach-silhouette.jpg` | Santu Chakraborty | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1206b1af3c/ |
| 2049 | `p5h-fam-cookie-stars.jpg` | nelehirsch | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8966258717/ |
| 2049 | `p5h-fam-dog-blanket.jpg` | brodiex1926 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7606af7ad7/ |
| 2049 | `p5h-fam-squash-pergola.jpg` | Raúl Castro Acuña | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4556b10a92/ |
| 2050 | `p5h-recipe-carrot-cake.jpg` | Mariel Altamirano Castillo | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/226b0989c2/ |
| 2051 | `p5h-recipes-flour-eggs.jpg` | ams67 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/964672a81e/ |
| 2060 | `p5h-orchard-path.jpg` | Rabin Bhandari | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/31766239d8/ |

The templates of the tenth premium set (numbers 2061 and up: YouTube thumbnails) take their new
photos from Unsplash under the same license, and others from the WordPress Photo Directory and Wikimedia Commons under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) or the
[Public Domain Mark](https://creativecommons.org/publicdomain/mark/1.0/), each checked on its source
page (none taken from Pixabay, StockSnap or Foodiesfeed). Each of these photos appears in one template only.

| Template | File | Photographer | License | Photo |
|---|---|---|---|---|
| 2061 | `p6a-flatlay-gadgets.jpg` | Nur Nobi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/14568e4010/ |
| 2062 | `p6a-headphones-render.jpg` | Vijay Verma | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Headphone-dynamic-color.png |
| 2062 | `p6a-inear-wired.jpg` | Ajith R N | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1564e38414/ |
| 2065 | `p6a-cables-street.jpg` | Jakub Hałun | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:20090510_Shanghai_Jiangxi_road_wires.jpg |
| 2066 | `p6a-desk-sunlight.jpg` | abhilashph | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/17467bbfa4/ |
| 2067 | `p6a-keyboard-top.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/365663b592/ |
| 2067 | `p6a-keyboard-wood.jpg` | Shamayel | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7263ccd59f/ |
| 2067 | `p6a-keycaps-pink.jpg` | Arief Burhanuddin | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/47169e5969/ |
| 2068 | `p6a-drone-sky.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/664677d10c/ |
| 2069 | `p6a-cassette-clear.jpg` | DiscoA340 | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Compact_Cassette_Endless_Tape_Loop.jpg |
| 2069 | `p6a-radio-yellow.jpg` | Daderot | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Radio_receiver,_transistor,_AGA,_1960s,_TeM48048_-_Tekniska_museet_-_Stockholm,_Sweden_-_DSC01588.JPG |
| 2069 | `p6a-tv-orange.jpg` | Voyefex11 | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Enjoy_antique_television.jpg |
| 2071 | `p6a-face-surprised.jpg` | Vitaly Gariev | Unsplash License | https://unsplash.com/photos/woman-with-surprised-expression-against-dark-background-30t6t9-XDh8 |
| 2072 | `p6a-face-scream.jpg` | Alexander Krivitskiy | Unsplash License | https://unsplash.com/photos/mans-face-IcSS8FLHux4 |
| 2074 | `p6a-printer-pink.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/52765e8385/ |
| 2078 | `p6a-vr-headset.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/762677c44a/ |
| 2079 | `p6a-bulb-glow.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3106a3ed8a/ |
| 2079 | `p6a-speaker-blue.jpg` | Faisal Ahammad | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/11769cfad4/ |
| 2079 | `p6a-thermostat.jpg` | 247homerescue | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:247_Home_Rescue_radiator_thermostat.jpg |
| 2080 | `p6a-laptop-topdown.jpg` | Corinne Kutz | Unsplash License | https://unsplash.com/photos/person-using-laptop-computer-beside-aloe-vera-tMI2_-r5Nfo |
| 2081 | `p6a-phone-blossom.jpg` | kanchanchauhan1984 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7136654270/ |
| 2084 | `p6a-phone-hand.jpg` | Sakin Shrestha | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/2086a2ac94/ |
| 2086 | `p6b-meal-prep.jpg` | Ella Olsson | Unsplash License | https://unsplash.com/photos/meal-prep-containers-with-healthy-food-lMcRyBx4G50 |
| 2087 | `p6b-penne-plate.jpg` | Virendra Kumar Yadav | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/57267c3f7d/ |
| 2089 | `p6b-spaetzle-press.jpg` | Brücke-Osteuropa | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Sp%C3%A4tzlepresse.JPG |
| 2090 | `p6b-unicorn-cake.jpg` | krzhck | Unsplash License | https://unsplash.com/photos/unicorn-cake-with-rainbow-and-clouds-decoration-WcokS4vi2HQ |
| 2091 | `p6b-spice-flasks.jpg` | Tawhid Sadman | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/13269db995/ |
| 2092 | `p6b-oven-dish.jpg` | Valereee | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Sushi_bake,_uncooked.jpg |
| 2093 | `p6b-dumplings.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3826aa2d99/ |
| 2093 | `p6b-falafel.jpg` | Guste Cibulskyte | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1496a21709/ |
| 2093 | `p6b-tacos-blue.jpg` | Alina Kakshapati | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7406ae982c/ |
| 2094 | `p6b-vegan-bowl.jpg` | Andy Li | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Tasty_Buddha_Bowl_with_Falafel_-_Dyke_Road_Park_Cafe_2025-05-09.jpg |
| 2097 | `p6b-gherkins.jpg` | Daderot | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Cornichons_-_Massachusetts.jpg |
| 2097 | `p6b-kimchi.jpg` | Daderot | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Kimchi_-_Massachusetts.jpg |
| 2097 | `p6b-kombucha.jpg` | Shisma | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Kombucha_brewing.jpeg |
| 2098 | `p6b-oat-bowl.jpg` | Josh Pollock | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/2386205c4c/ |
| 2099 | `p6b-cake-reaction.jpg` | Sincerely Media | Unsplash License | https://unsplash.com/photos/woman-in-gray-sweater-holding-white-and-pink-cake-8W6IlpFpDw0 |
| 2100 | `p6b-fine-dessert.jpg` | Keilyn Mariela Zamora Espinoza | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5436b0d820/ |
| 2100 | `p6b-home-dessert.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/235679f0af/ |
| 2101 | `p6b-steak-sliced.jpg` | Christopher Ramos | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4116a910b7/ |
| 2102 | `p6b-jam-pour.jpg` | Alabama Extension | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Ladling_Jam_into_Jars.jpg |
| 2103 | `p6b-mocktail-lavender.jpg` | Guste Cibulskyte | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8516a216ef/ |
| 2103 | `p6b-mocktail-melon.jpg` | Varun Dubey | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/17665c4f64/ |
| 2103 | `p6b-mocktail-peach.jpg` | Guste Cibulskyte | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3106a2172d/ |
| 2104 | `p6b-swan-pie.jpg` | Olivhill | Public Domain Mark (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Neues_Salzburgisches_Kochbuch,_1719,_Kupferstiche_zu_den_Pasteten,_Page_17.jpg |
| 2110 | `p6b-potato-salad.jpg` | Gerda Arendt | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Picknick_on_trail_along_Emsbach,_near_Gnadenthal,_potato-cucumber_salad.jpg |
| 2110 | `p6b-rouladen.jpg` | Brücke-Osteuropa | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:S%C3%A4chsische_Rinderroulade.JPG |
| 2110 | `p6b-strudel.jpg` | Brücke-Osteuropa | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:S%C3%A4chsischer_Apfelstrudel.JPG |
| 2111 | `p6c-rv-lounge.jpg` | Topher | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5065b7c6ef/ |
| 2111 | `p6c-van-abandoned.jpg` | Midhun P | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5746ac7829/ |
| 2112 | `p6c-hut-meadow.jpg` | Val Vesa | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/31865e55f6/ |
| 2112 | `p6c-hut-snow.jpg` | estefanibarrantes | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/61369e4662/ |
| 2112 | `p6c-ridge-clouds.jpg` | Jos Velasco | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7716528963/ |
| 2114 | `p6c-lisbon-tram.jpg` | Marco Almeida | Webdados | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/164630c8cd/ |
| 2115 | `p6c-train-window.jpg` | Marcos Cernadas Valiño | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/876aa82eaf/ |
| 2116 | `p6c-camp-tents.jpg` | jose3001 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3006ae8d55/ |
| 2117 | `p6c-peaks-mirror.jpg` | shirishpoudel07 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3446a25857/ |
| 2118 | `p6c-isle-bay.jpg` | Keily Nuñez Chaves | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3236afbb5b/ |
| 2118 | `p6c-isle-beach.jpg` | Jessica Brenes | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4356af20d6/ |
| 2118 | `p6c-isle-cave.jpg` | alexandrachacaltana2303 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7956b072be/ |
| 2118 | `p6c-sea-volcano.jpg` | emilycortes | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4676a6c0b6/ |
| 2120 | `p6c-bike-dock.jpg` | Shernna Lauriend Corrales Cárdenas | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/33369d687c/ |
| 2120 | `p6c-bike-loose.jpg` | Sharankrishna VP | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/79565a12d6/ |
| 2120 | `p6c-bike-rusty.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/83867da823/ |
| 2124 | `p6c-rust-hood.jpg` | Jennifer Bourn | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/89061ef28f/ |
| 2125 | `p6c-car-foam.jpg` | Nik | Unsplash License | https://unsplash.com/photos/a-man-washing-a-car-with-a-sponge-phP5Qa0CauQ |
| 2125 | `p6c-car-wax.jpg` | Zac Nielson | Unsplash License | https://unsplash.com/photos/a-man-waxing-a-car-in-a-garage-CsZjHjFN3N8 |
| 2126 | `p6c-camper-desert.jpg` | Evan Mullins | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/42262b3227/ |
| 2126 | `p6c-camper-trees.jpg` | Ita Pronk | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5996674584/ |
| 2126 | `p6c-van-dusk.jpg` | Zoltan Tasi zoltan_ | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Hipster_life_(Unsplash).jpg |
| 2127 | `p6c-snow-ridge.jpg` | Hamidreza Moghaddam | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9486b1a974/ |
| 2128 | `p6c-pack-green.jpg` | Manjil Aryal | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/76468c59b5/ |
| 2130 | `p6c-bike-river.jpg` | Muhibul Haque | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/39568b0849/ |
| 2130 | `p6c-canoe-tunnel.jpg` | Sanzida Tasnim | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/101664edc3/ |
| 2130 | `p6c-hiker-lake.jpg` | Sakin Shrestha | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4586a11bf2/ |
| 2131 | `p6c-sleeper-bunks.jpg` | Olegushka | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Sleeper_BDZ6080_20100817.jpg |
| 2133 | `p6c-moto-pov.jpg` | ashimkarki | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3086ad0651/ |
| 2135 | `p6c-lake-canoe.jpg` | Michelle Frechette | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/52368efc6d/ |
| 2136 | `p6d-pushup-sunroom.jpg` | Rahul Gupta | Unsplash License | https://unsplash.com/photos/man-doing-push-ups-in-a-sunlit-living-room-2rZ4nhCdQNc |
| 2137 | `p6d-wall-legraise.jpg` | Vitaly Gariev | Unsplash License | https://unsplash.com/photos/man-practicing-yoga-on-a-mat-in-a-colorful-room-ZoYJwbavlhk |
| 2137 | `p6d-wall-lunge.jpg` | Vitaly Gariev | Unsplash License | https://unsplash.com/photos/man-doing-yoga-on-mat-in-colorful-room-buhGtSUhm9w |
| 2137 | `p6d-wall-tree.jpg` | Vitaly Gariev | Unsplash License | https://unsplash.com/photos/woman-practicing-yoga-tree-pose-in-living-room-lAL7ORvJEIc |
| 2143 | `p6d-dumbbell-rack.jpg` | Ser Amantio di Nicolao | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Colorful_barbells_on_a_shelf.jpg |
| 2144 | `p6d-mascara-compact.jpg` | www.Pixel.la Free Stock Photos | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Fashion-girl-makeup-paint-1_(24243982101).jpg |
| 2144 | `p6d-palette-mirror.jpg` | freestocks.org freestocks | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Makeup_brushes_and_eyeshadows_(Unsplash).jpg |
| 2144 | `p6d-powder-pearls.jpg` | www.Pixel.la Free Stock Photos | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Fashion-girl-makeup-paint_(23699376263).jpg |
| 2146 | `p6d-braid-flowers.jpg` | Alvin Mahmudov alvinmahmudov | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:06_(Unsplash).jpg |
| 2147 | `p6d-closet-full.jpg` | Aavindraa | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Boy_closet.jpg |
| 2147 | `p6d-rack-minimal.jpg` | kaorock72 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/618627f347/ |
| 2148 | `p6d-knit-rack.jpg` | Jonayed (woo-hc) | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/66674e97a2/ |
| 2148 | `p6d-thrift-dresses.jpg` | Grahamlikethecracker | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Dress_racks_in_Modify_Thrift_Store.png |
| 2148 | `p6d-thrift-poncho.jpg` | Eli DeFaria elidefaria | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Thrift_Store_Outfit_(Unsplash).jpg |
| 2149 | `p6d-denim-flat.jpg` | NikosLikomitros | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Jean_jacket.jpg |
| 2152 | `p6d-canvas-shoes.jpg` | viznuchandra | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/85865bfce3/ |
| 2155 | `p6d-barbell-squat.jpg` | Binyamin Mellish | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Man_lifting_a_heavy_barbell.jpg |
| 2155 | `p6d-track-stand.jpg` | Tilak Bahadur Karki | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/2016a219e2/ |
| 2156 | `p6d-smile-red-top.jpg` | Michael Dam michaeldam | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Happy_daughter_(Unsplash).jpg |
| 2157 | `p6d-sweat-face.jpg` | Sander Sammy | Unsplash License | https://unsplash.com/photos/man-in-black-crew-neck-t-shirt-holding-black-dumbbell-7vABBrkzzlk |
| 2158 | `p6d-sneakers-moss.jpg` | shirishpoudel07 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/50068d67f2/ |
| 2159 | `p6d-gym-corner.jpg` | Topher | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/79649227c6/ |
| 2160 | `p6d-red-lip-brush.jpg` | Alejandra Higareda malvestida | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Alejandra_Higareda_2017_(Unsplash).jpg |
| 2161 | `p6e-guitar-balcony.jpg` | Manjil Aryal | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5116a112f5/ |
| 2166 | `p6e-record-crate.jpg` | Mr Cup / Fabien Barral iammrcup | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Vinyl_collection_at_a_record_store_(Unsplash).jpg |
| 2167 | `p6e-mic-bokeh.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/775642d393/ |
| 2169 | `p6e-uke-hands.jpg` | Aaron Burden aaronburden | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Aaron_Burden_2017-05-23_(Unsplash_LTcOau0yEGc).jpg |
| 2169 | `p6e-uke-solo.jpg` | Pharos | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Ukulele_MET_DP218831.jpg |
| 2169 | `p6e-uke-window.jpg` | René Hourdry | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Guitares_en_vitrines.jpg |
| 2170 | `p6e-frame-arch.jpg` | olgakuligina | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/37469aea6e/ |
| 2170 | `p6e-lights-arch.jpg` | Michelle Frechette | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/84763a3258/ |
| 2170 | `p6e-reflect-tower.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4996b17e42/ |
| 2170 | `p6e-silhouette-net.jpg` | Jose Varghese | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4066b1869a/ |
| 2171 | `p6e-dice-gems.jpg` | Mshuang2 | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Board_game_pieces.jpg |
| 2175 | `p6e-setup-desk.jpg` | Jack B | Unsplash License | https://unsplash.com/photos/black-flat-screen-computer-monitor-turned-on-near-black-computer-keyboard-B10AxHKLvnQ |
| 2176 | `p6e-guitar-strings.jpg` | Josh Pollock | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/461ff33f15/ |
| 2176 | `p6e-piano-keys.jpg` | Jennifer Bourn | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/488623ab1d/ |
| 2177 | `p6e-sketch-eyes.jpg` | Midhun P | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/46365b91c7/ |
| 2177 | `p6e-sketch-house.jpg` | Topher | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4566860382/ |
| 2177 | `p6e-sketch-parrot.jpg` | Rijksmuseum | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Kop_van_een_papegaai_met_kuif,_RP-T-1983-61-46.jpg |
| 2178 | `p6e-wc-cliff.jpg` | Barbara Bodichon | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Barbara_Bodichon_-_Sketchbook_-_B1991.23.2(10)_-_Yale_Center_for_British_Art.jpg |
| 2180 | `p6e-clay-wheel.jpg` | Jared Sluyter jaredsluyter | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Making_pottery_(Unsplash).jpg |
| 2180 | `p6e-face-curls.jpg` | Look Studio | Unsplash License | https://unsplash.com/photos/a-woman-with-curly-red-hair-is-making-a-surprised-face-jD1cgkoeRDw |
| 2181 | `p6e-guitar-fancy.jpg` | Yam B Chhetri | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/796695b7fe/ |
| 2181 | `p6e-guitar-plain.jpg` | Crish | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/2206620e6a/ |
| 2183 | `p6e-violin-glow.jpg` | Dan Gold danielcgold | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Dusty_violin_(Unsplash).jpg |
| 2183 | `p6e-violin-stool.jpg` | Santeri Levas | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Jean_Sibeliuksen_viulu_(2).jpeg |
| 2184 | `p6e-turntable-teal.jpg` | Lee Campbell leecampbell | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Playing_a_new_vinyl_(Unsplash).jpg |
| 2185 | `p6e-guitar-studio.jpg` | RadicalHarmony | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:David_Grier_playing_a_session_at_Stargel_Studios,_April_2_2024.jpg |
| 2187 | `p6f-piggy-red.jpg` | appealdahal | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/612692cdc3/ |
| 2189 | `p6f-cat-sleep.jpg` | Monica Vargas | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3186b17587/ |
| 2189 | `p6f-dog-lying.jpg` | brodiex1926 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1886af91bb/ |
| 2189 | `p6f-horse-stable.jpg` | monicasolorzanosa | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/886add545c/ |
| 2191 | `p6f-hourglass.jpg` | Rashed Hossain | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6786a1d3ef/ |
| 2191 | `p6f-library-hall.jpg` | Natcha Boonroj | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/880693d181/ |
| 2191 | `p6f-pencils-row.jpg` | Milan Ivanović | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/444642d6d1/ |
| 2192 | `p6f-bike-mint.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6766ab68f5/ |
| 2192 | `p6f-chalk-math.jpg` | Roman Mager roman_lazygeek | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Formulas_on_an_old_blackboard_(Unsplash).jpg |
| 2192 | `p6f-market-stall.jpg` | Satyam Vishwakarma (Satya) | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/21365ae769/ |
| 2194 | `p6f-man-pointing.jpg` | Maiye Jeremiah | Unsplash License | https://unsplash.com/photos/a-man-in-a-white-shirt-pointing-at-something-Gh0PV7_-10g |
| 2196 | `p6f-wall-clock.jpg` | davlopez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7886a83da7/ |
| 2197 | `p6f-garage-stripes.jpg` | mdburnette | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/84464392c2/ |
| 2198 | `p6f-candle-glass.jpg` | Carlos Moreno | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/2406ae01df/ |
| 2199 | `p6f-man-skeptic.jpg` | Maxim Mogilevskiy | Unsplash License | https://unsplash.com/photos/a-man-with-a-surprised-expression-dVif7pnBU6I |
| 2202 | `p6f-sunrise-lake.jpg` | Hoàng Kiếm | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4656a8c7e2/ |
| 2204 | `p6f-hand-agenda.jpg` | soycelycruz | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4756694517/ |
| 2205 | `p6f-coffee-receipts.jpg` | Carli Jean Miller | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:StBalmainCoffee(byCarliJeen).jpg |
| 2205 | `p6f-coins-pile.jpg` | Javier Casares | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/14463f8aa9/ |
| 2205 | `p6f-veg-dark.jpg` | Roberto Mora | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/96ad646f33/ |
| 2206 | `p6f-latte-top.jpg` | Alina Kakshapati | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8906a10393/ |
| 2208 | `p6f-mic-hand.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8456505dd5/ |
| 2210 | `p6f-apartments.jpg` | Iker Santos Insua | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1986a8c7c3/ |
| 2210 | `p6f-house-tiles.jpg` | camicalvo | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4676b0b576/ |
| 2211 | `p6g-cat-blanket.jpg` | karodel | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/606a217e6b/ |
| 2212 | `p6g-coffee-rail.jpg` | Bibek KC | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9806a11d36/ |
| 2212 | `p6g-desk-mug.jpg` | WPKitchen | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/30969fb05f/ |
| 2212 | `p6g-evening-candles.jpg` | Indira Biswas | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/396a86ef8f/ |
| 2213 | `p6g-market-crates.jpg` | Kevin Kovadia | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/191671cd1f/ |
| 2217 | `p6g-kids-bikes.jpg` | Jeffrey Paul | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/555675771b/ |
| 2217 | `p6g-sneaker-circle.jpg` | Manjil Aryal | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7376a1167e/ |
| 2217 | `p6g-toy-shovel.jpg` | Bruce A | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/19061de19f/ |
| 2217 | `p6g-toy-truck.jpg` | Balu B | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/2056596f50/ |
| 2218 | `p6g-empty-room.jpg` | Christian Michelides | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Kinderzimmer_Villa_Tugendhat.JPG |
| 2218 | `p6g-kidsroom-after.jpg` | Shoham Avisrur | Unsplash License | https://unsplash.com/photos/cozy-childs-bedroom-with-bed-and-desk-iSO22I2l5uc |
| 2222 | `p6g-kitten-basket.jpg` | Orianna Radomile | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/17669bbe9c/ |
| 2222 | `p6g-puppy-sun.jpg` | SUHAS SUTAR | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/130678619d/ |
| 2222 | `p6g-rabbits-towel.jpg` | Jaed Mosharraf | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/138628e39a/ |
| 2223 | `p6g-cat-box.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/423661525a/ |
| 2224 | `p6g-dog-sit.jpg` | Justin Alvarado | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3046afa0b5/ |
| 2225 | `p6g-aquarium.jpg` | Swetha B Chandran | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5906ac4aa4/ |
| 2226 | `p6g-rabbit-grass.jpg` | mdburnette | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8506202c5b/ |
| 2228 | `p6g-balcony-flowers.jpg` | megutierrez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/86069dfc9f/ |
| 2229 | `p6g-found-cabinet.jpg` | Faisal Ahammad | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/49068b71f5/ |
| 2230 | `p6g-bath-tiles.jpg` | Darryl | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/90461e1cbd/ |
| 2232 | `p6g-tomato-basket.jpg` | Mayank Yadav | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9406640752/ |
| 2232 | `p6g-tomato-flower.jpg` | Mehedi Hasan | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5406a460f7/ |
| 2232 | `p6g-tomato-green.jpg` | appealdahal | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/33169be755/ |
| 2232 | `p6g-tomato-turning.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/80569f1bd8/ |
| 2233 | `p6g-monstera-pot.jpg` | Alina Kakshapati | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/63668db8ed/ |
| 2233 | `p6g-pilea-spots.jpg` | appealdahal | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9486946670/ |
| 2233 | `p6g-spider-plant.jpg` | Shaddam Hossain | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9986a3421c/ |
| 2234 | `p6g-dog-sofa.jpg` | Topher | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/72561f3fb3/ |
| 2234 | `p6g-face-shrug.jpg` | Fotos | Unsplash License | https://unsplash.com/photos/a-woman-with-her-mouth-open-RXWSIR6Jhb0 |
| 2235 | `p6g-meadow-puffs.jpg` | 渡邉厚夫(たいちょ渡邉) | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3056a018aa/ |
| 2237 | `p6h-jupiter.jpg` | NASA/STSCI (S.T.A.R.S) | Public Domain Mark (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Jupiter_OPAL_2024.png |
| 2237 | `p6h-mars.jpg` | NASA | Public Domain Mark (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Mars_Rotate_(True_Color).jpg |
| 2237 | `p6h-saturn.jpg` | NASA/JPL-Caltech/SSI, Gordan Ugarkovic | Public Domain Mark (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Saturn_global_view_from_Cassini,_rings_open_Better_Colour.png |
| 2238 | `p6h-door-lock.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/91569cc257/ |
| 2238 | `p6h-farmhouse-ivy.jpg` | Topher | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/797620bbc9/ |
| 2238 | `p6h-keys-chest.jpg` | Silas Köhler | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5146798827/ |
| 2241 | `p6h-door-broken.jpg` | Subrata Sarkar | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/42267ab292/ |
| 2242 | `p6h-lighthouse-rock.jpg` | lrodriguez20765 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/58069e239e/ |
| 2243 | `p6h-frost-ridge.jpg` | Jefferson Córdoba H | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6306afb943/ |
| 2243 | `p6h-snow-crystals.jpg` | Israel Perkins Warren | Public Domain Mark (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Snowflakeschapte00warriala-p11-p21-p29-p39.jpg |
| 2244 | `p6h-armor-knight.jpg` | Pharos | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Armor_MET_25233.jpg |
| 2244 | `p6h-armor-samurai.jpg` | Pharos | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Armor_(Gusoku)_MET_DP341213.jpg |
| 2246 | `p6h-moon-limb.jpg` | NASA | Public Domain Mark (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Full_moon_partially_obscured_by_atmosphere.jpg |
| 2247 | `p6h-red-cabbage.jpg` | Daderot | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Cabbage_(red)_-_Harbourside_Market,_Wellington,_New_Zealand_-_DSC09856.jpg |
| 2248 | `p6h-meteorite.jpg` | Daderot | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Unter-M%C3%A4ssing_meteorite_-_Naturhistorisches_Museum_N%C3%BCrnberg_-_Nuremberg,_Germany_-_DSC04197.jpg |
| 2249 | `p6h-may-riders.jpg` | Frères Limbourg | Public Domain Mark (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Fr%C3%A8res_Limbourg_-_Tr%C3%A8s_Riches_Heures_du_duc_de_Berry_-_mois_de_mai_-_Google_Art_Project_cropped.jpg |
| 2250 | `p6h-forest-path.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5286af22c4/ |
| 2251 | `p6h-castle-autumn.jpg` | Sebastián Castillo Murillo | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5546af2aea/ |
| 2251 | `p6h-castle-cave.jpg` | Iker Santos Insua | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6176a96dca/ |
| 2251 | `p6h-castle-ruin.jpg` | Brian Haas | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7196a454d8/ |
| 2252 | `p6h-dragonfly-gold.jpg` | Ritesh Vasava | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/545674ab2c/ |
| 2252 | `p6h-mantis-stare.jpg` | AlfieGrand | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/76661f393c/ |
| 2252 | `p6h-stag-beetle.jpg` | Gessica Peretti | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/11664392f4/ |
| 2255 | `p6h-lightning-bolt.jpg` | Brandon Morgan littleppl85 | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Lightning_Ground_Storm_(Unsplash).jpg |
| 2257 | `p6h-map-island.jpg` | Joan Vinckeboons | Public Domain Mark (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:California_island_Vinckeboons5_courtesy_copy.jpg |
| 2258 | `p6h-machine-hall.jpg` | Paris 16 | Public Domain Mark (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Vue_d%27ensemble_de_la_Galerie_des_machines,_Exposition_1889.jpg |

The templates of the eleventh premium set (numbers 2261 and up: pixel art and retro) take their new
photos from Unsplash under the same license, and others from the WordPress Photo Directory and Wikimedia Commons under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) or the
[Public Domain Mark](https://creativecommons.org/publicdomain/mark/1.0/), each checked on its source
page (none taken from Pixabay, StockSnap or Foodiesfeed). Each of these photos appears in one template only.

| Template | File | Photographer | License | Photo |
|---|---|---|---|---|
| 2270 | `p7a-jubel-team.jpg` | Vitaly Gariev | Unsplash License | https://unsplash.com/photos/diverse-team-celebrating-by-throwing-papers-in-office-c4fyUMzHdVk |
| 2272 | `p7a-abschied-selfie.jpg` | Vitaly Gariev | Unsplash License | https://unsplash.com/photos/coworkers-taking-a-selfie-at-an-office-party-zXgkwJiaRUs |
| 2301 | `p7b-spieler-violett.jpg` | Fethi Benattallah | Unsplash License | https://unsplash.com/photos/young-man-in-an-orange-shirt-with-purple-lighting-sNHqVVdVhp8 |
| 2302 | `p7b-pokal-hand.jpg` | appealdahal | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/2556965ffd/ |
| 2307 | `p7b-drei-am-schirm.jpg` | Mikhail Seleznev | Unsplash License | https://unsplash.com/photos/three-young-men-focused-on-computer-screens-7t_lDHak9ug |
| 2327 | `p7c-tasten.jpg` | Rafsan Jani | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6164dff5b2/ |
| 2335 | `p7c-mikrofon.jpg` | Thom Bradley | Unsplash License | https://unsplash.com/photos/black-and-silver-microphone-on-brown-wooden-table-1Egp1XN4ZWE |
| 2350 | `p7d-tastenkappen.jpg` | Shusei Toda | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/15069293aa/ |
| 2355 | `p7d-domino.jpg` | Carlos Moreno | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3886ae0217/ |
| 2363 | `p7e-flipper-bumper.jpg` | Wayne Patrick Finn | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:A_rebuilt_Terminator_2_pinball_machine_by_Wayne_Patrick_Finn_Melbourne_Australia._9.jpg |
| 2384 | `p7e-flipper-verkabelung.jpg` | Wayne Patrick Finn | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:A_rebuilt_Terminator_2_pinball_machine_by_Wayne_Patrick_Finn_Melbourne_Australia._13.jpg |
| 2387 | `p7f-pizza-salami.jpg` | Swetha B Chandran | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8366ab8b8a/ |
| 2395 | `p7f-cheeseburger.jpg` | genesisoba | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9506b12271/ |
| 2410 | `p7f-latte-oben.jpg` | shirishpoudel07 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/52268ebb46/ |
| 2411 | `p7g-portrait-lachen.jpg` | Alef Morais | Unsplash License | https://unsplash.com/photos/a-smiling-man-in-a-black-shirt-LPvi7DMp-HU |
| 2415 | `p7g-portrait-flieder.jpg` | Marina Nazina | Unsplash License | https://unsplash.com/photos/young-woman-in-white-shirt-near-purple-flowers-PPpelk38RD0 |
| 2431 | `p7g-buero-lounge.jpg` | Rashed Hossain | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6436a200cf/ |
| 2450 | `p7h-kreuzstich-leinen.jpg` | Barbara Landis | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Embroidered_Sampler_MET_DP368784.jpg |
| 2451 | `p7h-perlen-dose.jpg` | Mutebi Ivan Junior | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1176a19721/ |

Pictures made for the eleventh premium set: an image model made them for nexdesign, they come from
nobody else's collection and are given away under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
Each appears in one template only.

| Template | File | Picture |
|---|---|---|
| 2261 | `art-p7a-wiese.png` | Birthday meadow with a party tent |
| 2266 | `art-p7a-pixelmond.png` | Rooftops under a pixel moon |
| 2273 | `art-p7a-feuerwerk.png` | City skyline with New Year fireworks |
| 2286 | `art-p7b-burg.png` | Pixel castle on a hill at sunset |
| 2299 | `art-p7b-nachtstadt.png` | Pixel city skyline at night from a rooftop |
| 2300 | `art-p7b-lanraum.png` | Isometric pixel LAN party room at night |
| 2321 | `art-p7c-neonstadt.png` | Pixel art synthwave city at night with a striped setting sun |
| 2331 | `art-p7c-kranichburg.png` | Pixel art fantasy castle on a hill at night under a full moon |
| 2332 | `art-p7c-pixeltal.png` | Pixel art valley with a lake and mountains at sunrise |
| 2333 | `art-p7c-hafen.png` | Pixel art panorama of a seaside harbour town with a lighthouse at sunset |
| 2334 | `art-p7c-bude.png` | Pixel art cozy bedroom studio at night with a sleeping cat |
| 2336 | `art-p7d-stadt.png` | Pixel city at night with elevated train |
| 2343 | `art-p7d-weltall.png` | Pixel deep space with nebula and ringed planet |
| 2351 | `art-p7d-gildenhalle.png` | Pixel guild hall tavern at night |
| 2360 | `art-p7d-treffen.png` | Pixel community meetup in a park at sunset |
| 2362 | `art-p7e-halle.png` | Pixel arcade hall at night |
| 2366 | `art-p7e-kino.png` | Pixel open-air cinema at dusk |
| 2371 | `art-p7e-see.png` | Pixel mountain lake at sunrise |
| 2373 | `art-p7e-museum.png` | Pixel museum hall at night |
| 2388 | `art-p7f-ramen-gasse.png` | Pixel ramen stall in a rainy alley at night |
| 2403 | `art-p7f-saftbar.png` | Pixel arcade mocktail bar at night |
| 2407 | `art-p7f-backstube.png` | Pixel bakery in the morning |
| 2416 | `art-p7g-horizont.png` | Pixel horizon at sunrise |
| 2428 | `art-p7g-buero.png` | Isometric pixel office |
| 2436 | `art-p7h-insel.png` | Floating island at dawn |
| 2437 | `art-p7h-zimmer.png` | Cozy room on a rainy night |
| 2438 | `art-p7h-stadt.png` | City block in the rain |
| 2439 | `art-p7h-bergdorf.png` | Mountain village in the snow |
| 2440 | `art-p7h-meer.png` | Reef in a glass cube |
| 2441 | `art-p7h-station.png` | Space station above a ringed planet |
| 2442 | `art-p7h-leuchtturm.png` | Lighthouse at sunset |
| 2443 | `art-p7h-nachtmarkt.png` | Night market under lanterns |
| 2444 | `art-p7h-buecherei.png` | Library by moonlight |
| 2445 | `art-p7h-buecherturm.png` | Library tower looking up |
| 2446 | `art-p7h-pixelhausen.png` | Seaside town from above |
| 2447 | `art-p7h-gewaechshaus.png` | Greenhouse full of plants |

The templates of the twelfth premium set (numbers 2461 and up: logos and brand kits) take their new
photos from Unsplash under the same license, and others from the WordPress Photo Directory and Wikimedia Commons under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) or the
[Public Domain Mark](https://creativecommons.org/publicdomain/mark/1.0/), each checked on its source
page (none taken from Pixabay, StockSnap or Foodiesfeed). Each of these photos appears in one template only.

| Template | File | Photographer | License | Photo |
|---|---|---|---|---|
| 2465 | `p8a-brot-aehre.jpg` | Tommaso Urli | Unsplash License | https://unsplash.com/photos/brown-bread-on-brown-wooden-table-b5v5dKikmRU |
| 2466 | `p8a-brot-haende.jpg` | Franzi Meyer | Unsplash License | https://unsplash.com/photos/person-holding-brown-bread-on-brown-wooden-chopping-board-7ARN514bTuA |
| 2471 | `p8a-bohnen.jpg` | Aaron Jorbin | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/286625de1e/ |
| 2477 | `p8a-weinkeller.jpg` | andresaam | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/56569d9335/ |
| 2483 | `p8a-burger.jpg` | genesisoba | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6066b122df/ |
| 2490 | `p8b-holz-latten.jpg` | Indira Rodríguez Guzmán | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3246af3c59/ |
| 2490 | `p8b-holz-maserung.jpg` | Topher | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3326860389/ |
| 2491 | `p8b-holz-treppe.jpg` | Daniil Korbut | Unsplash License | https://unsplash.com/photos/a-spiral-wooden-staircase-in-a-building-HnSvW-yL9QU |
| 2503 | `p8b-wand-rolle.jpg` | Theme Photos | Unsplash License | https://unsplash.com/photos/paint-roller-applying-blue-paint-Cl-OpYWFFm0 |
| 2508 | `p8b-beton-treppe.jpg` | Pawel Madeja | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/738645e364/ |
| 2508 | `p8b-glas-turm.jpg` | CHiSA | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/336b1ea3d7/ |
| 2515 | `p8c-studio-hell.jpg` | Anna Rosar | Unsplash License | https://unsplash.com/photos/a-woman-doing-yoga-QjiPFLOIws0 |
| 2527 | `p8c-yoga-holzboden.jpg` | Jared Rice | Unsplash License | https://unsplash.com/photos/woman-meditating-on-floor-with-overlooking-view-of-trees-8w7b4SdhOgw |
| 2528 | `p8c-yoga-meer.jpg` | Ash Edmonds | Unsplash License | https://unsplash.com/photos/silhouette-of-woman-sitting-by-the-seashore-during-sunset-oQ7Y1cU-Rlg |
| 2540 | `p8d-silhouette.jpg` | M.T ElGassier | Unsplash License | https://unsplash.com/photos/person-in-black-shirt-xuEr99by-1E |
| 2540 | `p8d-studiolicht.jpg` | Alexander Zvir | Unsplash License | https://unsplash.com/photos/studio-lighting-equipment-in-front-window-mMhE37oiJWc |
| 2541 | `p8d-rotlicht.jpg` | Salvador Escalante | Unsplash License | https://unsplash.com/photos/a-red-studio-light-illuminates-a-dark-room-hbASSwVUkok |
| 2552 | `p8d-mikrokopf.jpg` | dlxmedia.hu | Unsplash License | https://unsplash.com/photos/microphone-with-yellow-light-N6jxoR1PcbE |
| 2553 | `p8d-kondensator.jpg` | Sindre Aalberg | Unsplash License | https://unsplash.com/photos/black-condenser-microphone-on-black-background-LVhC_4aAFuY |
| 2558 | `p8d-teekanne.jpg` | Seabee314 | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Black_Glaze_Facet_Teapot.jpg |
| 2559 | `p8d-terrakotta.jpg` | Sohail Anwar | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/2056a58df5/ |
| 2565 | `p8e-stadthaus.jpg` | Rámon van Raaij | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/2006620e5f/ |
| 2578 | `p8e-wohnzimmer-licht.jpg` | Danilo Rios | Unsplash License | https://unsplash.com/photos/a-living-room-with-a-large-window-AgK_XAqSbfk |
| 2596 | `p8f-rechenzentrum.jpg` | Javier Salinas | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/61563ef3d9/ |
| 2608 | `p8f-radler-stadt.jpg` | Max Bender | Unsplash License | https://unsplash.com/photos/person-riding-nbicycle-YOk0D5sz3e4 |
| 2615 | `p8g-neval-falte.jpg` | Lupité Delgadillo | Unsplash License | https://unsplash.com/photos/a-close-up-of-a-folded-cloth-on-a-table-VsgV6J969AY |
| 2615 | `p8g-neval-stoffe.jpg` | Mnz | Unsplash License | https://unsplash.com/photos/piled-of-black-gray-and-brown-clothes-AIE1_Kp5Zp4 |
| 2621 | `p8g-stiel-knospe.jpg` | werkform | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/2056647717/ |
| 2621 | `p8g-stiel-pfingstrose.jpg` | david111780 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/130629175a/ |
| 2627 | `p8g-nord-bogen.jpg` | Rashed Hossain | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5396b21170/ |
| 2627 | `p8g-nord-keramik.jpg` | Anton Sukhinov | Unsplash License | https://unsplash.com/photos/brown-ceramic-vase-on-white-and-black-table-cloth-4GvsTa3Y-5I |
| 2633 | `p8g-wachs-lavendel.jpg` | Óscar | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/776352787e/ |
| 2633 | `p8g-wachs-seife.jpg` | Sincerely Media | Unsplash License | https://unsplash.com/photos/purple-and-white-floral-ornament-vuZeirpqmmo |
| 2652 | `p8h-bucht.jpg` | Benedikt Ledl | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/667664f04a/ |
| 2652 | `p8h-kueste-abend.jpg` | CHiSA | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1116b22ab2/ |
| 2653 | `p8h-wellen.jpg` | mdhasank | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/64862bd8a1/ |

The templates of the thirteenth premium set (numbers 2661 and up: presentations and documents) take their new
photos from Unsplash under the same license, and others from the WordPress Photo Directory and Wikimedia Commons under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) or the
[Public Domain Mark](https://creativecommons.org/publicdomain/mark/1.0/), each checked on its source
page (none taken from Pixabay, StockSnap or Foodiesfeed). Each of these photos appears in one template only.

| Template | File | Photographer | License | Photo |
|---|---|---|---|---|
| 2661 | `p9a-gerste.jpg` | Teknad | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Wheat_(Triticum_aestivum)_field_near_Mantes-La-Jolie,_%C3%8Ele-de-France,_France.jpg |
| 2667 | `p9a-fassade.jpg` | PICSELI picseli | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:City_skyscraper_architecture_(Unsplash).jpg |
| 2669 | `p9a-baguettes.jpg` | Ahmet Düz | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Big_loaves_of_bread_for_sale.jpg |
| 2669 | `p9a-laib.jpg` | Kate Remmer studioktr | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Man_holding_bread_(Unsplash).jpg |
| 2680 | `p9a-artischocken.jpg` | YannBernat | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:L%C3%A9gumes_invendus.jpg |
| 2680 | `p9a-kohl.jpg` | Silar | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:02024_1711_Vegetables_of_Silesia.jpg |
| 2682 | `p9a-tonkanne.jpg` | Ary de Milde | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Teapot_MET_DP-12587-004.jpg |
| 2687 | `p9b-abendgrat.jpg` | Fabián González | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1816b10ed2/ |
| 2687 | `p9b-bergsee.jpg` | jose3001 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5366ae7fa4/ |
| 2687 | `p9b-farbberge.jpg` | jordanmupe | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7236afa21d/ |
| 2687 | `p9b-nebeltal.jpg` | dangrijal | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/896afd212b/ |
| 2688 | `p9b-blaufassade.jpg` | iruiz90693 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1946adafca/ |
| 2689 | `p9b-bogenfenster.jpg` | Mohammed Kateregga | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/266ad25674/ |
| 2689 | `p9b-essraum.jpg` | jubybivin | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3646b01489/ |
| 2689 | `p9b-gruenwand.jpg` | Rashed Hossain | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/48069a12ce/ |
| 2692 | `p9b-kleiderstange.jpg` | myun | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1356b0c021/ |
| 2692 | `p9b-stoffstapel.jpg` | Rashed Hossain | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/2526b228c9/ |
| 2698 | `p9b-drachenfrucht.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4066adb3fc/ |
| 2698 | `p9b-gruenfrucht.jpg` | Roberto Mora | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7006adac41/ |
| 2698 | `p9b-mandarinen.jpg` | Roberto Mora | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5036adac0d/ |
| 2701 | `p9b-schalen.jpg` | Jennifer Bourn | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9726206e7c/ |
| 2701 | `p9b-tonstapel.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/671691ab0a/ |
| 2701 | `p9b-trockenbrett.jpg` | Nikita Sawarkar | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/855639d6ac/ |
| 2711 | `p9c-fuehrung.jpg` | Beatriz Cattel | Unsplash License | https://unsplash.com/photos/man-in-a-blue-blazer-and-tan-pants-ITbhm4O_RQg |
| 2713 | `p9c-informatik.jpg` | Preillumination SeTh | Unsplash License | https://unsplash.com/photos/man-with-glasses-in-beige-shirt-MZps6sz7CAE |
| 2714 | `p9c-gestaltung.jpg` | Beatriz Cattel | Unsplash License | https://unsplash.com/photos/young-woman-with-long-brown-hair-wearing-a-black-shirt-UZmSn5GaSWY |
| 2719 | `p9c-einstieg.jpg` | Vitaly Gariev | Unsplash License | https://unsplash.com/photos/a-young-black-woman-with-curly-hair-smiles-2I3IYCeFKns |
| 2720 | `p9c-fassade.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/39568af891/ |
| 2725 | `p9c-marketing.jpg` | ola szkolda | Unsplash License | https://unsplash.com/photos/young-blonde-woman-with-blue-eyes-looking-directly-ahead-O4kbEyCqYe0 |
| 2727 | `p9c-physio.jpg` | Vitaly Gariev | Unsplash License | https://unsplash.com/photos/woman-with-curly-hair-smiling-W3Y7Pxv35NA |
| 2728 | `p9c-hotel.jpg` | Vitaly Gariev | Unsplash License | https://unsplash.com/photos/a-woman-with-glasses-smiles-against-a-gray-background-s3aDHKxHZSc |
| 2734 | `p9c-betrieb.jpg` | Christoph Aigner | Unsplash License | https://unsplash.com/photos/man-in-a-dark-suit-jacket-and-shirt-i8tPCHU4hNY |
| 2736 | `p9d-wanderin-grat.jpg` | Madan G.C. | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/2916a0c97c/ |
| 2738 | `p9d-nachtstrasse.jpg` | Topher | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/15768f23bc/ |
| 2740 | `p9d-faehre-nebel.jpg` | Junko Nukaga | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3266a1d8eb/ |
| 2741 | `p9d-buehne-sw.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7086659866/ |
| 2741 | `p9d-lichtshow.jpg` | Josh Pollock | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9676222e25/ |
| 2742 | `p9d-cello.jpg` | Nora Ferreirós | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5746364e47/ |
| 2743 | `p9d-schreibmaschine-blau.jpg` | AlfieGrand | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/68061e3f82/ |
| 2745 | `p9d-makrelen.jpg` | Jose Varghese | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7356896678/ |
| 2751 | `p9d-menge-sw.jpg` | Hannah Rodrigo | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Concert_crowd_(Unsplash).jpg |
| 2753 | `p9d-infinity-pool.jpg` | Alina Kakshapati | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5806a19820/ |
| 2753 | `p9d-kliff-gruen.jpg` | Tilak Bahadur Karki | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3236a2841e/ |
| 2754 | `p9d-seealp.jpg` | davidgonzalezwp | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/15262bef8d/ |
| 2759 | `p9d-cappuccino.jpg` | Utsav Singh Rathour | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1616aacf59/ |
| 2761 | `p9e-feld-gehen.jpg` | Pew Nguyen | Unsplash License | https://unsplash.com/photos/a-woman-standing-in-a-field-wearing-a-trench-coat-1pJJNUthZaU |
| 2761 | `p9e-feld-mantel.jpg` | Pew Nguyen | Unsplash License | https://unsplash.com/photos/a-woman-standing-in-a-field-looking-up-at-the-sky-NBbH4fx77t8 |
| 2761 | `p9e-feld-ruecken.jpg` | Pew Nguyen | Unsplash License | https://unsplash.com/photos/a-woman-in-a-trench-coat-walking-through-a-field-U28JJHRtTzs |
| 2761 | `p9e-feld-weite.jpg` | Pew Nguyen | Unsplash License | https://unsplash.com/photos/a-woman-standing-in-a-field-with-a-hat-on-65eIWS0A9DA |
| 2763 | `p9e-korbsessel.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/27568e4142/ |
| 2764 | `p9e-vase-blau.jpg` | Creator:Ruskin Pottery | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Vase_MET_DP-675-047.jpg |
| 2764 | `p9e-vase-braun.jpg` | Meissen Manufactory | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Vase_MET_DP155616.jpg |
| 2764 | `p9e-vase-rot.jpg` | Creator:Ruskin Pottery | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Vase_MET_DP-675-023.jpg |
| 2766 | `p9e-rebgasse.jpg` | Alvaro Gómez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5696450ef1/ |
| 2766 | `p9e-traube.jpg` | Sakin Shrestha | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8806a18727/ |
| 2767 | `p9e-hochzeit-haende.jpg` | 550Park Luxury Wedding Films | Unsplash License | https://unsplash.com/photos/a-bride-and-groom-holding-hands-in-front-of-a-fence-EvX_tuqpD1o |
| 2767 | `p9e-hochzeit-strauss.jpg` | Krismas | Unsplash License | https://unsplash.com/photos/man-in-black-suit-jacket-and-woman-in-white-dress-lRpSCdKIpeE |
| 2767 | `p9e-hochzeit-weg.jpg` | Jakob Owens | Unsplash License | https://unsplash.com/photos/man-and-woman-walking-on-road-during-daytime-BMNTl3Svxbo |
| 2772 | `p9e-kaffeebohnen.jpg` | Chuck Grimmett | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/12961feeb9/ |
| 2772 | `p9e-kaffeekirschen.jpg` | Mateus Machado Luna | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/43161c3666/ |
| 2774 | `p9e-ranunkeln.jpg` | Alisa Anton alisaanton | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Rural_bouquet_(Unsplash).jpg |
| 2785 | `p9e-festtafel.jpg` | Javier Salinas | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6064a19bf1/ |
| 2811 | `p9g-keimling.jpg` | Makarand Mane | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/24565ccce2/ |
| 2811 | `p9g-waldweg.jpg` | Anushila Basnet | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8916ae07a2/ |
| 2815 | `p9g-bohnen.jpg` | 大澤一志 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/766958710a/ |
| 2815 | `p9g-bohnenhand.jpg` | Pablo Moratinos | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/574679b081/ |
| 2817 | `p9g-bach.jpg` | jbarquero90228 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6896b08ddc/ |
| 2817 | `p9g-tropfen.jpg` | jussanchezr | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1776af5204/ |
| 2819 | `p9g-treppe-aussen.jpg` | Nahuai Badiola | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3636ad4acd/ |
| 2819 | `p9g-treppe-holz.jpg` | Jhanea | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7136a91159/ |
| 2821 | `p9g-fachwerk.jpg` | Nick Weisser | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7726436d28/ |
| 2823 | `p9g-quartier.jpg` | Jonas Hoss | Unsplash License | https://unsplash.com/photos/brown-high-rise-building-eLayuQEk2iw |
| 2825 | `p9g-saal.jpg` | Javier Casares | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/741642ffed/ |
| 2825 | `p9g-sitze.jpg` | Alina Kakshapati | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/47268d2242/ |
| 2827 | `p9g-glaeser.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/93367865aa/ |
| 2827 | `p9g-salat.jpg` | Moses Cursor Ssebunya | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5046ae4791/ |
| 2830 | `p9g-katze.jpg` | kemblystefy | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7386b1d8ce/ |
| 2830 | `p9g-welpe.jpg` | luisch | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3269e8249e/ |
| 2832 | `p9g-steg.jpg` | Sujata Paul | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6556b013cd/ |
| 2832 | `p9g-tagungsraum.jpg` | Rolly Bueno | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/83968083cc/ |
| 2836 | `p9h-allee.jpg` | Swetha B Chandran | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1866af1906/ |
| 2836 | `p9h-krone.jpg` | eliasdanielarias11 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9536b0113c/ |
| 2843 | `p9h-biene.jpg` | lfonseca70447 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8376a66c6a/ |
| 2845 | `p9h-pflanze.jpg` | Rashed Hossain | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9336abf90f/ |
| 2847 | `p9h-kaffeetrocknung.jpg` | Jennifer Bourn | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/34361f03e7/ |
| 2847 | `p9h-roestpfanne.jpg` | Carlos Longarela | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8067af4d11/ |
| 2857 | `p9h-beet.jpg` | Rashed Hossain | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/6246b237b8/ |
| 2857 | `p9h-ernte.jpg` | Md Masum Molla Alhaz | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7626a46193/ |
| 2857 | `p9h-setzlinge.jpg` | Md. Meahadi Hasan | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/2456af44ec/ |
| 2857 | `p9h-tomaten.jpg` | Md. Meahadi Hasan | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5546adb783/ |

Pictures made for the thirteenth premium set: an image model made them for nexdesign, they come from
nobody else's collection and are given away under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
Each appears in one template only.

| Template | File | Picture |
|---|---|---|
| 2662 | `art-p9a-zellen.jpg` | Glowing battery cells |
| 2663 | `art-p9a-kopfhoerer.jpg` | Sand-colored over-ear headphones |
| 2670 | `art-p9a-laterne.jpg` | Solar camping lantern |
| 2693 | `art-p9b-hocker.jpg` | Walnut stool on a paper backdrop |
| 2695 | `art-p9b-leuchte.jpg` | Sage table lamp on a sand plinth |
| 2737 | `art-p9d-brotlaib.jpg` | Round sourdough loaf on a linen cloth, from above |
| 2746 | `art-p9d-wein-kerzenlicht.jpg` | Glass of red wine with grapes and cheese by candlelight |
| 2762 | `art-p9e-ringe.jpg` | Gold rings and a chain on dark slate |
| 2765 | `art-p9e-serum.jpg` | Three amber skincare bottles on travertine |
| 2773 | `art-p9e-leuchte.jpg` | Opal glass pendant lamp with brass ring in a dark room |
| 2781 | `art-p9e-glut.jpg` | Glowing charcoal embers in a cast-iron fire bowl |
| 2816 | `art-p9g-kessel.jpg` | Pour-over kettle in sand ceramic |
| 2853 | `art-p9h-horizont.jpg` | Glass ribbon on violet dark |

The templates of the fourteenth premium set (numbers 2861 and up: creators and social media) take their new
photos from Unsplash under the same license, and others from the WordPress Photo Directory and Wikimedia Commons under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) or the
[Public Domain Mark](https://creativecommons.org/publicdomain/mark/1.0/), each checked on its source
page (none taken from Pixabay, StockSnap or Foodiesfeed). Each of these photos appears in one template only.

| Template | File | Photographer | License | Photo |
|---|---|---|---|---|
| 2864 | `p10a-ruehrei-lachs.jpg` | Mohammed Kateregga | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3706ad1174/ |
| 2866 | `p10a-fruehstueck-brett.jpg` | tristup | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3866821b51/ |
| 2866 | `p10a-tasse-schreibtisch.jpg` | WPKitchen | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1046a1ef01/ |
| 2866 | `p10a-wiese-weg.jpg` | dangrijal | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1616ae9728/ |
| 2867 | `p10a-boot-abendrot.jpg` | Shahana | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/97965be6bd/ |
| 2867 | `p10a-palme-einzeln.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/600691af9d/ |
| 2868 | `p10a-lissabon-alfama.jpg` | Isabel Gutierrez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/35669e1d6f/ |
| 2868 | `p10a-lissabon-burg.jpg` | Fábio Nunes | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/17762f6801/ |
| 2868 | `p10a-lissabon-kacheln.jpg` | bruxonama | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/71562f6292/ |
| 2877 | `p10a-berge-abendlicht.jpg` | Keily Nuñez Chaves | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8956afd4b7/ |
| 2882 | `p10a-kueste-luftbild.jpg` | Roland | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/38865bcceb/ |
| 2897 | `p10b-haende-ton.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/41966356c9/ |
| 2897 | `p10b-toepferladen.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/66165c35f7/ |
| 2897 | `p10b-tonkruege.jpg` | Shruti Sona | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5016387e92/ |
| 2899 | `p10b-becher-nebel.jpg` | Ajith R N | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8416538264/ |
| 2899 | `p10b-flatlay-gelb.jpg` | soycelycruz | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/20364711f1/ |
| 2900 | `p10b-monstera-blatt.jpg` | Josué Mora Salas | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7506b1ff67/ |
| 2900 | `p10b-pflanzen-trio.jpg` | Alina Kakshapati | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1236a312e3/ |
| 2900 | `p10b-philodendron.jpg` | spandankarki | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5806a2ab75/ |
| 2900 | `p10b-sukkulente.jpg` | Rashed Hossain | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4786a52056/ |
| 2906 | `p10b-bucht.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/112685e2fc/ |
| 2906 | `p10b-bucht-wald.jpg` | wenmirandav | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3486af6595/ |
| 2906 | `p10b-klippen.jpg` | Joan Artes | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8616454d45/ |
| 2906 | `p10b-kuestendorf.jpg` | Iker Santos Insua | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5886a96e66/ |
| 2927 | `p10c-nebelpfad.jpg` | Arina | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5826a2683f/ |
| 2929 | `p10c-nebelwald.jpg` | Laxman Bhattarai | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5466aacf9d/ |
| 2938 | `p10d-glasbogen.jpg` | Topher | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/78668da8e4/ |
| 2943 | `p10d-morgenmeer.jpg` | Ivan Tsoma | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/70669f8d27/ |
| 2945 | `p10d-sitzreihen.jpg` | Tomek Lach | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/957645e31e/ |
| 2948 | `p10d-crew.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/299677c450/ |
| 2948 | `p10d-saal.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5176786995/ |
| 2949 | `p10d-fensterlicht.jpg` | Fujiphilm | Unsplash License | https://unsplash.com/photos/laptop-on-a-wooden-table-near-a-window-Rt7WIJIIvyk |
| 2954 | `p10d-glasdach.jpg` | Topher | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/43068b6dd4/ |
| 2957 | `p10d-kongress.jpg` | olazaleczny | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/12645e38aa/ |
| 2958 | `p10d-lampe.jpg` | Marina Podrez | Unsplash License | https://unsplash.com/photos/a-laptop-computer-sitting-on-top-of-a-white-desk-QwOp3yIPm38 |
| 2962 | `p10e-rosette.jpg` | Chuck Ayoub | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Rosette_Nebula_Caldwell_49.png |
| 2963 | `p10e-schmetterling.jpg` | YourDataFiendSpaceCat | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:NGC_6302_Bug_Nebula.png |
| 2964 | `p10e-ringnebel.jpg` | Giuseppe Donatiello from Oria (Brindisi), Italy | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Messier_57_-_The_Ring_Nebula_-_Flickr_-_gjdonatiello.jpg |
| 2969 | `p10e-nebelwald.jpg` | niku1141 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/266a532f5b/ |
| 2970 | `p10e-espresso.jpg` | Yam B Chhetri | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3596795c8a/ |
| 2971 | `p10e-gast-anzug.jpg` | Adam stachowiak97 | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Adam_Stachowiak_w_ABM_Studio.jpg |
| 2973 | `p10e-mischpult.jpg` | Fourstrings64 | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Recording_Album.jpg |
| 2977 | `p10e-lacher.jpg` | Kit (formerly ConvertKit) | Unsplash License | https://unsplash.com/photos/man-in-white-crew-neck-t-shirt-wearing-black-framed-eyeglasses-tkXJoA_sn78 |
| 2980 | `p10e-meer.jpg` | Mathyas Kurmann mathyaskurmann | CC0 1.0 (Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:Mahia_ocean_waves_(Unsplash).jpg |
| 3000 | `p10f-gitarre-meer.jpg` | Andy Rudorfer | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/22968137d6/ |
| 3005 | `p10f-haende.jpg` | Elsa Tapia | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9426a217db/ |
| 3006 | `p10f-rockkonzert.jpg` | Michael Burridge | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/2361fd426c/ |
| 3011 | `p10g-pasta.jpg` | Alina Kakshapati | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/69468aab10/ |
| 3013 | `p10g-lissabon.jpg` | Marco Almeida | Webdados | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/518631765b/ |
| 3015 | `p10g-trockenblumen.jpg` | kaorock72 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/622636c4c3/ |
| 3016 | `p10g-zimmerpflanzen.jpg` | Alina Kakshapati | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/46368a2e37/ |
| 3021 | `p10g-sofa-licht.jpg` | Kevin Lieder | Unsplash License | https://unsplash.com/photos/cozy-living-room-with-sunlight-streaming-through-sheer-curtains-5T_XETRABHs |
| 3022 | `p10g-kerze.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5146a36cae/ |
| 3025 | `p10g-kuestenstrasse.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/2916865f7a/ |
| 3028 | `p10g-briefumschlag.jpg` | kaorock72 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/73636c4b4f/ |
| 3036 | `p10h-holzstapel.jpg` | Topher | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9516aac1cb/ |
| 3039 | `p10h-bergtal.jpg` | Roman Khadka | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3176a47e7e/ |
| 3044 | `p10h-zimmer-blau.jpg` | MelissaH | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/49668ae245/ |
| 3044 | `p10h-zimmer-klavier.jpg` | louise18 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8126a90fc8/ |
| 3044 | `p10h-zimmer-sofa.jpg` | Ghasali Muhammad Elba | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/47469edc99/ |
| 3045 | `p10h-bratreis.jpg` | Abishkaar Chettri | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9886abf2e2/ |
| 3045 | `p10h-nudeln.jpg` | Dilip Modhavadiya | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9146ac0f5e/ |
| 3045 | `p10h-ramen.jpg` | genrodri04 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8276af4a65/ |
| 3047 | `p10h-lissabon-nacht.jpg` | Jeff Golenski | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3016a7fb59/ |
| 3049 | `p10h-setzlinge.jpg` | Manjil Aryal | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4176a20480/ |
| 3054 | `p10h-kaffeetasse.jpg` | 12Dot | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/69867e45ee/ |
| 3056 | `p10h-gratwanderung.jpg` | stephaniefallasm | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9786a715bf/ |

Pictures made for the fourteenth premium set: an image model made them for nexdesign, they come from
nobody else's collection and are given away under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
Each appears in one template only.

| Template | File | Picture |
|---|---|---|
| 2881 | `art-p10a-farbfaecher.jpg` | Fanned paper color swatches |
| 2898 | `art-p10b-kerze.jpg` | Amber candle on a travertine plinth |
| 2905 | `art-p10b-strandstuhl.jpg` | Empty striped beach chair by the sea |
| 2960 | `art-p10d-papierland.jpg` | Paper-cut hills with trees at sunrise |
| 2961 | `art-p10e-komet.jpg` | Glass comet with a trail of stardust |
| 2965 | `art-p10e-moor.jpg` | Lantern on a foggy moor |
| 2974 | `art-p10e-sofas.jpg` | Two clay sofas and a microphone |
| 2978 | `art-p10e-huegel.jpg` | Paper-cut hills in sage and blue at dawn |
| 2984 | `art-p10e-stillleben.jpg` | Still life with books, pear and pencil |
| 2987 | `art-p10f-freibad.jpg` | Empty pool in a summer meadow |
| 2990 | `art-p10f-meer.jpg` | Seascape at dusk, oil painting |
| 2991 | `art-p10f-eiche.jpg` | Dead oak under the moon, etching |
| 2994 | `art-p10f-fluss.jpg` | River valley, linocut print |
| 2995 | `art-p10f-regen.jpg` | Desk by a rainy window, risograph |
| 2997 | `art-p10f-sessel.jpg` | Velvet armchair and record player at night |
| 3001 | `art-p10f-chrom.jpg` | Liquid chrome sculpture |
| 3002 | `art-p10f-wueste.jpg` | Desert road at blue hour |
| 3032 | `art-p10g-tasse.jpg` | Speckled stoneware mug on linen |
| 3035 | `art-p10g-lagune.jpg` | Glacier lagoon at dusk |
| 3038 | `art-p10h-glasformen.jpg` | Floating glass and chrome shapes |
| 3059 | `art-p10h-satinwellen.jpg` | Satin waves in apricot and plum |

The templates of the fifteenth premium set (numbers 3061 and up: art styles, posters, book covers and calendars) take their new
photos from Unsplash under the same license, and others from the WordPress Photo Directory and Wikimedia Commons under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) or the
[Public Domain Mark](https://creativecommons.org/publicdomain/mark/1.0/), each checked on its source
page (none taken from Pixabay, StockSnap or Foodiesfeed). Each of these photos appears in one template only.

| Template | File | Photographer | License | Photo |
|---|---|---|---|---|
| 3061 | `p11a-bogen-sw.jpg` | Alina Kakshapati | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4976a211ee/ |
| 3061 | `p11a-flur-kleid.jpg` | Alina Kakshapati | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1116a12c4c/ |
| 3062 | `p11a-felskueste.jpg` | elemrr | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1566a33e59/ |
| 3062 | `p11a-strand-hund.jpg` | Shahana | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/28165be781/ |
| 3063 | `p11a-fenster-stadt.jpg` | annezazu | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/859690545e/ |
| 3064 | `p11a-fotografin.jpg` | Nilo Velez | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/15369a735e/ |
| 3068 | `p11a-nebel-krater.jpg` | jasonmb012 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/12469cc6f1/ |
| 3068 | `p11a-nebel-see.jpg` | Sakin Shrestha | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/654697320e/ |
| 3068 | `p11a-nebel-tal.jpg` | Tilak Bahadur Karki | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/7106a28379/ |
| 3070 | `p11a-steinwand.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/2946b09ce4/ |
| 3070 | `p11a-wendeltreppe.jpg` | Rashed Hossain | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4496abfc18/ |
| 3071 | `p11a-blumenkohl.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8526aba426/ |
| 3141 | `p11d-monstera.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/583692f474/ |
| 3147 | `p11d-mikrofone.jpg` | Shawn Hooper | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/616634eafd/ |
| 3148 | `p11d-graben.jpg` | appealdahal | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/5886a2644b/ |
| 3148 | `p11d-rohre.jpg` | Tilak Bahadur Karki | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/596a1f05c4/ |
| 3148 | `p11d-treppe.jpg` | appealdahal | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3086a290fe/ |
| 3154 | `p11d-plattenbau.jpg` | Abdur Rahman Emon | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/20268f4772/ |
| 3234 | `p11g-duene.jpg` | Suraj Sutar | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/33168485c9/ |
| 3234 | `p11g-see-nebel.jpg` | annezazu | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/2976a9f622/ |
| 3240 | `p11h-tomate.jpg` | Bigul Malayi | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9946a36cbc/ |
| 3246 | `p11h-schreibmaschine.jpg` | Ivan Tsoma | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/526651a304/ |
| 3247 | `p11h-salzsee.jpg` | Diana Brenes | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8896b0dc1f/ |
| 3249 | `p11h-apr-tulpen.jpg` | Roy Tanck | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/4766269971/ |
| 3249 | `p11h-aug-brandung.jpg` | CHiSA | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1706b216d6/ |
| 3249 | `p11h-dez-winterfluss.jpg` | Nawodi Herath | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/24169b19d1/ |
| 3249 | `p11h-feb-raureif.jpg` | Nawodi Herath | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/11969b19db/ |
| 3249 | `p11h-jan-berge.jpg` | Jamie Dąbrowiecki | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9106a12493/ |
| 3249 | `p11h-jul-sonnenblumen.jpg` | Mary Jane Duford | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1962fefb76/ |
| 3249 | `p11h-jun-see.jpg` | andresper07 | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/1676b15aea/ |
| 3249 | `p11h-mai-fluss.jpg` | Raúl Castro Acuña | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8246b16402/ |
| 3249 | `p11h-mar-bluete.jpg` | Naoko Takano | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/56565bde0f/ |
| 3249 | `p11h-nov-nebel.jpg` | Diana Brenes | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/3456b0e519/ |
| 3249 | `p11h-okt-laub.jpg` | 渡邉厚夫(たいちょ渡邉) | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/8966b05a9d/ |
| 3249 | `p11h-sep-trauben.jpg` | Sam Alderson | CC0 1.0 (WordPress Photo Directory) | https://wordpress.org/photos/photo/9996710ded/ |

Pictures made for the fifteenth premium set: an image model made them for nexdesign, they come from
nobody else's collection and are given away under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
Each appears in one template only.

| Template | File | Picture |
|---|---|---|
| 3069 | `art-p11a-reiher.jpg` | Heron in the reeds, ink drawing |
| 3072 | `art-p11a-collage.jpg` | Paper collage profile |
| 3078 | `art-p11a-saengerin.jpg` | Singer, oil painting |
| 3111 | `art-p11c-blob.jpg` | Liquid chrome sculpture |
| 3113 | `art-p11c-foil.jpg` | Holographic foil |
| 3117 | `art-p11c-heart.jpg` | Pink chrome heart balloon |
| 3118 | `art-p11c-aqua.jpg` | Underwater light with glass bubbles |
| 3119 | `art-p11c-mercury.jpg` | Liquid chrome ripples |
| 3120 | `art-p11c-bust.jpg` | Marble bust in neon light |
| 3121 | `art-p11c-orb.jpg` | Glass sphere with water and sprout |
| 3125 | `art-p11c-butterfly.jpg` | Chrome butterfly |
| 3126 | `art-p11c-planet.jpg` | Chrome planet with mirror ring |
| 3130 | `art-p11c-blobjects.jpg` | Blobject still life |
| 3137 | `art-p11d-megafon.jpg` | Risograph megaphone with paper scraps |
| 3144 | `art-p11d-rauschen.jpg` | Risograph dreamer in tall grass |
| 3145 | `art-p11d-fruehstueck.jpg` | Risograph breakfast still life |
| 3170 | `art-p11e-flakon.jpg` | Art deco crystal perfume flacon with a stepped gold stopper on black marble |
| 3178 | `art-p11e-coupe.jpg` | Cut-crystal coupe with a golden cocktail and a lemon peel on black |
| 3182 | `art-p11e-panther.jpg` | Art deco black lacquer panther with gold leaf palms and sunburst |
| 3186 | `art-p11f-monster.jpg` | Clay monster with party balloons |
| 3187 | `art-p11f-kitahaus.jpg` | Clay kindergarten house diorama |
| 3188 | `art-p11f-tiere.jpg` | Clay hedgehog, fox and snail |
| 3189 | `art-p11f-picknick.jpg` | Clay picnic still life |
| 3190 | `art-p11f-panorama.jpg` | Clay panorama landscape with toy train |
| 3191 | `art-p11f-formen.jpg` | Abstract clay shapes still life |
| 3192 | `art-p11f-regenbogen.jpg` | Clay rainbow with cloud and pencil |
| 3193 | `art-p11f-torte.jpg` | Clay birthday cake with candles |
| 3194 | `art-p11f-medaille.jpg` | Clay medal, trophy, sneaker and ball |
| 3195 | `art-p11f-gemuese.jpg` | Row of smiling clay vegetables |
| 3196 | `art-p11f-werkstatt.jpg` | Clay workshop flat lay |
| 3197 | `art-p11f-elefant.jpg` | Clay baby elephant with balloon |
| 3199 | `art-p11f-olive.jpg` | Watercolor olive wreath |
| 3200 | `art-p11f-pfingstrose.jpg` | Watercolor peony garland |
| 3201 | `art-p11f-zitrone.jpg` | Watercolor lemon branch |
| 3202 | `art-p11f-kranz.jpg` | Watercolor eucalyptus and rose wreath |
| 3203 | `art-p11f-wiese.jpg` | Watercolor wildflower bouquet |
| 3204 | `art-p11f-graeser.jpg` | Watercolor grasses and lavender |
| 3205 | `art-p11f-herbarium.jpg` | Watercolor herbarium: fern, ginkgo, eucalyptus |
| 3206 | `art-p11f-feige.jpg` | Watercolor fig branch |
| 3207 | `art-p11f-tomaten.jpg` | Watercolor tomatoes, basil and garlic |
| 3208 | `art-p11f-anemonen.jpg` | Watercolor anemones |
| 3209 | `art-p11f-farbklang.jpg` | Abstract botanical watercolor |
| 3210 | `art-p11f-stiele.jpg` | Watercolor stems: lavender, foxglove, rosemary, snowdrop |
| 3220 | `art-p11g-sumi.jpg` | Misty mountains in ink wash |
| 3221 | `art-p11g-enso.jpg` | Ink circle |
| 3225 | `art-p11g-cyan-farn.jpg` | Cyanotype fern |
| 3225 | `art-p11g-cyan-ginkgo.jpg` | Cyanotype ginkgo branch |
| 3225 | `art-p11g-cyan-gras.jpg` | Cyanotype meadow grasses |
| 3226 | `art-p11g-palmen.jpg` | Palm shadows on a plaster wall |
| 3227 | `art-p11g-linie-gesicht.jpg` | One-line face in profile |
| 3227 | `art-p11g-linie-haende.jpg` | One-line hands with a flower |
| 3229 | `art-p11g-mond.jpg` | Full moon |
| 3230 | `art-p11g-pinsel.jpg` | Ocher brush stroke |
| 3231 | `art-p11g-boegen3d.jpg` | Sculpture of arches |
| 3232 | `art-p11g-collage.jpg` | Torn paper hills |
| 3236 | `art-p11h-krimi-hafen.jpg` | Rainy harbour at night |
| 3237 | `art-p11h-roman-see.jpg` | Rowing boat on a still lake |
| 3238 | `art-p11h-fantasy-turm.jpg` | Tower above the clouds |
| 3242 | `art-p11h-kinder-fuchs.jpg` | Fox with the moon in a bucket |
| 3244 | `art-p11h-scifi-ring.jpg` | Ring over a desert planet |
| 3245 | `art-p11h-liebe-zitronen.jpg` | Two on a sea wall under lemons |

## Photos of the mockup scenes

The photos of the mockups (the page "Mockups" and the section "Mockups" of the elements) lie with their layers in `backend/app/builtin_mockups`,
one folder per scene; `scene.json` names the origin of each. They come from nobody else's collection: an image model
made them for nexdesign, and they are given away under CC0 1.0, like the layers made from them.

| Scene | Photo | Origin | License |
|---|---|---|---|
| `bag-paper-1` | A white paper shopping bag with twisted handles on a bench in a boutique | generated for nexdesign | CC0 1.0 |
| `billboard-street-1` | An empty billboard by a street | generated for nexdesign | CC0 1.0 |
| `book-shelf-1` | A book with a blank cover on a shelf | generated for nexdesign | CC0 1.0 |
| `bottle-ledge-1` | A white steel bottle on a stone ledge in a garden | generated for nexdesign | CC0 1.0 |
| `box-shelf-1` | A blank white product box on an oak shelf | generated for nexdesign | CC0 1.0 |
| `calendar-wall-1` | A blank wall calendar with spiral binding | generated for nexdesign | CC0 1.0 |
| `can-ice-1` | A white drink can between ice cubes on dark slate | generated for nexdesign | CC0 1.0 |
| `canvas-sofa-1` | A blank canvas print above a linen sofa | generated for nexdesign | CC0 1.0 |
| `card-fingers-1` | Fingers holding a blank business card in an office | generated for nexdesign | CC0 1.0 |
| `card-table-1` | A blank greeting card on a table | generated for nexdesign | CC0 1.0 |
| `cards-slate-1` | Two blank business cards on slate | generated for nexdesign | CC0 1.0 |
| `citylight-street-1` | An empty poster box at a bus stop | generated for nexdesign | CC0 1.0 |
| `flyer-hand-1` | A hand holding a blank flyer | generated for nexdesign | CC0 1.0 |
| `frame-square-1` | A square picture frame with an empty mount | generated for nexdesign | CC0 1.0 |
| `frame-wall-1` | A picture frame with an empty mount on a wall | generated for nexdesign | CC0 1.0 |
| `hoodie-hanger-1` | A blank off-white hoodie on a wooden hanger | generated for nexdesign | CC0 1.0 |
| `invitation-flowers-1` | A blank invitation card on an envelope with dried flowers | generated for nexdesign | CC0 1.0 |
| `jar-honey-1` | A honey jar with a blank label on a kitchen table | generated for nexdesign | CC0 1.0 |
| `laptop-desk-1` | A laptop with an empty screen on a desk | generated for nexdesign | CC0 1.0 |
| `laptop-phone-1` | A laptop and a phone with empty screens on a desk | generated for nexdesign | CC0 1.0 |
| `magazine-open-1` | An open magazine with blank pages, seen from above | generated for nexdesign | CC0 1.0 |
| `magazine-table-1` | A magazine with a blank cover on a wooden table | generated for nexdesign | CC0 1.0 |
| `monitor-desk-1` | A monitor with an empty screen on a desk | generated for nexdesign | CC0 1.0 |
| `mug-desk-1` | A white mug in morning sun on a desk | generated for nexdesign | CC0 1.0 |
| `mug-hands-1` | Two hands holding a white mug in front of a knitted sweater | generated for nexdesign | CC0 1.0 |
| `mug-table-1` | A white mug on a wooden table by a window | generated for nexdesign | CC0 1.0 |
| `phone-cafe-1` | A hand holding a phone with an empty screen, in a café with a cup of coffee | generated for nexdesign | CC0 1.0 |
| `phone-desk-1` | A phone with an empty screen on a desk | generated for nexdesign | CC0 1.0 |
| `phone-hand-1` | A hand holding a phone with an empty screen, in a café | generated for nexdesign | CC0 1.0 |
| `phone-two-1` | Two phones with empty screens on light wood, seen from above | generated for nexdesign | CC0 1.0 |
| `pillow-sofa-1` | A blank white pillow on a gray sofa | generated for nexdesign | CC0 1.0 |
| `poster-wall-1` | An empty poster taped to a plaster wall above an oak sideboard | generated for nexdesign | CC0 1.0 |
| `pouch-coffee-1` | A blank white stand-up coffee pouch with coffee beans | generated for nexdesign | CC0 1.0 |
| `pump-stone-1` | A blank white pump bottle on a travertine slab | generated for nexdesign | CC0 1.0 |
| `rollup-lobby-1` | An empty roll-up banner in an office lobby | generated for nexdesign | CC0 1.0 |
| `sign-cafe-1` | An empty sign at a café | generated for nexdesign | CC0 1.0 |
| `stationery-top-1` | A blank letterhead, envelope and business card, seen from above | generated for nexdesign | CC0 1.0 |
| `tablet-hands-1` | Two hands holding a tablet with an empty screen | generated for nexdesign | CC0 1.0 |
| `tablet-top-1` | A tablet with an empty screen in a fabric case, seen from above | generated for nexdesign | CC0 1.0 |
| `tote-shoulder-1` | A blank canvas tote bag carried on the shoulder in a street, cropped below the face | generated for nexdesign | CC0 1.0 |
| `tote-wall-1` | A blank canvas tote bag on a wooden peg | generated for nexdesign | CC0 1.0 |
| `tshirt-flat-1` | A blank white t-shirt laid flat on wooden boards | generated for nexdesign | CC0 1.0 |
| `tshirt-hanger-1` | A blank white t-shirt on a wooden hanger | generated for nexdesign | CC0 1.0 |
| `tshirt-person-1` | A person wearing a blank white t-shirt, cropped below the face | generated for nexdesign | CC0 1.0 |
| `tv-wall-1` | A TV with an empty screen on a living room wall | generated for nexdesign | CC0 1.0 |
| `wine-table-1` | A wine bottle with a blank label on a terrace table | generated for nexdesign | CC0 1.0 |

The other dependencies are listed in `backend/requirements.txt` and `frontend/package.json` and come with their own
license files; the About page names the main ones.
