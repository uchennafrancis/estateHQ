---
name: estateHQ(ptms)
description: White cards on a cool blue-grey canvas, with colour reserved for meaning
colors:
  canvas: "#e8ecf4"
  well: "#f4f6fa"
  line: "#e2e7f0"
  ink: "#18181b"
  body: "#465065"
  muted: "#5d687d"
  brand: "#5b46e8"
  brand-deep: "#4733c9"
  brand-wash: "#efedfd"
  officer-deep: "#2c6b77"
  officer-wash: "#e6f1f3"
  owner-deep: "#94500a"
  owner-wash: "#fdf1e1"
  good: "#14694d"
  good-wash: "#e3f5ed"
  bad: "#b4213f"
  bad-wash: "#fdebee"
  warn: "#8a4b08"
  warn-wash: "#fdf1e1"
typography:
  headline:
    fontFamily: "Plus Jakarta Sans Variable, system-ui, sans-serif"
    fontSize: "clamp(1.5rem, 1.2rem + 1.2vw, 2.1rem)"
    fontWeight: 800
  title:
    fontFamily: "Plus Jakarta Sans Variable, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 700
  body:
    fontFamily: "Plus Jakarta Sans Variable, system-ui, sans-serif"
    fontSize: "14px"
  label:
    fontFamily: "Plus Jakarta Sans Variable, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 600
rounded:
  control: "0.75rem"
  card: "1.5rem"
  pill: "9999px"
components:
  button-dark:
    backgroundColor: "{colors.ink}"
    textColor: "#ffffff"
    rounded: "{rounded.pill}"
  badge-owner:
    backgroundColor: "{colors.owner-wash}"
    textColor: "{colors.owner-deep}"
    rounded: "{rounded.pill}"
  input:
    backgroundColor: "{colors.well}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
---

# Design System: estateHQ(ptms)

## Overview

A calm working tool. White cards sit on a cool blue-grey canvas, and strong colour marks the one thing that needs attention. Tokens live in `frontend/src/index.css` and shared components in `frontend/src/components/ui.tsx`.

## Colors

Colour carries meaning, so reuse it only for that meaning.

- **Violet (`brand`):** the product, links, focus, and the most urgent card on a page.
- **Teal (`officer`):** officers and sublets.
- **Amber (`owner`):** the 100-year owner.
- **Red, amber and green (`bad`, `warn`, `good`):** owed or overdue, due soon, and settled. Words always say it too.
- **Chart colours** use the `chart-` tokens.

## Typography

One family, Plus Jakarta Sans. Hierarchy comes from weight and size. Figures use tabular numerals (`tnum`).

## Layout

On wide screens the navigation sits on the right (15rem). Below 1024 px it becomes a menu. Cards are 16 px apart and pages are at most 1480 px wide. Long lists are rows with dividers, not grids of cards.

## Elevation & Depth

One soft shadow (`shadow-card`) on cards. Panels inside a card use the `well` tint, with no second shadow.

## Shapes

Cards are 1.5rem, inputs 0.75rem. Buttons, badges and filters are pills.

## Components

- **Button:** `dark` for a page's main action, `plain` for the rest, `quiet` for minor ones, `danger` for ending or voiding. `small` buttons are 36 px, and 44 px on touch screens.
- **TenureBadges:** owner and occupant side by side. Use it wherever a unit is listed.
- **Facts:** a comma-separated line that never splits a phone number.
- **Form, Modal, Ready:** handle pending, error, focus and loading states. Use them rather than writing new ones.

## Do's and Don'ts

### Do:
- **Do** show rent and maintenance as two figures.
- **Do** add a token before using a new colour.
- **Do** name the person or unit in each row button's accessible label.

### Don't:
- **Don't** write hex colours in components.
- **Don't** rely on colour alone for a status.
- **Don't** add movement that ignores the reduced-motion setting.
