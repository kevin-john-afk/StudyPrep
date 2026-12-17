# Desktop (PC) UI review — StudyPrep

Reviewed against your screenshot at **1318 × 614** (Settings tab, dark theme) and the layout code in
`src/hooks/responsive.js`, `src/screens/SettingsScreen.js`, `src/screens/StudyDashboard.js`.
Nothing here is committed. Ordered by impact per hour of work.

Breakpoints already in the code: `phone < 600`, `tablet 600–1023`, `desktop ≥ 1024`, `wide ≥ 1280`.
`contentMaxWidth` is 1160 at `wide`, `pagePadding` is 56 at ≥ 1200.

---

## The three things that actually look wrong

### 1. The bottom tab bar spans the whole window — 84% of it is empty

Your nav has 5 items across ~1288px: they land at x ≈ 166, 414, 662, 910, 1159 — **248px apart** for ~40px of content each.

`src/screens/StudyDashboard.js:2423` `bottomNav` is `position: absolute; left: 12; right: 12; height: 68`.

Two fixes, pick one:

```js
// A. Keep it at the bottom, but stop it stretching (1 line, zero risk)
bottomNav: { /* … */ maxWidth: 520, alignSelf: 'center' }

// B. Desktop only: turn it into a left rail (bigger change, best result)
bottomNav: { ...(desktop
  ? { top: 16, bottom: 16, left: 16, right: 'auto', width: 208,
      height: 'auto', flexDirection: 'column', borderRadius: 18 }
  : { left: 12, right: 12, bottom: 10, height: 68, flexDirection: 'row' }) }
```

With B you also gain ~90px of vertical space on every screen, which your 614px-tall window badly needs.

### 2. Settings cards are 1160px wide and the content uses 30% of them

Same card, same 14px padding, same 11px name and 9px role — the phone layout was simply stretched.
The row of each person ends around x ≈ 360 inside a card that ends at x ≈ 1180.

```js
// SettingsScreen.js:150
maxWidth: layout.desktop ? 720 : layout.contentMaxWidth
```

720px is the sweet spot for a single column of settings rows. If you'd rather keep the width, use it:
put the cards in **two columns** (`Appearance` + `Sound` + `Motion` left, `Cloud account` + `Your materials`
+ `About the developers` right). `layout.gridColumns` already computes 2–4 but nothing consumes it here.

### 3. Type is sized for a phone

The nav label is `fontSize: 8` (`bottomNavLabel`), member roles are 9, names 11. Thirty-one styles across the
app sit at `fontSize: 8`. At 1318px wide those read as footnotes, not as a settings screen.

Suggested desktop overrides (one `desktopText` block in `src/theme/designTokens.js`, applied by the same
`compactDashboard`-style pattern you already use):

| Element | Now | Desktop |
|---|---|---|
| Page title | 26 | 30–32 |
| Card title | 12 | 15–16 |
| Row name | 11 | 15 |
| Roles / meta | 9 | 12–13 |
| Tab label | 8 | 12 |
| Body / notices | 9 | 13–14 |

Minimum desktop body text should be **13px**; anything at 9px should be a badge, not a sentence.

---

## Second tier — worth doing, still cheap

4. **Developer rows in a grid.** 7 people in one narrow column inside a wide card. On `≥1024`, two columns
   (`widthForColumns(2)`) with 44px avatars instead of 34px fills the card and halves the height.
5. **Sticky page header.** Settings is now taller than a laptop window; a sticky bar with "Settings" + jump
   links (Appearance / Sound / Account / Team) saves scrolling. Pattern: `position: sticky; top: 0` on web,
   or an outer `View` outside the `ScrollView`.
6. **Drop the inner scroll frame on desktop.** Your screenshot shows content scrolling inside a rounded
   bordered box with the browser scrollbar outside it — two scroll contexts. Below 1024 the device frame is
   charming; on desktop let the page scroll and drop the border.
7. **Card density.** Card padding 14 → 20, gap 14 → 18, row height 44 → 52, dividers stay. Desktop has room;
   the current spacing reads cramped *and* sparse at the same time because padding and width disagree.
8. **Use the height you have.** Home already switches to `splitLayout` ≥ 960. Settings has no such mode; a
   two-column settings page is the same idea.
9. **PWA install prompt.** On desktop it should be a compact bottom-right card, not a full-width banner —
   desktop users install from the address bar.

## Third tier — web-native detail

10. **Pointer cursor.** There is no `cursor` declaration anywhere in `src/`. React Native Web does not add
    `cursor: pointer` to every Pressable; hover states exist (`hovered && styles.x`) but the cursor may not
    change, which makes clickable rows feel dead on a PC. Add `cursor: 'pointer'` to the shared
    `interaction` tokens used by pressables.
11. **Focus visibility.** Toggles draw a focus ring, most action buttons don't (`focused && interaction.focus`
    appears in only a few places). On a PC, tab-through is how people use a settings page.
12. **Keyboard.** `Esc` = back, `/` = focus the Library search field, `Enter` activates the focused row.
    Cheap to add once, big "this is a real app" signal in a defense.
13. **Scrollbar polish.** `scrollbar-gutter: stable` stops the layout jumping when the scrollbar appears;
    a thin styled scrollbar matches the dark theme.
14. **Line length for prose.** `About` text and notices (the Gemini disclaimer) should cap at ~65 characters
    per line — `maxWidth: 560` — otherwise long sentences stretch across 1100px.
15. **Selected tab emphasis.** `bottomNavItemSelected` is a faint `#f2eef9` fill. On desktop an indicator bar
    or a left border on the rail reads far better than a subtle tint.

---

## What not to change

- Mobile layout and spacing — it is tuned and looks right at phone widths. Every change above should be
  gated behind `layout.desktop`, so a phone in a 360px window renders exactly as it does today.
- The dark palette itself. The canvas/surface contrast is fine; the problem is scale, not colour.
- The developer card's structure. Photos, initials fallback and the middot role list are good; it only needs
  to be wider (grid) and bigger (type).

## Suggested order

1. `bottomNav` max-width (or the rail) — 30 min, fixes the most visible oddity.
2. Settings max-width 720 — 10 min.
3. Desktop type scale — 1–2 h, biggest perceived-quality jump.
4. Developer grid + 44px avatars — 1 h.
5. Sticky header, card density, cursor/focus — half a day, spread across screens.

`docs/desktop-mock.html` in this workspace shows the target look for steps 1–4 (left rail, 2-column cards,
desktop type). Open it next to your screenshot to compare. It is a static mock, not app code.
