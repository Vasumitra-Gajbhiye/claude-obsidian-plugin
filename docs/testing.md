# Testing

```bash
npm test
npm run build
```

`npm run build` stops if the type check fails and leaves the old `main.js` behind, so check that it finished.

## In a real Obsidian, without touching a real vault

```bash
npm run test:app        # fast, with a stand-in for the model
npm run test:app:real   # a few checks with the real models, including speech
```

Both build the plugin, start a second Obsidian with its own profile and a made-up vault in a temporary folder, run the checks, then stop that copy by its process id and delete the folder. The test windows are see-through and stay in the background, so you can keep working. Set `SHOW_WINDOWS=1` to watch them. An interrupted run cleans up after itself. Add `-- -t "undo"` to run only the checks whose names match.

| File in `tests/app/` | Job |
|---|---|
| `obsidian.ts` | Starts and stops the test copy, and reads and writes its vault |
| `page.ts` | Runs code in one of its windows through the Chrome DevTools Protocol |
| `fake-browser.ts` | Stands in for the browser in front: gives a prepared page, or nothing |
| `fake-model.ts` | Stands in for the model: gives prepared answers and records what was sent |
| `made-up-vault.ts` | The notes every check starts from |
| `actions.ts` | What a person does: type, undo, pick a note |
| `voice-tools.ts` | A made-up microphone, a stand-in for the speech program, and holding the hotkey |
| `*.check.ts` | The checks |

Good to know:

- The test copy uses `Control+Alt+Shift` with a function key, because only one copy of Obsidian can hold a hotkey.
- Reminders are turned off, so made-up to-dos don't reach the real app.
- The person's real browser is never read, and no site is contacted. A test copy always has the stand-in for the browser, and looking up titles is off.
- The fake model fails unless an answer was prepared, so a check can't pass by accident.
- The hotkey is checked as registered, but the box is opened through the command. Real key presses need a person.

- Voice checks play a computer-made voice as the microphone. They never use the real one.
- The real speech check needs `npm run build:speech` and the model downloaded in Obsidian, or its folder in `SPEECH_MODELS`.

## Check every time

`test:app` covers all of these:

- Private folders: add a note with an obvious marker word to one, and confirm the word and the note's name are never sent.
- Undo puts every note back exactly as it was, also after moving between notes and To Do.
- The message shows the words first, then the result, without closing in between.
- A model failure keeps the capture, and the retry files it once.
- Esc, silence and a quick tap leave no recording or capture behind, and the microphone is off whenever the bar is closed.
- If the speech program crashes, the recording is kept and files once when tried again. None is left running afterwards.
- Nothing from a private window, a blocked site or a secret link is in the vault, its bin, the settings, the log or what the model was sent.
- A page is left out once its chip is removed, when Enter comes first, and after a hold.
- The bundle loads with only the `obsidian` module available, as on a phone.

## Needs a person

No check can read a real browser, so after changing `context.ts`, or when Chrome or Safari gets a new version, open a harmless page and try:

- Chrome: an ordinary window, Incognito, Guest, and each of them in full screen. Only the ordinary one gives a chip.
- Safari: ordinary and private windows open together, in either order, in full screen, and with the sidebar open.
- Selected text on a page, in a PDF and in a password field.
- Each permission refused. Typing, voice and filing still work.
