# Phase 6: iPhone

Share a post, page or photo straight into your notes, without opening Obsidian.

## What happens

1. A "Save to notes" button in the share menu takes links, text, photos and files, with an optional comment.
2. Double-tapping the back of the phone, or a Home Screen button, starts a voice note.
3. Everything waits in `Captures` and is filed when the Mac is next awake.
4. Questions from filing can be answered on the phone.

## Decided

- The phone is an iPhone 13, which has no Action Button. Use Back Tap and a Home Screen button.
- X matters most, then Safari and Photos.
- The Mac is usually awake in the day, so waiting for it is fine.
- iCloud needs free space, or captures won't reach the Mac.

## Prove first

That an Apple Shortcut can write into the vault's iCloud folder, and that the Mac notices new files within a minute. This avoids building an App Store app. If it can't, use an `obsidian://` link that opens Obsidian briefly.

## Build

- Shortcuts for sharing, voice and typing, with install links in the README.
- Voice uses the iPhone's own dictation if it is good enough. Otherwise the recording is sent through iCloud and turned into text by the Mac.
- Waiting captures and their questions on the phone. Answers are saved as small files for the Mac to act on, so the phone still never writes `data.json`.
- A "filed 3 things" summary on the phone.

## Privacy

Captures sit in iCloud until the Mac files them. The secret check runs on the Mac before anything is sent, so the Shortcut says not to share passwords this way.

## Not in this phase

Filing without the Mac, Android, a separate app.

## Done when

- [ ] Sharing from X, Safari and Photos works on a real iPhone
- [ ] A voice note arrives as text in the right note
- [ ] Ten captures made offline all arrive once, in order
- [ ] A question can be answered from the phone
