# Phase 3: What I'm looking at

Open the box on a web page, type "for my website", and the link comes along. Built.

## What happens

1. The box opens as before. A moment later the page's title and site appear as a chip under the text, and selected text gets its own.
2. Remove a chip with a click, or Backspace in an empty box. Enter files what is left.
3. An empty box with a chip can be filed too. The page title is used to choose a note.
4. A link pasted on its own gets its page's title.

## Decided

- Chrome and Safari only.
- The link is attached every time and is easy to remove.
- If a window might be private, nothing is attached.
- Typing only. Holding to talk files at once, so a chip couldn't be removed first.
- When a capture is split, the link goes with the items about the page, or the first one if that is unclear.

In a note:

```
- nice layout [Kite building](https://example.com/kites)
  > A light frame flies in a light wind.
- [ ] email the club [Kite club](https://example.com/club) (due 2026-12-21)
```

Reminders gets "email the club", with the link in its notes.

## What was measured

| | |
|---|---|
| Box, with this off | 6.5 ms |
| Box, with this on | 7.1 ms |
| From the hotkey to the page being read | 0.3 to 0.4 s |

## What changed from the plan

- **Selected text** uses Accessibility, which works on pages and in PDFs. Google Docs doesn't give up its selection. Recently copied text was the fallback, but without watching the clipboard there is no telling how old a copy is, so it was left out.
- **Safari** says nothing about private windows. Ordinary ones have a button for tab groups that private ones lack, so a link is attached only when that button is there. Apple doesn't document it, so this works only in the version it was checked on, Safari 27.
- **Safari needs Accessibility** even for links, because that is how the button is found.
- **The secret check** got new rules for links: tokens in the address or after the `#`, signed links, and links inside links.
- **Titles of pasted links** are looked up while the box is open, not while filing, so that they are seen before they are saved. Pressing Enter sooner files the link as before.

## Not in this phase

Reading whole pages, screenshots, browser history.
