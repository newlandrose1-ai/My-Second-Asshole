# My Second Asshole

Food-court toilet contest, treated like an Olympic event. React 19, Vite, canvas. **The tone never winks at the player.**

## Status (1 January 2027)
- The live build's missing source (the work between 31 Dec 12:17pm and `msa-cloudflare-17`) was rebuilt from the compiled game: NGX, Portrait, Nurse Brenda, golden stops, alien guest judges, the door, climb flow and the cream and gold look. The original source was never found. The compiled build is kept on the `live-build-2027-01-01` branch.
- **Tested** against a copy of live in a browser, with fixed time and dice: door, Who, Eat, Where, bouts won and lost, scorecard exits, title win, Precision mode, pop-ups, browser Back, NGX on and off, an old save and a damaged save. Same pages, same saves, same Portrait submissions. Portrait was faked for these tests.
- **Not tested:** a real Portrait sign-in, a real NGX account, a real phone, sound by ear.
- **Pushing to `main` updates the live game** at mysecondasshole.thefineline.io (Cloudflare Worker `msa-cloudflare-17`). Ask Hamish before merging to `main`, and never upload to Cloudflare by hand.
- To undo a bad release: Cloudflare > Workers > `msa-cloudflare-17` > Deployments > roll back. The last hand-uploaded version is `adec1e85`.

### Fixed after the rebuild
- The "GOLDEN BOWL +10%" banner is back at the top left of the bowl.
- Keys pressed in a pop-up no longer reach the screen behind it (door, Who, Eat). New screens with keyboard controls should call `keyBelongsToDialog` first.
- A win is stored as soon as the judges rule, so closing the tab on the scorecard no longer loses the stop or the title. `settleBout` writes the same values when the player leaves.
- A Portrait win is counted as waiting before it is sent, so the app being killed mid-save can't lose it.
- The scorecard tightens up with any guest judge, so the buttons don't push the total off a phone screen. Alien judge text is dark enough to read. The map shows the real judge total (54/60), not always "/30".

### Phone fixes (Phase 5)
- Stops can have a `phoneMapPos` in `gameData.ts`, used below 640px, where the floorplan is a fixed 640px wide and swipes sideways. It opens centred on the chosen stop, and no stops overlap.
- Brenda's reveal banner is pinned under the top bar and closes after 4 seconds.
- Locked Brenda uses `public/assets/roster/13-secret.webp`: Hamish's card with her blacked out and her name removed. The original card is untouched.
- Still there: on tablets and desktop Gilded Servo overlaps the corners of Lava and Wok.

### Medal ceremony
- Plays when a title win leaves the scorecard with Next Match, then shows the championship card, which can replay it. About 33 seconds. Skip button, Escape or browser Back leaves early. Base game, not NGX.
- `src/components/MedalCeremony.tsx`. Gold is the player, silver is the final's rival, bronze is the last different rival beaten on that climb. The log is the player's own meal, wider for a longer log.
- The anthem is an original tune in `audio.ts` (`playAnthem`, `stopAnthem`). Muting stops it, and it does not pick up again.
- It is not saved. The title is stored before it starts, so closing the tab only misses the show.

### Food court crowd
- `src/components/CourtCrowd.tsx`: rival faces along the bottom edge of the bowl in climb bouts, not Precision Trial. 4, 6, 8 then 9 seats by round. Rivals beaten on this climb are seated first, and the current rival is never in the crowd. Base game, not NGX. Looks and sound only, no effect on scores.
- Strain 60: they go still and lean in. 87: they gasp. Keep the gasp high: at 76 it went off every couple of seconds in normal play. Smack landed: ooh. Longer than a rival who has finished: applause. Shart: silence, then one cough. Clean snip: applause, or an ovation at Sentient quality and up. Snap or early drop: groan.
- They duck out when the log is inspected. They never take taps.
- Sounds are `playCrowd` and `stopCrowd` in `audio.ts`. They also play on a winning verdict and at the medals in the ceremony.

### Cut-off text on phones
- Nothing is cut at 360 or 390px wide on Who, Eat, Where, the bout or a three-judge scorecard. Below 640px, headings shrink to fit and names, jokes and descriptions wrap. Use `sm:truncate`, not plain `truncate`, for anything a player needs to read.
- Eat's food cards put the words under the picture when the card is narrow (phones and tablets).
- Dropped on phones because it is shown elsewhere: the rival's name in the bout's top bar, the target in Precision Trial's top bar, and the fighter and meal names on Change Who and Change Eat.
- Still cut: small notes on scorecards with alien guest judges, and a few labels on 320px phones.

### Holding buttons and still screens on phones
- Holding anything on a touch screen must not open the browser's copy or save menu. `index.css` turns off the callout and selection, `App.tsx` cancels `contextmenu`, and buttons marked `data-hold` (Push, Fart) cancel the touch itself in `StrainControlPanel.tsx`. Links keep their menu. Put `data-hold` on any new hold button in that panel.
- Below 640px the bout is pinned to the screen (`.bout-screen`). The bowl takes the spare height and the control panel is a fixed height (204px), so nothing moves from push to snip to flush. Anything added to that panel has to fit in that height.
- The page shell clips sideways, because the slide between pages made phones widen the whole page for a moment.
- **Not tested on an iPhone.** The checks were in Chromium, which has no callout.
- Phones with the browser's bars showing can be as short as 553px. Under 640px tall the panel and frame tighten up (178px panel), and under 305px of bowl the whole stall is drawn to scale (`stallScale`) so the drop to the water keeps its size. Test at 375x553, not just full screen heights. Canvas clicks have to divide by `stallScale`.

### Floating log
- After the thunk the log dips, rises and floats on the surface until the flush (`buildFloatPose` and `lift` in `PoopLogCanvas.tsx`). It used to sink out of view. Longer logs curl into an S to fit the pond. Looks only, scores are untouched.
- The inspection ruler lies along the top of the log. Its width is the log's width on screen, and the number is the true length.
- Tapping pushes the log under and it bobs back. Bobbing stops with reduced motion on.

### Fun audit Phase 1 (2 January 2027)
- Countdown ticks (`playCountdownTick`) and a starter's whistle (`playStartWhistle`); Brenda keeps her glove snap.
- `playWaterWarning` plus a buzz as the water gap crosses 8 cm and 4 cm (`waterWarnRef` in App.tsx).
- Buzz on snip, snap and the thunk (PoopLogCanvas).
- `saveRecord` keeps the newest 20 plus any older run holding the best points, length or weight. Same key and format.
- `grand_cru_pinch` is awarded on a clean snip at Sentient or Grand Cru.
- Fart balance was left for Phase 2, below.

### Fun audit Phase 2
- **Stage 1, fart balance: live, merged on Hamish's say-so (2 January 2027).** Fart growth 4.8 to 1.6 cm/s (`FART_GROWTH_CM_PER_SEC` in App.tsx). Push stays 2.6. Cooling is unchanged.
- Seconds to reach 40 cm, Big Pete with the default meal, before then after: push and fart 12.7 to 18.2, push and rest 30.1 to 30.3, holding fart only 8.6 to 24.9.
- Still true: holding fart from 0.5 cm never builds strain, so it is slow but has no risk, and it still reaches 100% quality. Open.
- **Stage 2, rival pacing: live (2 January 2027).** All of it is in `src/utils/rivalPacing.ts`. Rivals ease off around 75 strain, push again at 38, and snip at their `targetLength`. They used to bail out at 8 to 15 cm within 7 seconds.
- 1000 simulated bouts each: every rival reaches their target, in 18 to 27 seconds (Gamer Jax quickest, Chef Rigatoni slowest). They no longer snap, so Blitz Brody's rival-snapped bonus can't come up. Open.
- They start on the whistle, not during the countdown, and keep going after the player snips. Flushing early plays out the rest at once (`finishRival`), so the scorecard always shows a finished rival.
- Major Caliper compares against what the rival actually made. That was floored at 90% of target and is now the full target, so the mark is up to 11% harder. Pass marks are unchanged.
- **Soft wins: short-measure rule live (2 January 2027).** A bot won 26 cm to 38 on quality alone. Being more than 4 cm behind a rival who snipped now costs 1 point per extra cm off the total (`shortMeasureFreeCm`, `shortMeasurePerCm` in `judgesScoring.ts`), scaled up with guest judges, and the scorecard shows it. Raising the pass marks was tried on paper first and can't do it: marks high enough to stop a showy 12 cm loss also block ordinary play at the first stop. Pass marks are unchanged.
- Worked out for every stop: steady play can win from about 5 to 8 cm behind, three smacks from about 8 to 11. Heavy meals and NGX golden bowls stretch that by a cm or two.
- Scorecard total covered by the buttons on short phones: fixed, live (2 January 2027). Loss buttons share a row, short screens drop the fighter photo (and judge faces under 640px), and if it still doesn't fit the card scrolls the total above the buttons (`allRevealed` effect in `JudgesScorecardModal.tsx`, rules at the end of `index.css`).
- **Big Tony eased for a first bout: built and tested on `fix/easier-tony`, not merged.** His target is 22 cm, was 27. Steady play now beats him from about 18 cm, messy play from about 19 (both were about 22). Judging rules unchanged, Taco Chad still 30.
- **Stage 3, Blitz Brody's degree of difficulty: live (2 January 2027).** +1 from Brody when strain peaked at 85 or more with the log at 15 cm or longer (`nerveDifficultyMinCm`, `nervePeakRef`), and the snip was clean (not a snap, not an early drop). His card says so. `nerveDifficultyPeak` and `nerveDifficultyBonus` in `judgesScoring.ts`.
- `peakTension` in records is now the real peak (`peakTensionRef` in App.tsx). It used to be the strain at the snip. Same key and format, older records keep their old number.
- In play it can be worth 2: going past 85 also triggers the panicked face, and Brody already paid for facial range (24 cm against Big Tony scored him 6 calm, 8 in the red).
- Short measure still holds: the point buys 2 cm at most, usually 1 or less.
- Planned, not started: tone pass list.

### Open questions for Hamish
- Big Tony (22 cm) to round 2 (32 to 35 cm) is now a 10 cm jump or more. Too steep?
- The mall has no name since "Westfield" came out. Does it need a made-up one? Real company names and "Olympic" stay out of anything players see.
- Should reckless and greedy rivals sometimes snap? `personality` is in the data but nothing uses it.
- Should holding fart on its own keep growing the log, or only while there is strain to let off?
- Portrait keeps the highest win count, not the sum, so wins on two devices don't add up. Fixing it means changing the server.
- Precision Snip is only reachable from Eat > Inspect > Precision Trial. Should it be easier to find?
- The ceremony's podium, flags, medals and cushion are simple code-drawn shapes. Does Hamish want to draw them?

### The other rebuild
The `claude/phase-*` branches are a second rebuild of the same game, kept for reference only. Everything worth having was moved here. Do not merge them.

## Commands
```
npm install
npm run lint         # typecheck
npm run build        # into dist/
npm run dev:ngx      # test build: plays as if NGX is owned, never talks to Portrait
npm run build:ngx    # the same, into dist-ngx/
```
**Never deploy `dist-ngx/`: it gives everyone NGX for free.** `npm run build` is not affected.

There are no gameplay tests. Play the change in a browser before saying it works.

## Automatic checks
GitHub runs `.github/workflows/checks.yml` on every push to any branch: type check, test build. Cloudflare does not wait for it, so push to a branch and see it pass before merging to `main`.

## Where things are
- `src/App.tsx`: game state and flow. `src/screens.tsx`: screens that download on demand. `src/utils/screenFlow.ts`: what Back and the scorecard buttons do.
- `src/utils/portrait.ts`: Portrait and NGX ownership. `ngxPicks.ts`: what happens to NGX picks when NGX is off. `saves.ts`: loads and repairs saves.
- `src/components/PoopLogCanvas.tsx`: main canvas.
- `src/utils/assEngine.ts`: contest logic. `judgesScoring.ts`: scoring. `audio.ts`: all sound. `gameData.ts`: content.

## Rules
- Player data sits in `msa_*` localStorage keys. Do not rename them or change their format without a migration.
- The base game stays free and complete. With NGX off, it must be unchanged.

## Working with Hamish
- Plain language, Australian English. Explain what changed, why, and how to test it.
- Work in small phases that each end in something testable. Say what was built, what was tested and what is only planned.
- Ask before deleting or rewriting working code or art, adding a dependency or cost, deploying, or touching payments, player data or keys.
- The art is Hamish's own. Do not replace or regenerate it.
- Work on a branch and let Hamish merge.
- `archive/public-assets` holds files the game does not use (old art, intro video, AI Studio leftovers). Kept, not shipped.
