# Phase 4: Ask your notes

Start with `?` and the box searches instead of saving: "? that site with the shader effect".

## What happens

1. Typing `?` switches the box to search. Matches appear as you type, using a fast search on the Mac.
2. Enter asks the model, which answers in a line or two and names the notes it used.
3. Clicking a note opens it in Obsidian at the right line.
4. If the notes don't say, it says so rather than guessing.

## Decided

- Sending whole passages is fine, except from private folders.
- Ignored folders such as `Archive` are searched too, but ranked lower.

## Prove first

That search on the Mac finds the right note for about 20 real questions, including ones that use different words from the note. Start with keyword search. Add a small local meaning-based search only if keywords miss too many.

## Build

- A search index in `src/core/`, updated as notes change and stored outside iCloud.
- The best few passages are sent with the question, and the answer must point to them. Sources that don't exist are dropped.
- An answer area in the box, with the arrow keys moving through results.
- "Save this answer" as a capture.

## Privacy

This sends more than filing does: whole passages, not 140 characters. Private folders are never indexed. Passages that look like secrets are left out. Local matches while typing send nothing.

## Not in this phase

Long chats, editing notes by asking, searching the web.

## Done when

- [ ] Matches show as you type with no lag
- [ ] At least 17 of the 20 test questions find the right note
- [ ] Every answer links to real notes
- [ ] Private folders never appear in results or in what is sent
