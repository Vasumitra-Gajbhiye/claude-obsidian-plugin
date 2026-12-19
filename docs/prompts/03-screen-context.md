# Prompt for phase 3: What I'm looking at

Copy everything below the line into a new chat opened in this repo.

---

Build phase 3 of this Obsidian plugin: when I open the box over a web page, the page's title and link come along, so I can type "for my website" and press Enter. Typing and voice already work and I use them every day, so they must keep working exactly as they do now.

## Read first

1. `docs/how-it-works.md`: how the plugin works and the rules every phase keeps
2. `docs/testing.md`: how to run a second Obsidian with a made-up vault
3. `docs/phases/03-screen-context.md`: the plan for this phase
4. `src/main.ts`, `src/filer.ts`, `src/message.ts`, everything in `src/core/`, and `windows.ts`, `pages.ts`, `voice.ts`, `reminders.ts` and `run.ts` in `src/desktop/`

Then tell me your plan in a few lines and start. Don't wait for approval unless something below says to ask.

## What I want

- I press the hotkey over a web page. The box opens as fast as now, and a chip with the page's title and site appears under the text a moment later. Selected text gets its own chip.
- I can remove a chip with a click, or with Backspace when the box is empty. Enter files what is left.
- With nothing typed, Enter files the page itself. The title is used to choose a note.
- A link I paste by hand, with nothing else, gets its page title too.

## Already decided

- Chrome first, then Safari. No other browsers.
- The link is attached every time and is easy to remove.
- Only what is visible in the box is ever saved or sent. If I press Enter before the chip arrives, file without it.
- If you can't tell whether a window is private, treat it as private and attach nothing: no link, title or selection.
- Typing only. Holding to talk files as soon as I let go, so I couldn't remove a chip first. A hold throws away anything that was read.
- Not in this phase: whole pages, screenshots, browser history.

## Step 1: prove the risky parts

Do this with throwaway code, and tell me the results before building the rest. You will need my help with the real browsers: give me exact steps and a harmless page to open. Never show, log or save my real tabs.

**Reading the tab**
- Find the app in front without needing a permission, for example through `NSWorkspace`. The box is a panel, so the app behind it should still count as in front. Check that.
- Only script a browser that is in front, so one is never started by accident.
- Measure the time from the hotkey to the chip, and confirm the box itself opens no later than before.
- Find out what happens while macOS shows its permission prompt, and after I refuse it. The box closes when it loses the keyboard, so make sure what I typed is still there.

**Private windows**
- Chrome's scripting has a window `mode` that is `normal` or `incognito`. Read it together with the title and link, so the window can't change in between. Check Guest windows too.
- Safari's scripting dictionary lists nothing that says a window is private. Look for another reliable way, and test it with normal and private windows open together, in either order, and in full screen. Matching on a window's title isn't enough, since it changes with language and version.
- If nothing is reliable, don't ship Safari links. Tell me what you tried, and ask me what to do.

**Selected text**
- Try Accessibility. Ask the browser itself for its selection, since the box now has the keyboard. Test ordinary pages, Google Docs and a PDF.
- Never read from password fields. Never simulate a copy, because it changes my clipboard.
- If it is unreliable, stop and ask me about using recently copied text instead. Say how you would know it is recent without watching the clipboard while the box is closed, and skip anything a password manager marked as hidden.

## Step 2: agree the details with me

Show me short examples and a recommendation for each, then ask:

1. **How it looks in a note:** a thought with a link, a page on its own, a quote from selected text, and a to-do with a link, including what Reminders gets.
2. **A capture that splits into several items:** which of them get the link.
3. **The starting block list:** password manager apps, and banking and password sites. I can edit it in settings. I'll add my own bank there, not in this repo.
4. **Fetching titles for pasted links:** this makes my Mac contact those sites, which is new. I expect a setting for it.

## Step 3: build it

- **Reading:** `src/desktop/context.ts` returns a title, link and selection, or nothing. Any failure or timeout means no chip and no error over my typing. A slow answer from an earlier opening must never land in a later one.
- **Cleaning and blocking:** put these rules in `src/core/`, with unit tests. Accept only `http` and `https`, remove any user name and password from the link, and remove tracking codes without breaking links that need their other parameters. Match sites by host, so `bank.com` covers `www.bank.com` but not `notbank.com`.
- **Secrets in links:** the existing check isn't enough. It only knows a few parameter names after `?` or `&`, and skips links when looking for random tokens. Cover password reset and magic links with the token in the path, tokens after `#`, and signed links such as `X-Amz-Signature`. Also test ordinary links with long ids that should pass, such as YouTube, Google Docs and GitHub commits. A link that fails is dropped before a chip appears. A selection that looks secret is dropped too. Neither should hold back what I typed.
- **Capture file:** add fields for the context. Check that it survives everything a capture goes through: retry, being offline, becoming a question, being split, Edit, Undo, Move and choosing a note by hand. Old capture files must still read correctly.
- **Filing:** the model may use the title, link and selection to choose a place, but code should add the link to the note, so it can't be changed or lost. `isFaithful` compares links and words with what was typed, and `isBareLink` turns a lone link into a question. Both need to understand context without getting looser for plain typed captures.
- **Untrusted text:** titles and selections are written by strangers. Limit their length, and don't let one imitate a section of the message such as `FILING HINTS`. Escape them when they are written into Markdown, and show them in the box as plain text only.
- **Fetching titles:** send no cookies, and nothing that identifies me or my notes. Set short limits on time and size. Refuse local and private network addresses, including after a redirect. Never fetch a link that fails the secret check or is on the block list. Filing must work the same if the fetch fails.
- **The box:** removing a chip counts for that opening only. Edit brings back the chips the capture had, and doesn't read the screen again. The corner message shows the page title when nothing was typed.
- **Settings:** turn this on or off, edit the blocked apps and sites, and turn title fetching on or off. With it off, nothing is read and no permission is asked for.
- **Phones:** the plugin must still load with only the `obsidian` module present.

## Testing

- Add a stand-in for the context reader to the test setup, like the fake model. Automatic checks must never read my real browser.
- Confirm by looking at what the fake model received, and at the capture files, that nothing from a private window or blocked site appears anywhere, including in logs.
- Test titles and selections that contain instructions, Markdown, HTML, line breaks and emoji.

## Rules

- Work on branches, in small commits, pushed often. Open pull requests and merge them once the checks pass.
- Use the Git name and email already set up. No co-author lines, and no mention of AI tools in commits, pull requests or docs. Follow the project instructions file if there is one, and never commit it.
- This repo is public. Never commit my note names, note contents, filing hints, tabs, links or folder paths. Use made-up examples.
- Never open folders listed as private in the plugin's settings, in my real vault or a copy of it.
- Test in the made-up vault. Ask before reading anything in my real one.
- Add a dependency only if it clearly saves work, and tell me which and why.
- Keep the code simple and in the style of what is there.

## Done when

Check each one, and tell me plainly which you tested yourself and which need me.

- [ ] The right title and link appear in Chrome, and in Safari if private windows can be told apart
- [ ] The box opens as fast as before, with the numbers to show it
- [ ] Nothing is attached in private windows, blocked apps or blocked sites
- [ ] Links with tokens are dropped, and the ordinary long links still work
- [ ] Nothing is saved or sent that wasn't visible in the box
- [ ] Refusing each permission leaves typing, voice and filing working
- [ ] Undo, Move and Edit work on captures with a link, and leave notes exactly as they should be
- [ ] Every phase 1 and 2 check still passes

## Finish

1. Review the finished change once more as someone trying to leak a private tab or a token through it. Fix what you find, and tell me.
2. Update the README, including its privacy section, `docs/README.md`, `docs/how-it-works.md`, `docs/testing.md` and `docs/phases/03-screen-context.md` with what was built, what changed from the plan and why.
3. Ask before installing into my real vault. Copy only `main.js`, `manifest.json` and anything new the plugin needs. Never overwrite `data.json`, which holds my settings and undo history.
4. Tell me how to try it in a few steps, what I need to allow on my Mac, and anything that still doesn't work well.

Ask me questions whenever something is unclear. Don't start phase 4.
