# Pennyfield look: research and definition (2026-12-12)

Owner's brief:
- Dark only.
- Monochrome, like Uber and Stable Money.
- No colour choices, no "disco" colours.
- Premium, efficient scrolling, good icons, motion.

Sources:
- App Store screenshots of 24 apps (sheets in `/home/dev/ui-inspo/sheets/`, local only).
- The web, with links at the end.

## 1. What the premium dark apps share

| App | What makes it premium |
|---|---|
| Uber | Black and white only (Base: "3 main colours: white, black, an accent"). Solid black or white full-width buttons, small radius. Bold custom face (Uber Move). Flat lists with thin rules, no cards. Icons are plain glyphs in grey circles. |
| Robinhood | Warm near-black canvas and white type in a custom grotesk. Big numbers in regular weight, not bold. One neon signal colour, used only for the chart and the main button. Tiny timeframe chips. No shadows, no borders. |
| Cash App | Black and white plus one brand green. Big round pill buttons. Huge bold amount on the keypad screen. Plain line icons. |
| Stable Money (owner's screenshot) | Line icons in the tab bar, with a short bar on top of the active tab. Charcoal buttons. Bold italic numbers. Lots of space. |
| Opal (Apple Design Award 2025) | Dark glass and depth. Big light numbers. One cool tint. |
| Fold, CRED | One brand colour plus black. CRED's NeoPOP: "simple typography built specifically to highlight numbers". |

**Definition: monochrome plus a signal.** Black, white and 3 to 4 greys carry the whole interface. Green and red appear only on money that went up or down, never on chrome. There is no theme colour.

## 2. Pennyfield Dark: the spec

### Colour (fixed, no picker)
| Token | Value | Use |
|---|---|---|
| `bg` | `#000000` | Page. True black suits OLED, as in Uber and Robinhood. |
| `surface` | `#141416` | Cards and grouped lists. One step up, no border. |
| `elevated` | `#1E1E21` | Sheets, menus, keypad keys, chips. |
| `fill` | `#2A2A2E` | Icon tiles, pressed rows, segmented track. |
| `separator` | `rgba(255,255,255,0.08)` | Hairlines inside cards. |
| `text` | `#FFFFFF` | Primary. |
| `textSecondary` | `rgba(235,235,245,0.6)` | Labels and subtitles. |
| `textTertiary` | `rgba(235,235,245,0.3)` | Axis labels and hints. |
| `accent` | `#FFFFFF`, with `onAccent` `#000000` | Primary buttons, selected states, chart line. |
| `income` | `#30D158` | Money in and gains only. |
| `expense` | `#FF453A` | Overdue and losses only. Spending itself stays white. |
| category marks | white at 100/72/52/36/24% | Chart segments and legend dots. |

### Type
- **One face for everything.** Pick one:
  - SF Pro: native, free, already used.
  - Geist (OFL, by Vercel): modern grotesk, with Geist Mono for figures.
  - Inter Display (OFL).
- **Hero numbers:** 44–54pt in semibold (600), tight tracking (−1.6 to −2). Medium looked thin at this size.
  - The currency sign is 60% of the digit size and 60% opacity. Decimals are also 60% size.
  - Always tabular figures.
- **Sizes:** screen title 28 bold; section title 20 bold; row title 16 medium; row subtitle 13 regular secondary; caption 12.
- **Case:** no caps labels anywhere. Sentence case only.

### Shape and space
- **Radii:** 20 for cards, 14 for tiles and keys, full pills for buttons and chips.
- **Grid:** 4pt. Page gutter 16. Block gap 32. Title-to-card gap 12.
- **Separation: Glass** (chosen 2026-12-12 over flat, outline and graphite). Cards are 5% white with an 8% white hairline on true black, and a faint `#1A1E27` glow sits behind the top of each tab. Rows inside a card are `#0D0E11`. No shadows. There is no look switch in Settings.
- **Rows:** 56pt min height. Tile 36pt. Hairline inset from the text, not from the edge.

### Icons
- **One family, one style.**
  - Category tiles: filled glyph, white on `fill`, 36pt squircle.
  - Tab bar and header: thin line glyphs.
  - Candidate sets: Phosphor (6 weights, Thin to Fill, so one family covers line and filled), Hugeicons, or SF Symbols via `expo-symbols`.
- **Tab bar:** line icon when idle, filled when active, white tint, no colour.

### Buttons and controls
- Primary: white pill, black label, 52pt tall, full width.
- Secondary: `elevated` pill, white label.
- Text links: white, medium weight, no accent colour.
- Segmented control: `fill` track with an `elevated` thumb, white text.
- Add keypad: keys on `elevated`, no rims. Save is the only white key, at 40% when it can't save.

### Motion (Reanimated 4)
- Springs: damping 20, stiffness 220, no overshoot on layout. A small overshoot only on the press-release of the main button.
- Numbers roll digit by digit when they change: `number-flow-react-native`, or our `AnimatedNumber`.
- Press: scale to 0.97 and back. Haptic only on save, delete and chart scrub ticks.
- Tab bar: native iOS 26 minimise-on-scroll. The active icon swaps line to fill.
- No skeletons, no spinners: the data is local.

### Charts
- White line or bars on black, with one 8% gridline at most and labels in 11pt regular tertiary.
- The selected bar is white and the rest are 24% white.
- Scrub to read values, with a haptic tick.

## 3. Libraries and open-source projects

| Need | Pick | Why | Cost to adopt |
|---|---|---|---|
| Component kit | **HeroUI Native** (v1 stable March 2026) | Built on exactly our stack: Uniwind, Tailwind v4 and Reanimated 4. 100+ typed components, no native modules, theme via CSS variables. | Medium: swap our `@pennyfield/ui` primitives screen by screen. |
| | React Native Reusables (shadcn for RN) | Our `src/kit/ui` already follows it (`components.json`, `@rn-primitives`). Copy-in, so we own the code. | Low: we are already on it. |
| | gluestack-ui v5 | NativeWind-based, so it would fight Uniwind. | High: skip. |
| Animation | Reanimated 4 (have), Gesture Handler (have), Skia (have) | The base every premium RN kit uses. | None. |
| Animated pieces | NativeAnimation/react-native-animations (12 copy-in components), ogulcanbagatir/rn-animated-components (MIT), enzomanuelmangano/demos | Copy-in references for toggles, buttons and loaders. | Low, copy only what we need. |
| Number roll | `number-flow-react-native` (MIT, NumberFlow port, View and Skia renderers) | The rolling-digits effect premium fintech apps use. | Low. |
| Sheets | `@lodev09/react-native-true-sheet` | Real `UISheetPresentationController` with Liquid Glass on iOS 26. | Native build, so it waits for the next native release. |
| Glass | `expo-glass-effect` (Expo SDK) | Liquid Glass for 1–2 floating controls, such as the Add button. | Native module, so it waits for a native build. |
| Icons | `phosphor-react-native` (we already use Phosphor fill) or Hugeicons | Phosphor's weights let one family cover both line and filled. | Low. |
| Fonts | Geist or Inter via `expo-font` | A custom face is the biggest single "premium" signal after colour. | Low, OTA-safe once the font is bundled. |

## 4. What changes in Pennyfield

1. Lock the palette above in `@pennyfield/theme` as the only theme. Remove the accent, palette, category-colour and look switches and their settings code. Done: Settings keeps only the icon style (Tile or Line).
2. Shared primitives first, so screens inherit them:
   - `Text` (type scale), `Amount` (small sign and decimals), `Card` (flat steps)
   - `Button` (white pill), `Chip`, `SegmentedControl`, `IconTile`, `Keypad`
   - `SectionHeader`, `DaySectionHeader`, charts
3. Then screens in this order: Add sheet, Home, Activity, Insights, Settings, Advanced.
4. Native-only items (TrueSheet, glass Add button) wait for the next native build. Everything else ships over the air.

## 5. Shared kit

The theme, ui, icons, motion, money and config packages are also published as the public repo [thenetaji/ui](https://github.com/thenetaji/ui) under the `@thenetaji/*` scope, for reuse in Pawse. Pennyfield still uses its own `@pennyfield/*` copies until it switches over.

## 6. Investments page (2026-12-13)

Owner's brief: it doesn't match the rest of the app and has too many options. "Need the money by a date" is cut.

Seen in App Store screenshots:
- **Public:** one portfolio value, and Income as one bar chart of payouts by month, with "est. income" and "received to date".
- **WintWealth:** "Track all your repayments" is a plain timeline: date, amount, and whether it is interest or principal.
- **Wealthfront:** a big value with a small chart over a plain holdings list.

None of them put tools or settings on the portfolio page.

Layout, top to bottom:
1. **Hero:** "Invested", the amount, and one secondary line: "+$76 earned · 5.9% average · all back by Dec 2027". No box and no pill.
2. **Income:** monthly payout bars for the next 12 months, the same chart style as Activity, in white. The line above says the next payout and when.
3. **Holdings:** rows like Home's. A grey tile, the name in medium weight, and "Bond · 6.8% · back May 2027" under it. On the right, the amount in white and "+$283 to come" in grey.
4. **Coming up:** the next 3 payouts as a timeline (date, name, interest or principal, amount). "See all" opens the full list.
5. **One tip** at most, with a grey tile and no amber.
6. **Details:** one row that opens a page with Split, Interest by year, Tax by year (with the tax slab), the TDS warning, Closed, and Import bond reports.

Green is for money that came in. Amounts still to come are white or grey.

## Sources
- [Uber Base design platform](https://www.uber.com/in/ur/careers/design/work/design-platform/) · [Uber dark mode story](https://eng.uber.com/blog/from-light-to-dark-the-story-behind-dark-mode/)
- [CRED NeoPOP](https://cred.club/neopop) · [CRED design philosophy](https://analyticsindiamag.com/it-services/creds-design-philosophy)
- [Material dark theme](https://m2.material.io/design/color/dark-theme) · [LogRocket dark mode practices](https://blog.logrocket.com/ux-design/dark-mode-ui-design-best-practices-and-examples/)
- [HeroUI Native releases](https://heroui.com/docs/native/releases) · [Best RN UI libraries 2026, motionary](https://motionary.dev/blog/best-react-native-ui-libraries-2026) · [LogRocket RN UI libraries](https://blog.logrocket.com/best-react-native-ui-component-libraries/)
- [NativeAnimation components](https://github.com/NativeAnimation/react-native-animations) · [rn-animated-components](https://github.com/ogulcanbagatir/rn-animated-components) · [enzomanuelmangano/demos](https://github.com/enzomanuelmangano/demos)
- [number-flow-react-native](https://socket.dev/npm/package/number-flow-react-native) · [TrueSheet](https://www.npmjs.org/package/@lodev09/react-native-true-sheet) · [Expo liquid glass sheets](https://expo.dev/blog/how-to-create-apple-maps-style-liquid-glass-sheets)
- [Expo: moving away from vector icons](https://expo.dev/blog/moving-away-from-expo-vector-icons) · [Hugeicons RN libraries](https://hugeicons.com/blog/development/best-react-native-icon-libraries)
