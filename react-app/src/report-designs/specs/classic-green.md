# Classic Green — design spec

Sample image filename: not supplied; based on the approved existing report layout and written phase-one brief.

1. School header and logo: approximately 11% page height; logo left, school name centred.
2. Rounded title bar: approximately 5%; green title and term/session.
3. Student identity grid: approximately 10%; bordered cells, four columns on desktop.
4. Subject results: approximately 30%; green header, alternating pale-green rows.
5. Performance, attendance and grade key: approximately 13%; three aligned tables.
6. School summary and optional development tables: approximately 12%; school summary narrows from the right when both domains are enabled.
7. Comments and signatures: approximately 13%; bordered comments and signature line.
8. Footer: remaining space; thin green rule.

Palette (initial interpretation): accent #1B7A66, dark #0F4C40, zebra #F4FAF8, border #B7D0C6, ink #1F2D28, muted #5A6F66, white #FFFFFF.
Font: Helvetica; school name 12–13pt, section title 9pt, body 8–10pt. Table rows 18–24pt according to fit mode.
Columns: No., Subject, CA1, CA2, CA3, Exam, Total, Grade, Remark. Weights 0.55, 3.0, 0.7, 0.7, 0.7, 0.8, 0.8, 0.7, 1.5; resolver normalizes to content width.
Variants: classic header, grid info, three summary tables, zebra results, text ratings, boxed comments, line signatures, rule footer.
Decor: no border, watermark or band; photo/QR/stamp optional and off by default.
Levels: nursery may enable rating and learning-area sections; primary and secondary retain the cognitive subject table.
Optional: photo, QR, stamp, watermark, custom fields, development tables.
Edge cases: long names shrink to fit; 15+ subjects use compact rows and bottom-group continuation; missing images are omitted; missing scores display em dash; no empty subject rows.