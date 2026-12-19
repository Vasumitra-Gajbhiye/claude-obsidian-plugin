# Phase 11: Local model

**Shelved.** Working offline, extra privacy and lower usage don't matter enough to build it. Kept in case that changes.

File without the internet, or without any text leaving the Mac.

## What happens

1. A setting offers three choices: online, local when offline, or always local.
2. Private notes can be used with "always local" only, if turned on for that folder.
3. The message shows when the local model was used.

## Prove first

Run the same set of test captures through two or three small models that fit comfortably in 24 GB of memory beside the speech model. Compare with the online model on right note, kept wording, splitting and speed. If none files at least 85% as well, stop here and keep the queue that waits for a connection.

## Build

- One interface for both models, so the checks in `check.ts` apply equally.
- Loaded when needed and unloaded when idle. Never both the speech model and a large model if memory is short.
- The note list shortened by the phase 4 search first, since small models handle long lists badly.
- A lower bar for asking, because small models sound sure when they are wrong.

## Not in this phase

Training a model, or answering questions about notes locally.

## Done when

- [ ] Captures are filed with the internet off
- [ ] "Always local" sends nothing, confirmed by watching network traffic
- [ ] The Mac stays responsive while filing
