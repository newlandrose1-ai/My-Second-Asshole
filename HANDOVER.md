# Handover

Last updated 1 January 2027, end of Phase 3. Branch: `claude/phase-3-portrait`, built on top of `claude/phase-2-ngx`.

## Where things stand
The live game's source was lost. Only the compiled build survived. It is being rebuilt here from that build, so there is source to improve on again. **Live has not been touched.**

| Phase | What | State |
|---|---|---|
| 1 | Base game, matching live | Built and tested by script. Needs Hamish to play it on a real phone |
| 2 | NGX: Nurse Brenda, 12 meals, 2 golden stops, alien guest judges, on/off switch | Built and tested by script. Needs Hamish to play it on a real phone |
| 3 | Portrait: pass check and records | Built and tested against a local copy of the real server code. Not tested on the real domain |
| 4 | Side-by-side with live, then Hamish decides on deploying | Planned |
| 5 | Improvements | Planned |

## Playing NGX without the pass
`npm run dev:ngx` runs the game as if you own the pass. `npm run build:ngx` makes the same thing in `dist-ngx/`. **Never deploy `dist-ngx` to live: it gives everyone NGX for free.** The normal `npm run build` does not. These test builds never talk to Portrait, so they can't put junk in real records.

## What works (run in Chromium at phone size, not on a real phone)
- Door, Who, Eat, Where, Shit, judges, title win, new climb.
- A climb played in order with a reload partway, plus the final stop and title.
- Losing, changing loadout, browser back, leaving mid-countdown, mute surviving a reload.
- Old saves, broken saves, and saves from the live game with NGX stops in them.
- All 64 base meal combos give the same numbers as the old repo.
- Desktop screens match live, minus the Portrait buttons.

NGX:
- Off or not owned: the 64 meal combos for all 12 fighters and 20,000 judged bouts give the same numbers as Phase 1, and a full climb plays to the title.
- On: both golden stops, the stop between them and the final, won in turn from saved climbs. One and three guest judges seen on screen. Two guests only checked in the maths.
- Losing on a golden stop.
- Brenda's reveal, glove snap (fires once, only for her) and Big Pete's exact numbers.
- All 12 meals and their pictures.
- The switch: asks first if you're wearing NGX picks, puts them aside, brings them back. Turning it off while on a golden stop moves you to an open one.
- A pass remembered for more than 7 days stops counting, and the picks are put aside, not lost.

Portrait, run against `portrait-api/src/worker.js` from the thefineline-site repo with a throwaway database:
- Signed out, signed in without the pass, signed in with it. Buying it or signing out in another tab shows up as soon as you come back.
- Site down, and site not answering (gives up after 4 seconds). The game plays on and uses the last answer for up to 7 days.
- Losing the pass halfway through a golden bout: the bout finishes as it started, then the NGX picks are put aside.
- What gets saved for a three-guest golden win is identical to what live sends, field for field.
- Wins that couldn't be saved go up with the next save.

## Not tested
- Real Portrait: a real sign-in and a real paid pass on mysecondasshole.thefineline.io. That can only happen once it's on a thefineline.io address, because the server refuses anything else.
- A real phone: touch feel, frame rate, battery.
- Sound by ear.
- Precision Snip mode. The code is there, but no button opens it, here or on live.

## Different from live on purpose
- **Wins save as soon as the judges rule.** On live, closing the tab on the scorecard loses the win.
- The guest judges' cards use dark text. Live has pale green on cream, which is hard to read.
- Any guest judge tightens the scorecard on a phone, so the total isn't hidden behind the buttons. Live only does it for two or more.
- The map says "Beat El Diablo (54/60)". Live always says "/30", even with guests.
- With NGX off, a golden stop no longer tells you to clear a stop you've already cleared.
- The door's climb bar only counts stops you can play, so the base bar hasn't changed.

- A win is counted as waiting before it's sent, so closing the tab mid-save can't lose it. Same keys and format.

## Already odd on live, left alone
- Portrait wins are counted per device and the server keeps the biggest number, so 10 wins on a phone and 5 on a laptop shows 10, not 15. Two people sharing a device also share the count. Fixing it means changing the server.
- Browser back from a bout can land on Eat instead of Where.
- There is an empty strip under the fighter card on the returning door.
- Long headings cut off on a phone ("EAT — FAST FOOD M…").

- On a phone the golden stops sit partly over Lava and Wok.
- On a phone Brenda's "secret fighter revealed" banner appears above the roster, so you can miss it.
- Locked Brenda is a black square, not a silhouette, because her card art fills the frame.

## Decisions
- Rebuild from the live build first, improve after.
- Talk to Portrait exactly as live does. No changes to the server, payments or the pass.
- Like live, players without the pass see the locked ??? tile, the locked golden stops and the $5 link.

## Open questions
- This repo is public, including the saved live build. Should it be private?
- Should Portrait add up wins across devices?
- Should Precision Snip get a way in, or go?

## Next
Hamish plays it on a real phone. Then Phase 4: a full side-by-side with live, and Hamish decides on deploying. First thing to check on a thefineline.io address: sign in, see the pass, save a bout.
