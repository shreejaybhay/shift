---
version: alpha
name: VS Code
description: An editor-like shadcn/ui theme with a white stage, gray type, and a steady blue primary. by tweakcn.
colors:
  background: "#ffffff"
  foreground: "#333333"
  card: "#ffffff"
  primary: "#226bc0"
  primary-foreground: "#ffffff"
  secondary: "#f2f2f2"
  secondary-foreground: "#333333"
  muted: "#f2f2f2"
  muted-foreground: "#717171"
  accent: "#dde5f2"
  accent-foreground: "#333333"
  destructive: "#c51d28"
  border: "#e1e1e1"
  input: "#cecece"
  ring: "#226bc0"
  sidebar: "#f2f2f2"
  sidebar-foreground: "#333333"
  sidebar-primary: "#226bc0"
  chart-1: "#0023f6"
  chart-2: "#297613"
  chart-3: "#6c5019"
  chart-4: "#900007"
  chart-5: "#8c00a7"
  dark-background: "#1b1b1b"
  dark-foreground: "#cecece"
  dark-card: "#1f1f1f"
  dark-primary: "#226bc0"
  dark-secondary: "#2e2e2e"
  dark-muted: "#262626"
  dark-muted-foreground: "#808080"
  dark-accent: "#23272b"
  dark-border: "#383838"
  dark-sidebar: "#1f1f1f"
  dark-destructive: "#e24947"
typography:
  display:
    fontFamily: Inter
    fontSize: 48px
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Inter
    fontSize: 36px
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: -0.015em
  headline-md:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: 600
    lineHeight: 1.25
  body-lg:
    fontFamily: Georgia
    fontSize: 18px
    fontWeight: 400
    lineHeight: 1.65
  body-md:
    fontFamily: Georgia
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.65
  body-sm:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.5
  label-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.4
  sans-ui:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
  mono:
    fontFamily: ui-monospace
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.5
rounded:
  xs: 4px
  sm: 6px
  md: 8px
  lg: 10px
  xl: 14px
  full: 9999px
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  "2xl": 48px
  section: 64px
  gutter: 32px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    rounded: "{rounded.md}"
    padding: 12px
  button-secondary:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.secondary-foreground}"
    rounded: "{rounded.md}"
    padding: 12px
  button-outline:
    backgroundColor: transparent
    textColor: "{colors.foreground}"
    rounded: "{rounded.md}"
    padding: 12px
  card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.lg}"
    padding: 24px
  input:
    backgroundColor: "{colors.background}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.md}"
    padding: 12px
  sidebar:
    backgroundColor: "{colors.sidebar}"
    textColor: "{colors.sidebar-foreground}"
---

# VS Code

A premade shadcn/ui theme by [tweakcn](https://tweakcn.com). Install tokens with `npx shadcn@latest add @shadcnblocks/theme/vs-code`, then keep this DESIGN.md in the project root (or `.agents/`) so coding agents stay on-brand.

## Overview

VS Code is an editor theme: white stage, gray ink (`#333333`), and a blue primary (`#226bc0`) that stays put in dark mode. Surfaces step from `#ffffff` to `#f2f2f2`, then to `#1b1b1b` and `#1f1f1f` after dark.

It is **familiar, neutral, and blue**. It suits developer tools that should feel like an editor without copying a product logo.

**Inter** leads display and UI. **Georgia** is the reading face. **ui-monospace** is for code.

Emotional targets: workmanlike, cool, legible — never a rainbow editor, never a branded purple.

## Colors

- **Primary (`#226bc0`):** Editor blue — primary buttons and links. Pair with white text (`#ffffff`). Dark mode keeps `#226bc0`.
- **Accent (`#dde5f2`):** Quiet highlight (`#dde5f2`) with text `#333333` for selected chips.
- **Secondary (`#f2f2f2`):** Supporting actions and quiet structure. Text `#333333`.
- **Foreground (`#333333`):** Body text. Do not swap it for a random gray.
- **Background (`#ffffff`):** Page stage.
- **Card (`#ffffff`):** Content surfaces.
- **Muted (`#f2f2f2`):** Quiet chrome. Muted text is `#717171`.
- **Border (`#e1e1e1`):** Structural lines. Prefer these over heavy shadows.
- **Destructive (`#c51d28` / dark `#e24947`):** Errors only. Keep them distinct from the brand color when the hues differ.
- **Ring (`#226bc0`):** Focus ring.

Dark mode stage is `#1b1b1b`, cards `#1f1f1f`, foreground `#cecece`.

## Typography

**Inter** leads display and UI. **Georgia** is the reading face. **ui-monospace** is for code.

- **Display / headlines:** Inter SemiBold, tight tracking.
- **Body / reading:** Georgia Regular at 16–18px, line-height about 1.65.
- **UI chrome / labels:** Inter Medium or Regular. Sentence case.
- **Mono:** ui-monospace for code, tokens, and IDs.

Do not replace Georgia in long-form text with the UI sans, and do not set dense tables or nav entirely in the serif.

## Layout

Use the semantic stage, then cards, then one primary action.

- Base spacing is an 8px scale. Section rhythm is about 64px.
- Prefer a readable prose column (~65–75ch) and a wider shell (~1200px) for app chrome.
- One primary action per view.

## Elevation & Depth

Depth is **soft and short**. Let borders and a single filled button carry emphasis.

- Prefer semantic surfaces: background, then card, then the primary action.
- Dark mode elevates with the dark card color, not bright white borders.

## Shapes

Radius is **soft** — base `--radius` is `0.625rem` (10px). Controls stay rounded, not pills.

- Controls: about 8px.
- Cards: about 10px.
- Full pills only for chips and avatars.

## Components

Built for the shadcn/ui token contract. Prefer semantic tokens (`bg-primary`, `text-muted-foreground`) over raw hex in component code.

- **Primary button:** `#226bc0` fill, `#ffffff` label.
- **Secondary button:** `#f2f2f2` fill, `#333333` label.
- **Cards:** `#ffffff` surface, `#e1e1e1` border, padding about 24px.
- **Inputs:** stage or card fill, border `#e1e1e1`, focus ring `#226bc0`.
- **Sidebar:** `#f2f2f2` with `#333333` labels. Do not paint the whole nav in primary.
- **Charts:** `#0023f6`, `#297613`, `#6c5019`, `#900007`, `#8c00a7` in that order.

## Do's and Don'ts

**Do**

- Do keep the stage white in light mode and charcoal in dark mode.
- Do spend the blue on primary actions and links.
- Do keep Inter for UI and Georgia for longer reading.
- Do use ui-monospace for code.
- Do use shadcn semantic tokens instead of one-off hex in components.

**Don't**

- Don't flood backgrounds with the blue.
- Don't recolor the primary between light and dark.
- Don't put dark text on the blue primary.
- Don't invent extra brand colors when a token already exists.
