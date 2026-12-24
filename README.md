# cmyk-color-picker

A CMYK colour picker that shows colours as printed halftone ink. A slowly turning colour cube is divided between the colours: each one gets the part of the cube nearest to it, as a see-through shape with rounded corners, printed as cyan, magenta, yellow and black dots on grey paper. Where shapes overlap, their cyan, magenta and yellow add up, and their black builds up more slowly.

- Set the current colour with the CMYK sliders or a hex value. A small marker with a rim of bare paper and a dark outline shows its place in the cube, or the spot you clicked.
- Drag the picture to turn it. Click a spot to load the colour printed there, with overlapping shapes mixed. The cube holds still while the mouse or pen is over the picture.
- Save colours as named swatches. They share the cube with the 16 built-in ones.
- Change the dot size, grain and misregistration, or stop the spin.

The browser remembers the current colour, saved swatches and settings in localStorage. The picture needs WebGL2.

This is a print look, not a colour-accurate proof. The ink colours are a match by eye and the app uses no colour profile, so do not use it to predict how a real press will print.

## Commands

- `npm install`
- `npm run dev`: start the dev server
- `npm run typecheck`
- `npm test`
- `npm run build`: write the site to `dist/`

## Layout

- `src/types.ts`: types shared by every module
- `src/inks.ts`: ink colours and default print settings
- `src/color/`: colour conversion and the built-in palette
- `src/render/`: draws the picture and reports the colour at a clicked spot
- `src/ui/`: controls panel and saved state
- `src/main.ts`: holds the app state and connects the modules

## Credit

The look follows a video by [Mrmo Tarius](https://x.com/MrmoTarius/status/1790030215722246425). The built-in palette is [DawnBringer 16](https://lospec.com/palette-list/dawnbringer-16).
