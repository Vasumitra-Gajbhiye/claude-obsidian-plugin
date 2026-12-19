# Phase 10: Ideas to GitHub

Turn an idea in a project's note into a GitHub issue with one click.

## What happens

1. Each project note can be linked to a repository in settings.
2. Filing to such a note adds a "Make issue" button to the message.
3. A preview shows the title, text and repository. Nothing is created until you confirm.
4. The line in the note gets a link to the issue.
5. Older ideas can be turned into issues from a list, a few at a time.

## Decided

- Start with one main project, then add others.

## Prove first

Creating an issue in a test repository using the GitHub command-line tool's existing sign-in, so the plugin never stores a key.

## Build

- `src/desktop/github.ts`, with no shell involved.
- A warning before creating an issue in a public repository.
- A check for similar open issues before creating a new one.
- Undo closes the issue and removes the link, since issues can't normally be deleted.
- The model tidies the title and keeps your words in the text.

## Not in this phase

Writing code, assigning people, syncing changes back from GitHub.

## Done when

- [ ] An idea becomes an issue in two clicks, with the link saved in the note
- [ ] Nothing reaches GitHub without a confirmation
- [ ] Public repositories are clearly marked
- [ ] Being signed out gives a useful message
