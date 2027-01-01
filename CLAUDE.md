# My Second Asshole

Food-court toilet contest, treated like an Olympic event. React 19, Vite, canvas. **The tone never winks at the player.**

## Before any deploy
The live game at mysecondasshole.thefineline.io was not built from this repo. Its source was lost, so it is being rebuilt here in phases: read `HANDOVER.md` first. NGX and Portrait are back in from Phase 3 on, but do not deploy until the Phase 4 check against live is done and Hamish says so. The saved live build is on the `live-build-2027-01-01` branch. Pushing to main does not deploy; live is the Cloudflare Worker `msa-cloudflare-17`.

## Commands
```
npm install
npm run lint         # typecheck
npm run build        # into dist/
npm run dev:ngx      # play as if you own NGX
npm run build:ngx    # same, into dist-ngx/. Never deploy it
```
There are no automated tests. Play the change in a browser before saying it works.

## Where things are
- `src/App.tsx`: screens and flow. `src/components/PoopLogCanvas.tsx`: main canvas.
- `src/utils/assEngine.ts`: contest logic. `judgesScoring.ts`: scoring. `audio.ts`: all sound. `gameData.ts`: content. `saveData.ts`: saves. `flow.ts`: where Back and Next go. `ngx.ts`: who has NGX, and the on/off switch. `portrait.ts`: the pass check and saving records on thefineline.io.
- `index.html` holds the loading screen; `src/main.tsx` tells it the game has started.

## Rules
- Player data sits in `msa_*` localStorage keys. Do not rename them or change their format without a migration.
- The base game stays free and complete. With NGX off, it must be unchanged.

## Working with Hamish
- Plain language, Australian English. Explain what changed, why, and how to test it.
- Work in small phases that each end in something testable. Say what was built, what was tested and what is only planned.
- Ask before deleting or rewriting working code or art, adding a dependency or cost, deploying, or touching payments, player data or keys.
- The art is Hamish's own. Do not replace or regenerate it.
- Work on a branch and let Hamish merge.
