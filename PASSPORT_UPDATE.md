# Island Passport update

This branch is based on main at `6a71a87178b99e4812a036bfba854bc71a96e8e3`. Existing models, clips, and server configuration are unchanged.

## Run
```sh
npm ci
npm run dev
```
Open the localhost URL printed by Vite for the existing 3D game. A separately distributed lightweight 2D mechanics preview omits 3D assets and uses its own browser save.

## New loop
- Meet two distinct custom NPCs, complete three distinct successful Talk/Compliment/Joke interactions, and collect three shells.
- Finish all three goals to get a permanent passport stamp, two bonus gifts, and a new outing with respawned shells.
- Every two stamps advances the player's title (six titles); later outings increase the social goals. Progress is saved alongside the existing save, without migrating or clearing relationship data.
- NPC spawns exclude the four stand-in model entries; they remain selectable player models for compatibility.
- Mobile controls now hide when a modal is open, the conversation panel becomes a bottom sheet with a Close button, and the controls respect safe-area insets.
- Existing paired interactions have Previous/Stop/Next controls and keyboard brackets. No new animations or assets were added. Cycling reuses eligible existing entries without awarding repeated stop bonuses.
- No live server, payments or multiplayer changes.

## Verification
`npm run test:passport` exercises the pure progression implementation.
The full 3D runtime and legacy browser tests still need to be checked on a machine with the full asset checkout. Some old browser fixtures assume stand-ins spawn as NPCs and need updating for the custom-only roster.
