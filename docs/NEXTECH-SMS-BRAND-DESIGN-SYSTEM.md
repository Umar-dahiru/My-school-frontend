# NEXTECH SMS — Interface Brand System

**Source:** NEXTECH Brand Identity Guidelines, pages 7–9 and 31  
**Applies to:** Nextech SMS authenticated application UI and its shared component styles  
**Status:** Implemented in the frontend testing branch

## Official brand palette

| Token | HEX | Intended use |
|---|---|---|
| Primary Blue | `#2563EB` | Primary actions, active navigation, headings and key highlights |
| Secondary Navy | `#0B2D6B` | Sidebar, dark surfaces and strong title treatments |
| Accent Blue | `#38BDF8` | Restrained accents, decorative details and graphics; not small text on white |
| Success Green | `#10B981` | Success states only |
| Neutral Grey | `#6B7280` | Secondary text on light surfaces |
| Light Grey | `#F3F4F6` | Page backgrounds and quiet panels |
| White | `#FFFFFF` | Cards, content surfaces and negative space |

Recommended visual balance: approximately 60% white/light grey, 30% blue/navy and 10% accent/supporting colours. This is a composition guide, not a rigid per-screen formula.

## Typography

- **Montserrat** — page titles, section headings and prominent labels; use semibold/bold weights.
- **Inter** — body text, interface controls, tables, forms and supporting copy; use regular/medium weights.
- **Fallbacks** — Arial or system sans-serif.

## Product UI application

- Use Primary Blue for the dominant action on a screen; reserve destructive actions for semantic danger styling.
- Use Secondary Navy for the persistent sidebar and selected dark surfaces.
- Use Accent Blue sparingly. Do not use it for small text on white backgrounds.
- Use Success Green only for successful/completed states; retain separate warning and error semantics.
- Keep the majority of the interface light, with clear whitespace, left-aligned content and one primary focal point per section.
- Use simple, rounded outline icons with consistent stroke weight.
- Maintain readable contrast, visible keyboard focus, responsive layouts and reduced-motion support. Accessibility takes precedence over decorative colour use.
- In dark mode, preserve the same brand identity while adjusting surfaces and text for contrast; do not simply invert the light palette.

## Implementation notes

The shared authenticated UI tokens live in `css/style.css`. The dashboard shell loads Montserrat and Inter from Google Fonts. The public landing page already uses the same official colour values and typefaces in `css/landing.css`.

The palette replaces the previous provisional blue value. No logo artwork has been recoloured or recreated. Use the approved logo files and their supplied light/dark variants; follow the clear-space and minimum-size rules in the full guideline.

## Reference

NEXTECH Brand Identity Guidelines:
- Page 7 — colour values and usage balance
- Page 8 — typography
- Page 9 — iconography, imagery and layout
- Page 11 — logo contrast on backgrounds
- Page 31 — brand voice and co-branding
