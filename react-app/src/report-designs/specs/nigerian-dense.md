# Nigerian Dense — design spec

Sample image filename: sample 3 not supplied; palette and geometry are provisional interpretations of the written brief.

1. Centred school header with logo left and optional photo right: 12%.
2. Boxed report title and level pill: 6%.
3. Compact identity, class, term and attendance fields: 15%.
4. Cognitive assessment table: 38%.
5. Grading-scale box: 7%.
6. Affective and psychomotor dot-rating tables side by side: 10%.
7. Teacher/head-teacher remarks, signatures and dates: 12%.
Palette (provisional): green #245746, gold #A77C32, zebra #F3F6F3, border #AAB9B0, ink #202A24, muted #59675F.
Font: Times-Roman; school name 13pt, title 10pt, body 8–9pt. Compact rows 16–18pt.
Columns: S/N, Subject, CA1, CA2, Exam, Total, Grade, Position, Remark; weights .45, 2.5, .55, .55, .75, .7, .55, .7, 1.25.
Variants: serif-centred header, dense-fields info, compact-key summary, cognitive table, dots ratings, ruled comments, image-or-line signatures, date-line footer.
Decor: thin page border; no watermark/bottom band by default; logo/photo in header.
Levels: primary and secondary. Nigerian A–F key is default; aggregates/divisions optional only.
Optional: class average, subject position, teacher initials, QR, stamp, photo.
Edge cases: long names reduce font to 8pt; 15+ subjects trigger compact mode and bottom-group continuation; missing photo/logo gracefully omitted; no empty rows; all cells vertically centred.
