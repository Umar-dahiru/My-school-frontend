# Report-card designs

Designs are code-defined presets. Templates remain editable JSON and report data remains independent.

## Add a design (six steps)

1. Write `specs/<id>.md` from the supplied sample, recording regions, palette, typography, table geometry, variants, optional features and edge cases.
2. Add one design module in this folder. Define tokens, block variant names, level support, page decoration and default section order. Do not put business logic or executable user content in a design.
3. Reuse registered block variants. Add a renderer component only when an existing variant cannot satisfy the design.
4. Add fixtures for 10, 14 (including three incomplete), 15 (with both development domains), nursery learning areas, long names, missing images and incomplete results. Render through `generatePdfBlob`.
5. Inspect every page rasterized with PDF.js and save the images under `screenshots/<id>/`. Record any planned continuation-page behaviour.
6. Register the module in `registry.js`, add resolver and schema tests, and verify the gallery preview and both individual and class downloads.

The PDF renderer remains client-side with `@react-pdf/renderer`. The Worker must return JSON only. Fonts are built-in PDF fonts (Helvetica or Times-Roman); externally fetched fonts are not supported.

## Current phase-one designs

- `classic-green`: approved traditional green report.
- `modern-banner`: banner, photo and stat-strip layout.
- `nursery-ratings`: early-years descriptive ratings and learning areas.
- `nigerian-dense`: compact serif cognitive-assessment layout.

Sample screenshots have not yet been attached to this repository, so the initial palettes and proportions are design interpretations of the written briefs. Replace those approximations with measured sample values when the reference images are supplied.

## Known limits

- Arabic and other complex-script shaping requires an embedded font; built-in Helvetica and Times-Roman do not provide reliable Arabic shaping.
- Remote images must permit CORS fetches. Failed or blocked images are omitted or replaced by the enabled placeholder.
- QR verification requires a server-issued opaque token and a JSON verification endpoint; the client must not invent or expose private student data in the QR payload.
- Page thumbnails are raster previews and are cached by design, theme, logo and fixture version.
