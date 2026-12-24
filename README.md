# cmyk-color-picker

A CMYK color picker that shows colors as printed halftone ink. A slowly turning color cube is divided between the colors: each one gets the part of the cube nearest to it, as a see-through shape with rounded corners, printed as cyan, magenta, yellow and black dots on grey paper. Where shapes overlap, their cyan, magenta and yellow add up, and their black builds up more slowly.

- Set the current color with the CMYK sliders or a hex value. A small marker with a rim of bare paper and a dark outline shows its place in the cube, or the spot you clicked.
- Drag the picture to turn it. Click a spot to load the color printed there, with overlapping shapes mixed. The cube holds still while the mouse or pen is over the picture.
- Save colors as named swatches. They share the cube with the 16 built-in ones.
- Change the dot size, grain and misregistration, or stop the spin.

The browser remembers the current color, saved swatches and settings in localStorage. The picture needs WebGL2.

This is a print look, not a color-accurate proof. The ink colors are a match by eye and the app uses no color profile, so do not use it to predict how a real press will print.

## Commands

- `npm install`
- `npm run dev`: start the dev server
- `npm run typecheck`
- `npm test`
- `npm run build`: write the site to `dist/`

## Layout

- `src/types.ts`: types shared by every module
- `src/inks.ts`: ink colors and default print settings
- `src/color/`: color conversion and the built-in palette
- `src/paints/`: sets of real paints
- `src/render/`: draws the picture and reports the color at a clicked spot
- `src/ui/`: controls panel and saved state
- `src/main.ts`: holds the app state and connects the modules

## Paint data

`src/paints/` holds sets of real model paints: Mr. Color, Aqueous Hobby Color and the metallic lines from Mr. Hobby, and Tamiya X and XF. A set has at most 64 paints, so the larger lines are split by code. The codes, names and color values come from [miniature-paints](https://github.com/Arcturus5404/miniature-paints) by Rick Fleuren (MIT, notice in `public/paint-data-license.txt`). The finishes come from the makers' own charts and product pages, and from Tamiya's US and German sites. Semi-gloss counts as gloss.

The colors are approximate. They can differ from the paint in the jar and from a printed chart. Some paints are left out, for example clear ones and ones whose color or finish could not be confirmed.

This app is not connected to or endorsed by GSI Creos (Mr. Hobby) or Tamiya.

## Credit

The look follows a video by [Mrmo Tarius](https://x.com/MrmoTarius/status/1790030215722246425). The built-in palette is [DawnBringer 16](https://lospec.com/palette-list/dawnbringer-16).
