# StudyPrep — Defense Prep: Dark Mode Map + Likely React Questions

Everything below points at real files/lines in this repo. Line numbers are current as of `fb7f9c5`.

---

## Part 1 — "Where is dark mode?" (answer it in this order)

### 1.1 The 60-second spoken answer

> "Dark mode is a theme **token** system, not a per-screen colour switch. The palette lives in `src/designTokens.js`, mode state lives in the root component in `App.js`, the chosen theme is distributed through a React context in `src/ThemeRuntime.js`, and native primitives are wrapped so existing light-only styles get transformed at render time. The toggle is a row in `src/SettingsScreen.js`."

### 1.2 The chain, file by file

| Step | File:line | What it does |
|---|---|---|
| 1. Palettes | `src/designTokens.js:5` (`themes.light`), `:75` (`themes.dark`) | Two complete token sets. Dark is true-black canvas `#000000` + charcoal surfaces, `colorScheme: 'dark'`. |
| 2. Allowed modes | `src/designTokens.js:164` `themeOptions`, `:169` `isThemeMode()` | `light \| dark \| system`; `isThemeMode` is the validator used before **every** state write. |
| 3. Storage keys | `src/ThemeRuntime.js:8-9` | Native: AsyncStorage `@studyprep/theme-mode-v1`. Web: localStorage `studyprep.themeMode.v1`. |
| 4. Mode state | `App.js:736-744` | `useColorScheme()` for the OS setting; `useState(readWebThemeMode)` (lazy initialiser); `themeName = themeMode === 'system' ? systemThemeName : themeMode`; `theme = themes[themeName]`. |
| 5. Native hydration | `App.js:799-812` | Effect reads AsyncStorage **only on native** (`Platform.OS === 'web'` returns early), guarded by an `active` flag, sets `themeReady` when settled. |
| 6. Persist + change | `App.js:901-916` `changeThemeMode()` | Validates, sets state, writes localStorage (web) or AsyncStorage (native), and surfaces `themeSaveMessage` if the write fails. |
| 7. UI | `src/SettingsScreen.js:52-73` `AppearanceControls` | "Dark mode" + "Follow device appearance" rows; the control is a `Pressable` with `accessibilityRole="switch"` and a focus ring. Wired from `App.js:1385-1392`. |
| 8. Distribution | `App.js:2206-2213` | `<ThemeTransition themeName=… >` → `<ThemeProvider theme={theme}>` wrapping the whole app. |
| 9. Context | `src/ThemeRuntime.js:9-17` | `ThemeContext` defaults to the light palette; `useTheme()` is the consumer hook. |
| 10. Application | `src/ThemeRuntime.js:272-300` | `createThemedPrimitive` / `createThemedInteractivePrimitive` wrap RN primitives into `ThemedPressable`, `ThemedImage`, `ThemedAnimated`, `ThemedModal` (re-exported in `App.js:21-33`). In dark mode they transform style props; in light mode they return the primitive untouched. |
| 11. Browser chrome | `src/ThemeRuntime.js:365-380` `applyThemeToDocument()` | Sets `documentElement.dataset.theme`, `data-theme-mode`, `color-scheme`, background colour, and the `theme-color` meta tag. Called from `App.js:852`. |
| 12. Transition | `src/ThemeRuntime.js:330-350` `ThemeTransition` | Cross-fades via `Animated.Value` opacity on theme change; respects `src/useReducedMotion.js`. |

### 1.3 The one-sentence "why" for each design decision

- **Tokens, not conditionals** — screens never ask "am I dark?"; they use `theme.surface`, `theme.text`, etc.
- **Lazy initial state** — `useState(readWebThemeMode)` reads localStorage *before* the first paint, so the app never flashes light-then-dark on reload.
- **Derived `themeName`** — the mode (`system`) and the resolved theme (`dark`) are separate; storing both would let them drift.
- **Themed primitive wrappers** — dark mode arrived after ~3k lines of light-only `StyleSheet` code. Wrapping `Pressable`/`Image`/`Animated.View`/`Modal` once let dark mode ship without editing every screen. **Tradeoff worth admitting:** it's implicit magic, it costs one extra component layer per primitive, and you can't grep for "dark".
- **`theme?.name !== 'dark'` early return** — the default path (light) does zero prop transformation, so the wrapper is nearly free.

---

## Part 2 — Questions a React-heavy professor is most likely to ask

### Tier 1 — almost certain

**1. "Why `useState(readWebThemeMode)` and not `useState('light')` plus a `useEffect` to load it?"**
Because a lazy initialiser runs *before* the first render, so the stored theme is already correct on first paint. A `useEffect` runs after paint — you'd render light, then flip to dark: the classic theme flash. Caveat to mention: `readWebThemeMode` itself guards with `Platform.OS !== 'web'`, so on native it returns `'light'` and hydration happens in an effect instead (AsyncStorage is async and can't initialise synchronously).

**2. "You store `themeMode` but also compute `themeName`. Why two?"**
`themeMode` is user intent (`light | dark | system`); `themeName` is the resolved result. In `system` mode the user's choice is "follow the OS", and `useColorScheme()` can change at any time — deriving `themeName` each render means the UI reacts automatically with no state duplication.

**3. "Why a context instead of passing `theme` as a prop?"**
`App.js` renders screens that render cards that render icons. Threading `theme` through every intermediate component (most of which don't care) is prop drilling. Context plus wrapped primitives means a `Pressable` eight levels deep gets the theme for free.

**4. "When the theme flips, what re-renders?"**
Everything under `ThemeProvider`, because the context value changes. That's acceptable for a deliberate, rare user action. If it weren't, the fix is to split the provider (e.g. colour context separate from motion context) so fewer consumers invalidate.

**5. "Does `React.memo` prevent those re-renders?"**
No — and this is a favourite trap. A context change re-renders consumers even if their props are identical; `memo` only compares props. To skip work you'd have to stop consuming the context (pass a resolved colour) or split contexts.

**6. "Why `forwardRef` inside your themed wrappers?"**
Because the wrapper sits between the caller and the real primitive. Without `forwardRef` (`src/ThemeRuntime.js:273`, `:287`), any `ref` a screen attaches — focus management on `textActionRef`, scroll-to on lists — would be swallowed.

**7. "Hooks rules — where could this code break them and how do you avoid it?"**
`useTheme`, `useAudio`, `useReducedMotion` are all called unconditionally at the top of components. The wrappers are components (capitalised, invoked as JSX), not plain functions, specifically so they can hold hooks. If `createThemedPrimitive` were called *inside* another component it would create a new component type every render and remount the tree — it's called at module scope instead.

**8. "Show me your effect cleanup discipline."**
Three patterns in the codebase:
- `let active = true; … return () => { active = false; }` around async fetches, so a resolved promise can't set state on an unmounted/updated component (`App.js:799-812`, the APOD loader in `src/StudyDashboard.js`).
- Listener pairs removed symmetrically (`online`, `visibilitychange`, `NavigationContainer` subscription).
- `AbortController` + `clearTimeout` in `requestApodFeed()` (`src/StudyDashboard.js`) so a stalled request can't outlive the screen.
Also be ready for: *"What if the cleanup closure captures stale state?"* → use a ref (`accountPromptVisibleRef` in `App.js`) when a long-lived subscription needs the current value.

**9. "Your deps array — `[recentUnit?.id, wordDate, discoveryRefreshTick]`. Why not `[recentUnit]`?"**
Depending on the object re-fetches whenever the parent passes a new object identity even if the unit is the same. Depending on the id (a primitive) ties the effect to the actual meaning. `discoveryRefreshTick` is a deliberate manual trigger: bumping a counter is the simplest way to say "re-run this effect" on demand.

### Tier 2 — likely, be ready

**10. "Twenty-eight `useState` calls in one component before you reach `return`. Defend that."**
This is your weakest spot and he will find it. Defensible answer: `StudyPrepApp` is an orchestrator holding navigation, session and cross-screen state simultaneously; state is grouped by concern and lifted deliberately so it survives tab switches. Then show you know the upgrade path: `useReducer` for the navigation/flow cluster, custom hooks (`useProfileState`, `useMaterialsState`) to cut the component, or context slices. Do **not** claim it's ideal.

**11. "You have zero `useMemo` / `useCallback` in `App.js`. Is that a mistake?"**
For this app, mostly no: derived values are cheap (`themes[themeName]`, filtered arrays over small lists) and premature memoisation adds noise and its own bugs (stale deps). Say where it *would* matter: row renderers in long lists, callbacks passed into memoised children, expensive catalogue transforms — and that you'd add it with a profile, not by feel.

**12. "How do you handle platform differences?"**
Two mechanisms: file resolution — Metro picks `*.web.js` vs `*.native.js` (`readDocumentBytes`, `extractPdfText`, `extractImageText`) because PDF parsing/pickers differ per platform — and runtime `Platform.OS` branches for small differences (storage backend, document APIs, browser chrome).

**13. "Error boundaries — why is `AppErrorBoundary` a class?"**
Because there is no hook equivalent; `getDerivedStateFromError` / `componentDidCatch` are class-only. It catches render/lifecycle errors below it and shows a recovery screen instead of a blank white page.

**14. "Your persistence uses versioned keys (`@studyprep/theme-mode-v1`, `studyprep.pwaInstallDismissedAt.v2`). Why?"**
Schema changes then can't be misread by old data. Bumping the suffix is a cheap migration: unknown/old key is ignored, defaults apply, nothing has to be parsed defensively.

**15. "Service worker strategy?"**
`public/service-worker.js`: **network-first for navigations** with the cached app shell as fallback, then `offline.html`, then a hand-written inline offline screen so a failed navigation never yields a blank page. **Cache-first for hashed static assets** (`_expo/static/`, `assets/`, `icons/`), which is safe because the filename changes on every build. Cross-origin requests (e.g. NASA) are deliberately not intercepted. The precache list is generated by `scripts/postprocess-pwa.cjs`, and `public/pwa-boot-guard.js` covers the case where the JS bundle itself fails to load.

**16. "How do you test a React Native app?"**
Be honest and precise: `server/test/*` are real API tests (Express + in-memory model doubles) — 45 tests, 44 pass, 1 skipped. The client suites (`npm run test:*`, `node:test`) are **source-level guard tests**: they assert invariants across files (e.g. "the friend row passes `avatarDataUrl`", "the theme switch is a `role=switch`"), not component behaviour. They catch regressions cheaply without a DOM harness; behavioural coverage comes from manual/Playwright sweeps. Name the gap: no React Testing Library / no Jest component tests.

**17. "Accessibility in the theme UI?"**
The toggles expose `accessibilityRole="switch"` with `accessibilityState={{ checked }}` and a visible focus ring; icon-only buttons carry `accessibilityLabel`; `useReducedMotion` disables the theme cross-fade and other motion; interactive rows are ≥44px targets and the dark palette is checked for contrast.

**18. "Sizing/responsiveness?"**
`src/responsive.js` `useResponsiveLayout()` returns breakpoints and `widthForColumns`; the dashboard switches to a two-column "split" layout and compensates with `compact*` / `short*` style variants. That's why you see `compactDashboard && styles.xFit` patterns in the JSX.

### Tier 3 — security / backend (he may pivot here)

**19. "Where are passwords stored?"**
Nowhere in plaintext. `users.passwordHash` is a **bcrypt** hash (bcryptjs, cost 12) written at `server/src/app.js:417` and verified with `bcrypt.compare` at `:485`. The field is declared `select: false` in `server/src/models.js:12`, so a normal query never loads it — login explicitly opts in with `.select("+passwordHash +sessionVersion")` (`app.js:478-480`). Reset codes are stored hashed with an expiry (`models.js:14-16`). Sessions are JWTs (`server/src/auth.js`) with `issuer`, `audience`, 7-day expiry, and a `sessionVersion` claim so bumping the user's version invalidates old tokens. Rate limits: 8/15min auth, 6/15min password reset, 5/hour AI (`app.js:340-360`).

**20. "Why not store the token in localStorage on web?"**
If your answer is "we do", own it and name the tradeoff: `XSS` exposure vs `SameSite` cookie complexity; the upgrade is an httpOnly, Secure, SameSite cookie plus CSRF protection. Don't invent a claim you can't point to in code.

---

## Part 3 — Traps he might spring

- **"Wrap a new component around `ThemedPressable` and show me the theme."** It must be *inside* `ThemeProvider` (`App.js:2207`); outside, `useTheme()` returns the context default (light palette) — silent wrong colours.
- **"What happens if `themeMode` is garbage, e.g. `'purple'`?"** `isThemeMode()` rejects it at the boundary; `themes[themeName] || themes.light` also falls back defensively. Two layers.
- **"Why is `themes.dark` a big literal instead of computed from light?"** Explicit tokens: dark isn't a mechanical inversion — pure black canvas, raised charcoal surfaces, desaturated brand colours, different border/shadow treatment.
- **"Does dark mode invert images?"** No. Bitmaps (avatars, the APOD photo) keep their own pixels; only surface/tint/background props are transformed.
- **"StrictMode double-invocation?"** Mount effects run twice in dev; every async effect here is idempotent and cleans up, so the second run just refetches (extra request, no corruption). The fetch also has `cache: 'no-store'` and a single retry, so it's bounded.
- **"What breaks if `window` is undefined?"** Every web-only path is behind `typeof window !== 'undefined'` / `typeof document !== 'undefined'` (`ThemeRuntime.js:355`, `:366`).

---

## Part 4 — Two-minute live demo of dark mode

1. Open the app → **Settings** tab.
2. Point at the **Appearance** block: *"two switches — `Dark mode` and `Follow device appearance` — both `role=switch`"* (`src/SettingsScreen.js:52-73`).
3. Flip **Dark mode**. While it flips, say: *"state changes in `App.js:901`, persisted to localStorage on web / AsyncStorage on native, then `applyThemeToDocument` syncs the browser chrome and `ThemeTransition` cross-fades."*
4. Reload the page → it stays dark, **with no light flash** → that's the lazy initialiser in `useState(readWebThemeMode)`.
5. Turn on **Follow device appearance**, then toggle your OS to light → the app follows live via `useColorScheme()`.

---

## Part 5 — Weak spots to own before he finds them

| Weakness | Honest framing |
|---|---|
| 28 `useState` in `StudyPrepApp` | Orchestrator component; refactor path is `useReducer` + custom hooks. |
| No `useMemo`/`useCallback` | Deliberate; would add with profiling. |
| Client tests are source guards, not behavioural | Server API tests are real; component tests are the known gap (RTL + Jest). |
| ~1.5k-line `StudyDashboard.js` | Screen + widgets co-located for shared tokens; split into `components/` would be next. |
| Theme magic lives in wrapped primitives | Fast path to dark mode, but implicit — a token-first redesign would remove the layer. |
| Uncommitted work in the tree (`App.js`, `SettingsScreen.js`, `learningDrafts.js`) | Clean it up before the demo so `git status` isn't part of the conversation. |
