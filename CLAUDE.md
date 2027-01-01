# My Second Asshole

Food-court toilet contest, treated like an Olympic event. React 19, Vite, canvas. **The tone never winks at the player.**

## Status (1 January 2027)
- The live build's missing source (the work between 31 Dec 12:17pm and `msa-cloudflare-17`) was rebuilt from the compiled game: NGX, Portrait, Nurse Brenda, golden stops, alien guest judges, the door, climb flow and the cream and gold look. The original source was never found. The compiled build is kept on the `live-build-2027-01-01` branch.
- **Tested** against a copy of live in a browser, with fixed time and dice: door, Who, Eat, Where, bouts won and lost, scorecard exits, title win, Precision mode, pop-ups, browser Back, NGX on and off, an old save and a damaged save. Same pages, same saves, same Portrait submissions. Portrait was faked for these tests.
- **Not tested:** a real Portrait sign-in, a real NGX account, a real phone, sound by ear.
- **Pushing to `main` updates the live game** at mysecondasshole.thefineline.io (Cloudflare Worker `msa-cloudflare-17`). Ask Hamish before merging to `main`, and never upload to Cloudflare by hand.
- To undo a bad release: Cloudflare > Workers > `msa-cloudflare-17` > Deployments > roll back. The last hand-uploaded version is `adec1e85`.

### Known bugs, in live and here
- The "GOLDEN BOWL +10%" banner sits over the stats panel instead of the top left of the bowl. `.golden-banner` sets `position: relative`, which beats the `absolute` class.
- On Who, pressing Escape to close Records or Help also sends you back to the door (keyboard only).

## Commands
```
npm install
npm run lint         # typecheck
npm run build        # into dist/
```
There are no automated tests. Play the change in a browser before saying it works.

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
