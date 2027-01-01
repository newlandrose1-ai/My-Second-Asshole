# Handover

Last updated 1 January 2027, end of Phase 1. Branch: `claude/phase-1-base-rebuild`.

## Where things stand
The live game's source was lost. Only the compiled build survived. It is being rebuilt here from that build, so there is source to improve on again. **Live has not been touched.**

| Phase | What | State |
|---|---|---|
| 1 | Base game, matching live | Built and tested by script. Needs Hamish to play it on a real phone |
| 2 | NGX: Nurse Brenda, 12 meals, 2 golden stops, alien guest judges, on/off switch | Planned |
| 3 | Portrait: pass check and records | Planned |
| 4 | Side-by-side with live, then Hamish decides on deploying | Planned |
| 5 | Improvements | Planned |

## What works (run in Chromium at phone size, not on a real phone)
- Door, Who, Eat, Where, Shit, judges, title win, new climb.
- A climb played in order with a reload partway, plus the final stop and title.
- Losing, changing loadout, browser back, leaving mid-countdown, mute surviving a reload.
- Old saves, broken saves, and saves from the live game with NGX stops in them.
- All 64 base meal combos give the same numbers as the old repo.
- Desktop screens match live, minus the Portrait and NGX buttons.

## Not tested
- A real phone: touch feel, frame rate, battery.
- Sound by ear.
- Precision Snip mode. The code is there, but no button opens it, here or on live.

## Different from live on purpose
- **Wins save as soon as the judges rule.** On live, closing the tab on the scorecard loses the win.
- NGX stops in a player's save are kept but not shown until Phase 2.

## Already odd on live, left alone
- Browser back from a bout can land on Eat instead of Where.
- There is an empty strip under the fighter card on the returning door.
- Long headings cut off on a phone ("EAT — FAST FOOD M…").

## Decisions
- Rebuild from the live build first, improve after.
- No NGX, Portrait or thefineline.io calls in Phase 1.

## Open questions
- This repo is public, including the saved live build. Should it be private?
- Should Precision Snip get a way in, or go?

## Next
Phase 2. Work from the `live-build-2027-01-01` branch. Golden toilet, Brenda's outfit and the extra meals are all drawn in code there. With NGX off, Phase 1 must not change.
