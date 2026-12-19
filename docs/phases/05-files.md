# Phase 5: Files

Drop or paste a screenshot, photo, PDF or any file into the box, with or without a comment.

## What happens

1. The file shows as a thumbnail in the box.
2. It is saved in the vault, and the right note gets the comment with the file shown under it.
3. Files get a readable name based on what they are, not `IMG_4032`.
4. Text inside pictures and PDFs becomes searchable in phase 4.

## Decided

- Pictures can be sent to the model, after the secret check.
- All files go in one folder.
- iCloud storage is currently full. Free some before starting, and keep files small.

## Prove first

Two things. Reading text from images and PDFs on the Mac with Apple's built-in text recognition, since the secret check needs it. And sending a picture to the model with its tools still switched off. If that can't be done safely, file using the text and comment only.

## Build

- `attachments` in the capture file, a list from day one.
- One attachments folder. Pictures are shrunk before saving, large files ask first, and settings show the total size.
- Location data removed from photos.
- Undo also bins the file, if nothing else links to it.
- The screenshot shortcut: take one and attach it in a single step.

## Privacy

Recognised text goes through the secret check, so a picture of a bank card or backup codes is held back. That check runs before a picture is sent. Pictures sent to the model are small copies, and a setting turns this off.

## Not in this phase

Video, audio files, summaries of long documents.

## Done when

- [ ] Drag, paste and screenshot all work for images, PDFs and one other file type
- [ ] A picture of a password is never sent
- [ ] Undo leaves no stray files
- [ ] Pictures show on the phone after syncing
