# Plans

Phase 1 (typing, filing, undo, Reminders, phone capture), phase 2 (voice) and phase 3 (the page in front) are done. Each later phase is built on its own, in order.

| Phase | What it adds | Needs |
|---|---|---|
| [2. Voice](phases/02-voice.md) | Hold the hotkey and talk | |
| [3. What I'm looking at](phases/03-screen-context.md) | Adds the current tab's link or selected text to a capture | |
| [4. Ask your notes](phases/04-ask.md) | Type a question in the box and get the note back | |
| [5. Files](phases/05-files.md) | Screenshots, photos, PDFs and other files | |
| [6. iPhone](phases/06-iphone.md) | Share button, voice and photos from the phone | 2, 5 |
| [7. Smarter filing](phases/07-smarter-filing.md) | Learns from corrections, sorts the old inbox, spots repeat ideas | 4 |
| [8. Inspiration board](phases/08-inspiration-board.md) | Saved design links as a wall of screenshots | 5 |
| [9. What's next and good-things jar](phases/09-whats-next.md) | One thing to do now, and saved good moments | 5 |
| [10. Ideas to GitHub](phases/10-github-issues.md) | Turns a captured idea into an issue | |

Phase 11, a [local model](phases/11-local-model.md), is shelved.

Phases change the same files, so finish and merge one before starting the next.

## Before starting a phase

Start a new chat in this repo and paste the phase's prompt from [prompts](prompts). Prompts are written one at a time, just before each phase, so they match the code as it is then.

1. Read [how it works](how-it-works.md), [testing](testing.md) and the phase's plan.
2. Do the "prove first" step before anything else. If it fails, use the fallback in the plan.
3. Work on a branch, in small commits, and merge with a pull request.
4. Meet every "done when" line, then update the plan with what changed.

This repo is public. Never commit note names, note contents, filing hints or anything else from a real vault.
