# Quick Capture Filing

An Obsidian plugin. Press a hotkey in any app and type a thought, link or to-do, or hold it and talk. It is filed into the right note.

## What it does

- Adds to a matching note, in that note's own style, or creates a new one
- Splits unrelated thoughts and files each one separately
- Turns packing and shopping lists into checkboxes
- Keeps to-dos in one note, and sends dated ones to Apple Reminders
- Asks when it isn't sure, before making a folder, and about links with no description
- Lets you undo or move anything it filed

## The corner message

While speech is being turned into text, a message in the corner says so. As soon as a capture is saved, it shows the words and that a place is being found. The same message then shows where they went.

- **Move to** offers up to three other likely places. One click moves it there, and the place it came from becomes a choice.
- When it isn't sure, its best guesses are buttons. One click files it.
- **Other…** opens the full search in Obsidian.
- **Undo** takes the words out again, wherever they were moved to. **Edit** replaces what was filed once you press Enter.
- Several things said at once each get their own line and choices.
- It stays for 10 seconds, or 20 when it is asking, and never closes under the mouse. It doesn't take the keyboard.

Moving something out of To Do also removes its reminder, and keeps its date in the text. Moving something into To Do never makes up a date.

## Voice

Tap the hotkey to type. Hold it to talk, and let go to file what you said. Press Esc while holding to cancel.

- While you talk, ribbons in the listening bar move with your voice. With Reduce Motion on in macOS, they stay calmer.
- Filler words and corrections are cleaned up: "Friday, no, Saturday" becomes "Saturday". No words are added.
- A recording can last 5 minutes, with a warning 30 seconds before the end.
- The hotkey must include Option, Command, Control or Shift. Letting go of that key ends the recording.
- English only, and only on a Mac with Apple silicon.

Captures from a phone wait in the `Captures` folder and are filed when the Mac is next awake with Obsidian open.

## Privacy

- Private folders (by default `Bookmarks`, `Passwords` and `Secrets`) are never read or sent, including their file names.
- Text that looks like a password, key or card number is held back for you to file yourself. This check is best effort.
- For other notes, the path and first 140 characters are sent to the model with each capture.
- The microphone is on only while the hotkey is held. A quick tap switches it on for a moment, because it can't be told from a hold until 350 ms have passed, and that sound is thrown away.
- Speech is turned into text on the Mac, by a program that doesn't use the network. Recordings are kept outside the vault and deleted once the text is saved. If that fails, the recording is kept so you can try again.
- What you said is then filed like typed text, so the words are sent to the model with the note list above.
- The model has no tools and no file access. The plugin checks its answer and only ever adds text.

## Build

```bash
npm install
npm test
npm run build
```

Copy `main.js` and `manifest.json` into `.obsidian/plugins/quick-capture-filing/` in your vault. Filing needs macOS and a signed-in command-line model tool; its path can be set in settings.

### Voice

Voice needs a small extra program, built with Apple's command-line tools:

```bash
npm run build:speech
mkdir -p ~/Library/Application\ Support/obsidian/quick-capture-filing
cp speech/.build/release/quick-capture-speech ~/Library/Application\ Support/obsidian/quick-capture-filing/
```

Then download the speech model in the plugin's settings. It is 717 MB from Hugging Face: [Parakeet Unified](https://huggingface.co/FluidInference/parakeet-unified-en-0.6b-coreml) and a [smaller model](https://huggingface.co/FluidInference/parakeet-ctc-110m-coreml) that helps with names, both by NVIDIA under CC BY 4.0. They run through [FluidAudio](https://github.com/FluidInference/FluidAudio), under Apache 2.0. The first time you hold the hotkey, macOS asks whether Obsidian may use the microphone.

## Roadmap

Typing, voice, filing, Reminders and phone capture are done. Next are links from the current tab, asking your notes, and files. See the [plans](docs/README.md).
