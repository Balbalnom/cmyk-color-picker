# color-exp

A CMYK colour picker that shows colours as printed halftone ink. The colour, render and UI modules are stubs for now, so the page shows an empty stage and panel.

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
- `src/render/`: draws the stage canvas and reports picked swatches
- `src/ui/`: controls panel and saved state
- `src/main.ts`: holds the app state and connects the modules
