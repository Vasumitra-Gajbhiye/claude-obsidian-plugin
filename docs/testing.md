# Testing

```bash
npm test
npm run build
```

`npm run build` stops if the type check fails and leaves the old `main.js` behind, so check that it finished.

## In a real Obsidian, without touching a real vault

Run a second Obsidian with its own profile and a made-up vault:

1. Make a temporary folder holding `profile/` and `vault/.obsidian/`.
2. Write `profile/obsidian.json`: `{"vaults":{"test":{"path":"<vault>","ts":1,"open":true}}}`.
3. Copy `main.js` and `manifest.json` to `vault/.obsidian/plugins/quick-capture-filing/`.
4. Start it: `/Applications/Obsidian.app/Contents/MacOS/Obsidian --user-data-dir=<profile> --remote-debugging-port=9444`
5. Connect to the pages listed at `http://127.0.0.1:9444/json` using the Chrome DevTools Protocol. The main window starts with `app://`, the floating windows with `data:`.
6. In the main window: `await app.plugins.setEnable(true)`, then `await app.plugins.enablePluginAndSave("quick-capture-filing")`.

`app.emulateMobile(true)` shows the phone layout. Only one copy of Obsidian can hold the hotkey, so pick a different one for tests. Stop the test copy by its process id, never by name.

Phase 2 starts by turning these steps into a script.

## Check every time

- Private folders: add a note with an obvious marker word to one, and confirm the word and the note's name are never sent.
- Undo puts the note back exactly as it was.
- A model failure keeps the capture, and the retry files it once.
- The bundle loads with only the `obsidian` module available, as on a phone.
