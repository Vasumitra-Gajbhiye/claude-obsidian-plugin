# Phase 2: Voice

Tap the hotkey to type, as now. Hold it to talk, and let go to file what was said.

## What happens

1. Holding the hotkey opens a small listening bar with a live level meter.
2. Letting go stops the mic. Speech becomes text on the Mac, then goes through normal filing.
3. The corner message shows what was heard and where it went, with Undo, Move and Edit.
4. Esc while talking cancels.

## Prove first

- **Release of the key.** Electron doesn't report it. The box takes keyboard focus when it opens, so its page may see the key come up. If not, use a small Swift helper, or press once to start and again to stop.
- **Speech model.** Compare Whisper large-v3-turbo, Parakeet and Apple's built-in engine on about 15 real recordings. Judge mistakes, names, speed after letting go, and memory. Pick one.

## Build

- A script for the test setup in [testing](../testing.md).
- Recording in Obsidian's main window, because the box is a `data:` page and those can't use the mic. The box only shows the level meter.
- A local speech process started from `src/desktop/`.
- The speech model is downloaded once, after asking, with its size shown.
- It stays loaded while in use and unloads after 10 idle minutes.
- Words from note titles are given to the speech model as spelling hints, leaving out private folders.
- Clean-up of spoken text: drop "um", keep the corrected half of "Friday, no, Saturday". `check.ts` compares against what was heard, with looser rules for voice.
- Voice captures keep the raw transcript until filed. Audio is deleted once it is text, or kept for a retry if that fails.

## Privacy

The mic is on only while the key is held, and macOS shows its orange dot. Audio never leaves the Mac. Spoken passwords are harder to spot, so the check also covers phrases such as "my password is".

## Not in this phase

Wake words, always-on listening, dictating into other apps, voice on the phone.

## Done when

- [ ] Tap types and hold talks, reliably, 20 times in a row
- [ ] Text is ready within about 2 seconds of letting go, for a 10-second recording
- [ ] Nothing is recorded or kept when cancelled
- [ ] It works with the internet off, up to the filing step
- [ ] The README covers the mic, the model and where audio goes
