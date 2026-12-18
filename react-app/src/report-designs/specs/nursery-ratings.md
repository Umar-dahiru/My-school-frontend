# Nursery Ratings — design spec

Sample image filename: sample 2 not supplied; palette and geometry are provisional interpretations of the written brief.

1. Left-aligned school name and green term pill: 12%.
2. Tinted student information band with optional photo: 12%.
3. Two side-by-side growth/rating tables: 24%.
4. Learning-area, grade and remark table: 25%.
5. Tinted comment cards: 12%.
6. One-line grading key, stamp and QR: 10%.
Palette (provisional): #267A62, tint #E7F3ED, zebra #F2F8F4, border #C6DED1, ink #244238, muted #668075, white #FFFFFF.
Font: Helvetica; school name 13pt, pill 8pt, body 8–10pt. Rows 16–20pt.
Columns: Learning area, Grade, Remark; equal flexible weights 2.2, .8, 1.8. Rating tables: Skill, Rating.
Variants: nursery-pill header, tinted-photo-band info, hidden numeric summary, learning-areas table, text ratings, tinted comments, stamp-qr signatures, key-line footer.
Decor: optional photo, stamp and QR; no watermark or border by default.
Levels: nursery only; no numeric scores or positions. Trait lists and rating labels come from settings/data.
Optional: QR, stamp, photo placeholder, custom learning areas.
Edge cases: no numeric subject table; empty learning areas omitted; long skill labels wrap in the skill cell; missing photo placeholder only when enabled; missing ratings display Not assessed only for configured traits.