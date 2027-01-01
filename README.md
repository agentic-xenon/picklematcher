<img src="public/icon.svg" width="64" height="64" alt="">

# Picklematcher

Fair pickleball pairings for a group that has just turned up at the courts. Set the courts and players, press Start, and tap **New round** each time games finish.

- Doubles and singles
- Even turns: fewest games plays first, then longest wait
- New partners first, then new opponents
- Fixed pairs, late arrivals, early leavers, courts opening or closing mid-session
- Reshuffle a round, or tap two players to swap them, with undo
- Reads rounds aloud, three text sizes, past sessions
- English and French (Quebec): follows the device, switch on the opening screen or in the Players panel
- Installable, and works offline after the first visit

## Run

```sh
npm start   # http://localhost:5173
npm install # once, for the tests
npm test    # browser tests use your installed Chrome
```

The app has no dependencies and no build step. `playwright-core` is only used by the tests.

## Deploy

`.github/workflows/pages.yml` tests and publishes `public/` to GitHub Pages on every push to `main`. Turn it on once under **Settings > Pages > Source: GitHub Actions**. Any other static host works too, as long as it serves HTTPS (needed for offline use and installing).

## Layout

- `public/engine.js`: pairing logic, pure functions, covered by `test/`
- `public/app.js`: screens, state and events
- `public/i18n.js`: every word shown or spoken, in both languages side by side
- `public/sw.js`: offline cache
- `test/layout.js`: checks every screen, in both languages, for cropped, overlapping or broken text on narrow screens, on a tablet and with enlarged text. The `layout.*.test.js` files split it so it runs in parallel
- `test/language.test.js`: wording, switching, saved data and offline use in each language

Everything is stored in the browser's `localStorage`. Nothing is sent to a server, so sessions do not sync between devices.
