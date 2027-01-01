# My Second Asshole

Food-court toilet contest, treated like an Olympic event. React 19, Vite, canvas. **The tone never winks at the player.**

## Before any deploy
As of 1 January 2027, the live build at mysecondasshole.thefineline.io has NGX, Portrait entitlement and records code that is not in this repo. **Its source is missing from GitHub**; only the compiled build is saved, on the `live-build-2027-01-01` branch. Get the source in here before building on or deploying from this repo, or the live game goes backwards. Pushing to main does not deploy; live is the Cloudflare Worker `msa-cloudflare-17`.

## Commands
```
npm install
npm run lint         # typecheck
npm run build        # into dist/
```
There are no automated tests. Play the change in a browser before saying it works.

## Where things are
- `src/App.tsx`: screens and flow. `src/components/PoopLogCanvas.tsx`: main canvas.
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
