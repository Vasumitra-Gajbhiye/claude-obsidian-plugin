# Phase 9: What's next and the good-things jar

## What's next

1. Type `next` in the box, or use the command.
2. It picks one thing, says why in a line, and offers Done, Not now and Something else.
3. It reads open tasks from Apple Reminders first, then the to-do note, and weighs due dates, goals and how long things have waited. Due dates are handled in code, so a deadline can't be overlooked by the model.
4. Done completes the reminder and ticks the matching box in the note, if there is one. Not now hides it for the day.

## Good-things jar

1. Say or type something good, or drop in a screenshot, and it goes in the jar.
2. Ask for one at any time.

## Decided

- Real tasks live in Apple Reminders, so that is the main source.
- Goals come from chosen notes, for now.
- The jar opens only when asked. No surprise messages.

## Prove first

Reading all open reminders quickly, since AppleScript can be slow with long lists. If it is, use a small Swift helper.

Then run What's next against real to-dos for a week's worth of situations, and check that the choice feels right. If the to-do note is too thin to choose well, say what is missing instead of guessing.

## Build

- Reading open reminders and checkboxes without showing the same task twice, and goals notes the person picks.
- Ticking a box matches the exact line, and asks if the line has changed.
- The jar is an ordinary note plus its pictures.

## Privacy

Only open reminders, the to-do note and the chosen goals notes are used. A setting picks which Reminders lists to include. Jar contents are never sent to the model when showing them again, and the jar can be a private folder.

## Not in this phase

Planning the whole day, calendars, streaks, or guessing at mood.

## Done when

- [ ] Something due today always comes before something without a date
- [ ] Done updates both the note and Reminders
- [ ] The jar works with the internet off
