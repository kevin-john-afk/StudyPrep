# src/

The app used to be one flat folder. It is now grouped by **what a file is for**, so
a new reader can guess where something lives before searching.

| Folder | What belongs there | Examples |
|---|---|---|
| `screens/` | A full screen the app navigates to, and its local widgets | `SettingsScreen.js`, `StudyDashboard.js`, `MyMaterials.js` |
| `components/` | Small, reusable UI pieces with no screen-level state | `AppIcon.js`, `FlipCard.js`, `PwaInstallControl.js` |
| `lib/` | Plain JavaScript: no JSX, or platform-split helpers | `studyPrepApi.js`, `learningDrafts.js`, `extractPdfText.web.js` |
| `theme/` | Colours, spacing tokens and the theme runtime | `designTokens.js`, `ThemeRuntime.js` |
| `hooks/` | Reusable React hooks | `responsive.js`, `useReducedMotion.js` |
| `config/` | Small data files a person edits by hand | `developers.js` |
| `data/` | Static content shipped with the app | `dailyChallengeQuestions.js`, `mathLessons.js` |

## Rules of thumb

1. **Screens compose, components render.** If a file talks to the API or owns
   navigation state, it is a screen.
2. **`lib/` stays renderable-free.** Anything importable from a Node test should
   live there, because it never needs a React Native runtime.
3. **Platform split files stay together.** `extractPdfText.web.js` and
   `extractPdfText.native.js` sit next to each other; Metro picks one by suffix.
4. **Imports use relative paths**, so a move is a rename plus an import rewrite,
   and `npm run export:web` plus the `npm run test:*` suites prove the move.

`App.js` stays at the project root because Expo's entry point expects it there.
