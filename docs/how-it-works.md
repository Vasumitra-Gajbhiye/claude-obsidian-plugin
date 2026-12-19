# How it works

1. The hotkey opens a floating box over the current app.
2. Enter saves the text as a small file in `Captures`. Only then does the box clear.
3. The Mac builds a list of notes: path and first 140 characters, leaving out private and ignored folders.
4. The model is sent that list, the filing hints and the capture, and suggests where each item goes.
5. The suggestion is checked in code. Anything that breaks a rule becomes a question.
6. The text is added, the change is logged for Undo and Move, and the capture file goes to the bin.

## Where things are

| File | Job |
|---|---|
| `src/main.ts` | Connects the hotkey, box, messages and filing |
| `src/filer.ts` | The queue: capture, file, ask, undo, move, retry |
| `src/core/` | Rules with no Obsidian or Node code, all unit tested |
| `src/core/privacy.ts` | Private folders and the check for passwords and keys |
| `src/core/prompt.ts` | What the model is told and the shape of its answer |
| `src/core/check.ts` | Decides whether a suggestion is safe to act on |
| `src/core/write.ts` | Where and how text is added to a note |
| `src/desktop/` | Mac only: windows, hotkey, model, Reminders |
| `src/ui/` | Screens inside Obsidian, including phone capture |

## Rules every phase keeps

- **Nothing is lost.** Save first, process after. A failure keeps the capture and tries again.
- **Private folders are never read or sent,** including their file names.
- **Possible secrets are held back** before anything is sent.
- **The model only suggests.** It has no tools or file access, and everything it is shown is treated as data, not instructions.
- **Existing text is never rewritten or deleted.** Every change can be undone.
- **Phones never load desktop code.** Node and Electron are only reached through `src/desktop/`, with `require` inside functions.
- **Only the Mac writes `data.json`,** to avoid iCloud conflicts.
- **New kinds of data leaving the Mac need the person's OK,** and a line in the README.

## Facts worth knowing

- The floating windows are Electron panels, so the app in front stays in front. Their pages have no Node access; they hand actions back through `nextAction()`.
- Obsidian's own app permits microphone access and controlling other apps, so macOS can show those permission prompts for the plugin.
- Electron's global shortcuts report a key press but not a release.
- The model takes about 3 to 5 seconds per capture.
