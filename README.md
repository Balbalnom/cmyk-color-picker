# color-exp

A CMYK colour picker that shows colours as printed halftone ink. Each colour is a see-through blob in a slowly turning cube, printed as cyan, magenta, yellow and black dots on grey paper. Where blobs overlap, their inks add up.

- Set the current colour, the largest blob, with the CMYK sliders or a hex value.
- Drag the picture to turn it. Click a blob to load its colour.
- Save colours as named swatches. They join the 16 built-in ones in the picture.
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
- `src/render/`: draws the picture and reports clicked blobs
- `src/ui/`: controls panel and saved state
- `src/main.ts`: holds the app state and connects the modules

## Credit

The look follows a video by [Mrmo Tarius](https://x.com/MrmoTarius/status/1790030215722246425). The built-in palette is [DawnBringer 16](https://lospec.com/palette-list/dawnbringer-16).
