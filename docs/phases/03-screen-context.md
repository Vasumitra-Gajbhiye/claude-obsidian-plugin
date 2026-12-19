# Phase 3: What I'm looking at

Open the box on a web page, type "for my website", and the link comes along.

## What happens

1. When the box opens, it checks the app in front.
2. In a browser, the page's title and link appear as a chip under the text. If text is selected, that appears too.
3. Remove a chip with a click or Backspace in an empty box. Enter files what is left.
4. An empty box with a link chip can be filed too. The page title gives the model enough to choose a note.

## Decided

- Chrome first, as it gets about 90% of the use. Then Safari. Other browsers can wait.
- The link is attached every time and is easy to remove.
- Never read private windows, banking sites or password managers.

## Prove first

Reading the current tab from Chrome and Safari with AppleScript, fast enough that the box still opens instantly. The box opens first and the chip arrives after.

Selected text needs either the Accessibility permission or a simulated copy. Try Accessibility first. If it is unreliable, offer recently copied text instead.

## Build

- `src/desktop/context.ts`, which returns a title, link and selection, or nothing.
- Chips in the box, and fields for them in the capture file.
- Page titles for bare links pasted by hand, fetched without sending cookies.
- Links are cleaned of tracking codes such as `utm_source`.

## Privacy

- Never in private or incognito windows, or in password managers, banking sites or a list the person controls.
- Links containing tokens are dropped by the existing secret check.
- What is attached is always visible before it is sent. Nothing is read unless the box is open.

## Not in this phase

Reading whole pages, screenshots, browser history.

## Done when

- [ ] Works in Chrome and Safari
- [ ] The box opens as fast as before
- [ ] Nothing is attached in private windows or blocked apps
- [ ] Refusing the permission leaves everything else working
