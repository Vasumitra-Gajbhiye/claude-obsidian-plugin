# Phase 2: Voice

Tap the hotkey to type, as now. Hold it to talk, and let go to file what was said.

## What happens

1. Holding the hotkey opens a small listening bar with a live level meter.
2. Letting go stops the mic. Speech becomes text on the Mac, then goes through normal filing.
3. The corner message shows what was heard and where it went, with Undo, Move and Edit.
4. Esc while talking cancels.

## Decided

- English only, so English-only models are fine.
- File as soon as the key is let go, with Undo. No review step.
- Keep the exact words. Remove only filler words and spoken corrections.
- A model download of 1 to 2 GB is fine.
- About 15 short recordings will be made to compare models.

## What was proved first

- **Release of the key.** The box's page saw Option come up for 36 of 36 real presses, within 8 ms. Quick presses lasted up to 304 ms and nearly all holds were longer than 350 ms, so 350 ms is the cut-off.
- **Speech model.** Compared on 15 recordings in an Indian accent, 250 words with 14 names.

| Model | Mistakes | Names right | 10-second clip |
|---|---|---|---|
| **Parakeet Unified with name hints** | **2.0%** | **14** | **54 ms** |
| Whisper large-v3-turbo with name hints | 3.2% | 13 | 357 ms |
| Parakeet Ultra with name hints | 6.4% | 10 | |
| Parakeet v2 | 7.6% | 8 | |
| Apple's speech engine | 11.6% | 7 | 150 ms |

In that comparison the hint list had two names added by hand. With the list the plugin makes for itself, the result is 2.8% and 12 names.

## What was built

- `speech/`, a small Swift program around FluidAudio that turns a recording into text. It never uses the network and stops when Obsidian does.
- Recording in Obsidian's main window, with only the sound level sent to the bar.
- A 717 MB download from the settings, pinned to exact versions and checked after downloading. It can be stopped and carried on.
- Voice on or off, choice of microphone, idle time before unloading, and deleting the model, all in settings.
- Looser checking for speech in `check.ts`: fillers and corrected words may go, but every word written must have been heard.
- Extra patterns for spoken passwords in `privacy.ts`. One that is caught opens the typing box, unsaved and unsent.

## What changed from the plan

- **Recording starts at the press, not at 350 ms,** or the first word would be cut off. A tap therefore switches the microphone on briefly.
- **Letting go means letting go of Option,** since nothing reports Space coming up. A hotkey without a modifier key can't be held to talk.
- **Edit undoes the first filing when Enter is pressed,** not when Edit is clicked, so closing the box leaves the original filed.
- **Name hints leave out everyday words and names under five letters.** Listening hard for those damaged ordinary words, such as "email" turning into a name.
- **The speech program lives outside the plugin folder,** beside its model, so neither is synced.

## Known limits

- A correction only works if its words are heard properly. In one of the 15 clips "no wait" was misheard, so the corrected item stayed in.
- Names made of everyday words may be misheard. Filing often puts them right from the note titles.
- Times are written as heard, such as "6.30".
- Spoken passwords in unusual wording can still get through. The check is best effort.

## Privacy

The mic is on only while the key is held, and macOS shows its orange dot. Audio never leaves the Mac.

## Not in this phase

Wake words, always-on listening, dictating into other apps, voice on the phone.

## Done when

- [ ] Tap types and hold talks, reliably, 20 times in a row with real key presses
- [x] Text is ready within about 2 seconds of letting go, for a 10-second recording (0.3 to 0.7 seconds)
- [x] Nothing is recorded or kept when cancelled
- [x] It works with the internet off, up to the filing step
- [x] The README covers the mic, the model and where audio goes
