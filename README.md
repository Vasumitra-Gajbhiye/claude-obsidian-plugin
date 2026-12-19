# Quick Capture Filing

An Obsidian plugin. Press a hotkey in any app, type a thought, link or to-do, and it is filed into the right note.

## What it does

- Adds to a matching note, in that note's own style, or creates a new one
- Splits unrelated thoughts and files each one separately
- Turns packing and shopping lists into checkboxes
- Keeps to-dos in one note, and sends dated ones to Apple Reminders
- Asks when it isn't sure, before making a folder, and about links with no description
- Lets you undo or move anything it filed

Captures from a phone wait in the `Captures` folder and are filed when the Mac is next awake with Obsidian open.

## Privacy

- Private folders (by default `Bookmarks`, `Passwords` and `Secrets`) are never read or sent, including their file names.
- Text that looks like a password, key or card number is held back for you to file yourself. This check is best effort.
- For other notes, the path and first 140 characters are sent to the model with each capture.
- The model has no tools and no file access. The plugin checks its answer and only ever adds text.

## Build

```bash
npm install
npm test
npm run build
```

Copy `main.js` and `manifest.json` into `.obsidian/plugins/quick-capture-filing/` in your vault. Filing needs macOS and a signed-in command-line model tool; its path can be set in settings.

## Roadmap

1. **Text and links** (now)
2. **Smarter filing:** learn from corrections, a phone share button, an optional local model
3. **More kinds of capture:** voice notes, screenshots, photos, PDFs and other files
