# Hollin

A landing page for a workshop that builds steel bicycles to measure. You enter your height, inside
leg and arm, and the page works out a frame, draws it in 3D and shows its geometry and price.

**Hollin does not exist.** The workshop, its prices and its people are invented. The geometry is an
estimate for a web page, not engineering advice: do not cut tubes from it.

![The first screen: a red road bike on a wooden track, with sliders for the rider's body](docs/fit.jpg)

## What it does

- **Live 3D bike.** Every tube is placed from the calculated points. There are no model files. You can
  turn the bike with a mouse, a finger or the buttons.
- **Four chapters.** Scrolling goes from fit to tubes to lugs to colour, and the camera and the bike
  follow.
- **One calculation for everything.** The 3D scene, the flat drawing, the table, the price, the link and
  the enquiry read the same result, so they cannot disagree.
- **A link that holds the design.** All choices are in the address. Missing or damaged values fall back
  to sensible ones. A leg or arm you did not measure stays out of it and follows the height.
- **It works without 3D.** With no WebGL, no JavaScript or a lost graphics context, an SVG drawing of
  the bike stands in for the scene.

| The tubes, apart | The colours |
| --- | --- |
| ![The frame taken apart next to its cut list](docs/tubes.jpg) | ![The finished bike next to nine paint colours](docs/colours.jpg) |

![Three screens of the phone version](docs/phone.jpg)

Made with Next.js 16 (static export), React 19, TypeScript, Three.js and React Three Fiber.

## Running it

You need Node.js 24.

```sh
npm ci
npm run dev
```

The production version is a folder of static files:

```sh
npm run build      # writes out/
npm run preview    # http://localhost:4173
```

Settings, all optional and read from the environment:

| Name | Used by | Meaning |
| --- | --- | --- |
| `BASE_PATH` | build, preview, browser tests | Folder the site lives in, for example `/hollin` |
| `SITE_URL` | build | Full public address, for the link preview image |
| `NEXT_PUBLIC_ENQUIRY_URL` | build | Where the form posts JSON. Without it the form is a demo and sends nothing |
| `PORT` | preview, browser tests | Port, 4173 by default |

## How a body becomes a frame

The code is in [`lib/geometry.ts`](lib/geometry.ts). It has no dependencies. Lengths are in
millimetres and the bottom bracket is the point (0, 0).

1. **Saddle.** Its height is the inside leg × 0.883, a common fitting rule, measured along the seat tube.
2. **Bars.** The length of back and arm gives the distance to the bars. The posture slider and the
   purpose set how far they should be below the saddle. The head tube can only be 102 to 230 mm long, so
   very short and very tall riders do not get the whole range. The page says so when that happens.
3. **Fork and head tube.** Fork length, offset and head angle fix the bottom of the head tube. The bar
   height fixes the top. Below 102 mm the lugs of the two main tubes would run into each other.
4. **Front wheel.** Long legs with short arms bring the wheel back into the down tube. When less than
   8 mm of air is left, the stem gets shorter in steps of 10 mm. If the shortest stem is not enough, the
   frame gets longer.
5. **Top tube.** It starts level and slopes, up to 18°, until the rider can stand over it.
6. **Tubes and weight.** The rider's weight and the purpose choose one of three tubesets.

Riders under 162 cm get smaller 650b wheels.

The camera is calculated as well. [`lib/view.ts`](lib/view.ts) projects the outline of the bike and
searches for the closest position at which all of it fits the free part of the screen, from a phone to a
wide monitor. Room is left for a tall rider's bike, so a shorter rider sees a smaller one.

## Drawing only when needed

- A frame is drawn when something changes. A still bike costs nothing.
- Drawing stops when the stage is far from the screen.
- Shaders are prepared in the background while the flat drawing is on screen.
- With reduced motion turned on, changes happen at once instead of moving.

## Tests

```sh
npm run typecheck
npm test                          # geometry, camera, link and enquiry

npx playwright install chromium   # once
npm run build
npm run test:e2e                  # phone and desktop, on the built site
```

The browser tests cover the design controls, the shared link, a refused clipboard, the form, keyboard
use, axe checks, a missing and a lost WebGL context, reduced motion, turning by touch and drawing on
demand. They run WebGL on the processor, so they take from one to a few
minutes.

If you build with `BASE_PATH`, set it for the browser tests too.

GitHub Actions runs all of this on every push ([`ci.yml`](.github/workflows/ci.yml)). A second workflow
publishes the site to GitHub Pages ([`pages.yml`](.github/workflows/pages.yml)).

## Limits

- The fit rules are averages. They do not know about injuries, flexibility or an existing bike.
- The stock sizes on the page are typical numbers, not those of a real brand.
- The first 3D picture takes about ten seconds on a slow phone with a slow connection. The drawing is shown until then.
- The browser tests run in Chromium only.
- Three.js prints a warning that `Clock` is deprecated. It comes from React Three Fiber.

## Licence

The code is under the [MIT licence](LICENSE). The fonts, [Anybody](https://github.com/Etcetera-Type-Co/Anybody) and
[Hanken Grotesk](https://github.com/marcologous/hanken-grotesk), are under the SIL Open Font License 1.1
and come from Fontsource packages.
