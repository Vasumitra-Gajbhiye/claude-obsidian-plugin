# How it works

1. The hotkey opens a floating box over the current app.
2. Enter saves the text as a small file in `Captures`. Only then does the box clear, and the corner message shows the words.
3. The Mac builds a list of notes: path and first 140 characters, leaving out private and ignored folders.
4. The model is sent that list, the filing hints and the capture, and suggests where each item goes and up to three other places it could go.
5. The suggestion is checked in code. Anything that breaks a rule becomes a question. Other places that break one are left out.
6. The text is added, the change is logged for Undo and Move, and the capture file goes to the bin.
7. The same message shows where each item went, with the other places as buttons.

## The corner message

- The other places come with the first answer, so a click never waits for the model. It works while something else is being filed.
- Only one click at a time counts for each item, so nothing is filed twice.
- A move writes the new copy first, then takes out the old one. If the old one has been edited, or its note has gone, nothing changes and the message says so.
- A place is checked again when it is clicked. One that has been deleted isn't brought back.
- A new capture is added underneath, up to three. Questions that leave the message stay in "captures need you".
- Closing it before filing finishes hides the result, unless there is something to ask.
- It is drawn again on every change, but only what is new moves. Moving everything each time would make it flicker.
- With no internet, the model isn't started. The message says the words are saved, and filing is tried again every minute.

## When the hotkey is held

1. The press opens the box and starts recording at once, so the first word isn't lost. If the speech model isn't loaded, it starts loading.
2. After 350 ms the box turns into the listening bar. Letting go sooner is a tap, and the sound is thrown away.
3. Letting go stops the microphone. The recording is written next to Obsidian's own settings, outside the vault.
4. The corner message says it is being written down. The speech program turns it into text. Unusual words from note titles help it with names.
5. The text is saved in `Captures`, marked as spoken, and only then is the recording deleted.
6. Filing carries on as above, with extra rules for fillers and corrections.

## When the box opens over a web page

1. The box opens first. Only then does a small script start, outside Obsidian, so it can't slow the box down.
2. The script finds the app in front. If it is Chrome or Safari, it reads the front window's title and link, unless the window is private or can't be told from a private one. In Chrome that includes a private window of the same size in the same place.
3. With the Accessibility permission, it asks the browser what is selected. It skips passwords and one-line text boxes. Then it looks at the window again, and gives nothing if that changed.
4. The plugin checks the answer: web links only, no blocked sites, nothing that looks like a secret.
5. What is left is shown as chips, if the same box is still open and nobody is talking.
6. Enter hands over the text and the chips that are showing, and nothing else. They are saved together in the capture file.
7. The model gets the page as one line of JSON and says which items are about it. Code writes the link and quote into the note.

A link pasted on its own has its title looked up while the box is open, so that can be seen and removed too.

## Where things are

| File | Job |
|---|---|
| `src/main.ts` | Connects the hotkey, box, messages and filing |
| `src/filer.ts` | The queue: capture, file, ask, undo, move, retry |
| `src/message.ts` | The corner message: what it shows and what its buttons do |
| `src/core/` | Rules with no Obsidian or Node code, all unit tested |
| `src/core/privacy.ts` | Private folders and the check for passwords and keys |
| `src/core/prompt.ts` | What the model is told and the shape of its answer |
| `src/core/page.ts` | What may be used from a page: cleaning, limits and checks |
| `src/core/check.ts` | Decides whether a suggestion is safe to act on |
| `src/core/write.ts` | Where and how text is added to a note |
| `src/core/message.ts` | The words and choices in the corner message |
| `src/core/voice.ts` | Fillers, corrections, name hints and the WAV format |
| `src/desktop/` | Mac only: windows, hotkey, model, Reminders |
| `src/desktop/context.ts` | Reads the page in front from Chrome and Safari |
| `src/desktop/page-title.ts` | Looks up the title of a pasted link |
| `src/desktop/voice.ts` | Tap or hold, and what happens to a recording |
| `src/desktop/recorder.ts` | The microphone |
| `src/desktop/speech.ts` | Starts, restarts and stops the speech program |
| `src/desktop/speech-model.ts` | Downloads, checks and deletes the speech model |
| `speech/` | The speech program, in Swift |
| `src/ui/` | Screens inside Obsidian, including phone capture |

## Rules every phase keeps

- **Nothing is lost.** Save first, process after. A failure keeps the capture and tries again.
- **Private folders are never read or sent,** including their file names.
- **Possible secrets are held back** before anything is sent.
- **Recordings never leave the Mac or enter the vault,** because the vault syncs.
- **Only what was showing in the box is saved or sent.** A window that might be private counts as private.
- **Words from a page are a stranger's.** They are shown as plain text, escaped in notes, and can't pass for part of a message.
- **The model only suggests.** It has no tools or file access, and everything it is shown is treated as data, not instructions.
- **Existing text is never rewritten or deleted.** Every change can be undone.
- **Phones never load desktop code.** Node and Electron are only reached through `src/desktop/`, with `require` inside functions.
- **Only the Mac writes `data.json`,** to avoid iCloud conflicts.
- **New kinds of data leaving the Mac need the person's OK,** and a line in the README.

## Facts worth knowing

- The floating windows are Electron panels, so the app in front stays in front. Their pages have no Node access; they hand actions back through `nextAction()`.
- Obsidian's own app permits microphone access and controlling other apps, so macOS can show those permission prompts for the plugin.
- The app behind a panel still counts as in front, and macOS says which one that is without a permission.
- Addressing Chrome by process id from a script can reach another copy of it. `SBApplication` reaches the right one.
- A Chrome window is private or not from the moment it is made. Guest windows also say `incognito`.
- Safari doesn't say whether a window is private. Only ordinary ones have a `TabGroupPickerButton`, so one without it counts as private. Check this again for each new version, then raise the number in `context.ts`.
- A page's password field is hidden only when that field itself is asked. The page around it still reports how long the selection is.
- Some template plugins run anything starting with `<%`, so `<` from a page is written as `&lt;`.
- Electron's global shortcuts report a key press but not a release. The box has the keyboard while it is open, so its page sees Option come up. It never sees the letter or Space come up.
- As a backup, the speech program is asked every 400 ms whether a modifier key is still down, so the microphone can't be left on.
- A window that is about to open is made see-through first, so the last thing it showed doesn't flash up.
- The ribbons in the listening bar get only the loudness, about 16 times a second, and are drawn in the bar's own page. They stop when it closes.
- With Reduce Motion on in macOS, nothing slides or drifts, and the ribbons only swell with the voice.
- The browser's timers run up to a second late while another app covers Obsidian. Voice uses Node's timers instead.
- The speech model takes 10 to 20 seconds to load the first time ever, while macOS prepares it, and well under a second after that.
- The model takes about 3 to 5 seconds per capture. Its program takes most of a second to close after answering, so its answer is used as soon as it is complete.
