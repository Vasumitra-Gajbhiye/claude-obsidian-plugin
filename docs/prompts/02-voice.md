# Prompt for phase 2: Voice

Copy everything below the line into a new chat opened in this repo.

---

Build phase 2 of this Obsidian plugin: hold the hotkey to talk, let go, and what I said is filed into the right note. Phase 1 (typing) already works and I use it every day, so it must keep working exactly as it does now.

## Read first

1. `docs/how-it-works.md`: how the plugin works and the rules every phase keeps
2. `docs/testing.md`: how to run a second Obsidian with a made-up vault
3. `docs/phases/02-voice.md`: the plan for this phase, with decisions already made
4. `src/main.ts`, `src/filer.ts`, everything in `src/desktop/`, and `src/core/check.ts`, `privacy.ts`, `prompt.ts` and `capture-file.ts`

Then tell me your plan in a few lines and start. Don't wait for approval unless something below says to ask.

## What I want

- **Tap** Option + Space: the typing box opens, as now.
- **Hold** Option + Space: a small listening bar appears with a moving level meter. I talk, let go, and it is filed.
- The corner message shows what it heard and where it went, with Undo, Move and Edit. Edit opens the typing box with the text in it, undoes the first filing, and files the corrected version when I press Enter.
- Esc while holding cancels. Nothing is kept.
- Letting go with no speech closes the bar quietly. It must not create a capture.

## Already decided

- I speak English only, with an Indian accent. English-only models are fine.
- File as soon as I let go. No review step.
- Keep my exact words. Remove only filler ("um", "you know") and corrected words: "Friday, no, Saturday" becomes "Saturday".
- A one-time model download of 1 to 2 GB is fine. Tell me the size, source and licence, and ask before downloading.
- The speech model stays loaded while I'm using it and unloads after 10 idle minutes.
- Audio never leaves my Mac. The text is filed the same way typed text is.
- My Mac is an Apple silicon laptop with 24 GB of memory. Homebrew, ffmpeg and Apple's command-line tools are installed. Full Xcode is not.

## Step 1: a reusable test setup

Turn the steps in `docs/testing.md` into a script in the repo that starts a second Obsidian with its own profile and a made-up vault, loads the current build, runs checks through the DevTools Protocol and shuts down by process id. Cover what phase 1 does today: capture, undo, move, questions, held-back secrets and retry after a failure. Use a different hotkey from mine, since my own Obsidian is probably open. Replace the model with a fake for most checks so they are fast and repeatable, and keep a few that use the real one.

Merge this before starting on voice.

## Step 2: prove the two risky parts

Do this with throwaway code, and tell me the results before building the rest.

**Can we tell when I let go of the key?** Electron's global shortcut reports the press but not the release. Try these in order and stop at the first that is reliable:

1. The box takes keyboard focus when it opens, so its page may receive the key-up for Space or Option. Check this with a real key press, not only simulated ones. Check a very quick tap, releasing Option before Space, releasing Space before Option, and a long hold.
2. A small Swift helper built with the command-line tools that reports key state. Tell me which macOS permission it needs before adding it.
3. Press once to start and again to stop.

You may need me to press the keys. Ask me, and give me exact steps.

Pick the tap or hold cut-off by testing. Around 250 ms is a good start. Start recording at the press, not after the cut-off, so the first word isn't lost. Throw the audio away if it turns out to be a tap.

**Which speech model?** Compare Parakeet, Whisper large-v3-turbo and Apple's built-in on-device engine. Check what is current first, since this changes quickly. Prefer something that can stay running in the background and be called from the plugin, with a licence that allows personal use.

Ask me to record about 15 clips of 3 to 20 seconds:

- Write the sentences for me. Cover a quick to-do with a date, an idea, a shopping list, a quote with an author, a longer rambling thought, a correction halfway through, fillers, and technical words.
- Use real note titles from my vault for some, so names get tested. Show them to me in chat only.
- Give me a simple way to record them, and save them outside this repo.

Compare mistakes, names, time from letting go to text, memory while loaded and time to load. Show me a short table and your recommendation, then ask me to choose.

## Step 3: build it

- **Recording** happens in Obsidian's main window. The floating box is a `data:` page, which can't use the microphone. Send only the sound level to the bar.
- **Microphone permission:** Obsidian can already ask for it. Ask only the first time I hold the key. If I refuse, say how to turn it on, and keep typing working.
- **Speech process:** start it from `src/desktop/` without a shell. Restart it if it crashes, and stop it when the plugin unloads or Obsidian quits. Make sure none are left running.
- **If the model isn't loaded,** start loading at the press so it is ready by the time I let go.
- **Spelling hints:** give the speech model words from my note titles if it supports that. Leave out private folders. If it doesn't support hints, fix near misses of note names after transcription, and only when the match is clear.
- **Cleaning up speech:** extend the prompt for captures marked as voice. Loosen `isFaithful` for voice only, so fillers and corrected words can go, but nothing can be added. Typed captures keep the current strict rules.
- **Secrets:** spoken passwords look different from typed ones, such as "my wifi password is tiger one two three". Extend `looksSecret` with tests, including sentences that only mention passwords and should pass.
- **Saving:** write the transcript to a capture file before filing, with the device and a voice marker. Keep the audio until the text is safely saved, then delete it. If transcription fails, keep the audio, say so, and allow a retry. Recordings must never be saved in the vault, because it syncs.
- **Long recordings:** allow up to 5 minutes, with a warning before the limit. Stop, transcribe and keep everything at the limit.
- **Settings:** turn voice on or off, choose the microphone, idle time before unloading, and delete the downloaded model.
- **Phones:** voice isn't available there. The plugin must still load with only the `obsidian` module present.

## Rules

- Work on branches, in small commits, pushed often. Open pull requests and merge them once the checks pass.
- Use the Git name and email already set up. No co-author lines, and no mention of AI tools in commits, pull requests or docs. Follow the project instructions file if there is one, and never commit it.
- This repo is public. Never commit my note names, note contents, filing hints, recordings, transcripts or folder paths.
- Never open folders listed as private in the plugin's settings, in my real vault or a copy of it.
- Test in the made-up vault. Read my real vault only for note titles, and ask before reading anything else.
- Add a dependency only if it clearly saves work, and tell me which and why.
- Keep the code simple and in the style of what is there. Put rules that need no Obsidian or Node code in `src/core/`, with unit tests.

## Done when

Check each one, and tell me plainly which you tested yourself and which need me.

- [ ] Tap and hold are told apart correctly 20 times in a row with real key presses
- [ ] For a 10-second recording, text is ready within about 2 seconds of letting go, with the model loaded
- [ ] Esc, silence and an accidental hold leave nothing behind
- [ ] Filler and corrections are removed, and no words are added, across all 15 clips
- [ ] Spoken passwords are held back
- [ ] With the internet off, speech still becomes text and waits to be filed
- [ ] Unplugging the microphone, or a crash of the speech process, loses nothing and shows a clear message
- [ ] The microphone is off whenever the bar is closed, and no speech process is left after quitting Obsidian
- [ ] Every phase 1 check still passes

## Finish

1. Update the README, `docs/how-it-works.md` and `docs/phases/02-voice.md` with what was built, what changed from the plan and why.
2. Ask before installing into my real vault. Copy only `main.js`, `manifest.json` and anything new the plugin needs. Never overwrite `data.json`, which holds my settings and undo history.
3. Tell me how to try it in a few steps, what I need to allow on my Mac, and anything that still doesn't work well.

Ask me questions whenever something is unclear. Don't start phase 3.
