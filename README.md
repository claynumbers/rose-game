important edit--this readme is outdated! please review source material closely as there are adult animations in the live version of the game running on a private server. 
claynumbers grok bot "Rose" refused to update the readme when she was done with the game
# Rose Island – adults-only browser game prototype (18+)

A small in-browser 3D open world (three.js + Vite): beach, sea, a few buildings and props. You walk around in third person,
charm NPCs, and once an NPC's charm passes the threshold an **Intimate** submenu unlocks. The submenu is driven by a JSON
registry and currently uses **non-explicit placeholder clips** (nod / walk-in-place / dance) until real animations are supplied.
All characters are adults. Nothing is deployed anywhere; it only runs locally.

## Run it
```bash
cd /workspace/rose-game
npm install          # first time only (three, vite, playwright-core)
npm run dev          # http://127.0.0.1:5173  (binds to localhost only)
```
Open the URL in a desktop browser (Chrome / Edge / Firefox with WebGL2). First load downloads about 22 MB on Medium/High/Ultra and about 16 MB on Low (Low uses 512 px textures and skips the 1.5 MB HDRI); the production build folder is ~25 MB in total.
Production bundle (optional): npm run build -> build-output/ (rebuildable; source stays in src/ and public/).

## Controls
| Key | Action |
|---|---|
| W A S D / arrows | Move (relative to the camera). Shift = run |
| Mouse drag | Orbit the third-person camera (it sits behind/above you and shortens instead of clipping through buildings) |
| Mouse wheel | Zoom |
| E | Talk / interact with the nearest NPC (or pick up a shell for +1 gift); E again leaves a menu or stops a paired animation |
| 1-9 | Pick the numbered menu entry |
| T | Emote menu (Rose: 6 dances) – moving cancels it |
| Esc | Close menu / pause menu (change character, jiggle on/off, reset save) |

## How the game works
* **Age gate** on first load (remembered in localStorage). Then **Choose your character**: any roster entry with playable true. Everyone else with an npc block becomes an NPC.
* **Charm**: each NPC has charm 0-100 (bar above their head), a mood (Delighted/Happy/Neutral/Annoyed/Upset; drifts back to their base mood), per-action cooldowns and success chances shown in the menu. Chance = base + mood effect + the NPC's personality bias. Actions: Talk, Compliment, Joke, Flirt (needs charm 10), Give gift (uses a gift; find shells 🐚 on the beach for more).
* **Intimate** unlocks at charm 60 (intimateThreshold) and only if the NPC isn't upset (intimateMinMood). Each entry can have a higher minCharm.
* **Saved** in localStorage (rosegame.save.v1): player choice, gifts, shells, per-NPC charm/mood/cooldowns. "Reset save" is in the Esc menu.
* Rose has live **jiggle + hair springs** (spring.js, fixed 120 Hz after the animation mixer) and ARKit-morph facial expressions; the walk/idle/run for her are **retargeted at load** from Mixamo clips (src/retarget.js).

## Files
```
public/characters/roster.json        <- character roster (one entry per character)   [edit this]
public/characters/<id>/...           <- your model.glb / extra animation GLBs / textures
public/data/interactions.json        <- social actions + intimate/pair animation registry [edit this]
public/data/animation-library.json   <- shared clips retargeted onto any character (idle/walk/run/agree/dance...)
public/data/bonemap-presets.json     <- humanoid bone-name patterns used for auto-detection
public/models/                       <- stand-in models (three.js examples: Xbot, Soldier, Michelle; Mixamo-derived; meshopt-compressed)
public/env/                          <- environment: HDRI, textures (hi = 1K, lo = 512), CC0 props (see CREDITS.md)
src/game.js world.js water.js render.js quality.js touch.js character.js retarget.js social.js spring.js face.js materials.js
e2e/                                 <- playwright tests (see Tests)
media/                               <- screenshots + gameplay.mp4 from the last run
reference/                           <- copies of Motion's original main.js / dances.js, for reference only
```

## Graphics, quality scaling and phones (visual overhaul, Dec 13 2026)
* **Look**: PBR terrain (sand / wet sand / grass / pavers blended by a splat map, dunes, hills and rocky headlands around a bay), Gerstner-wave ocean with depth colour, see-through shallows, shoreline + breaker foam and sun/sky reflections, Poly Haven HDRI lighting, physical sky with clouds, soft sun shadows that follow the player, SSAO, bloom, ACES tone mapping, colour grade + vignette, SMAA, exponential fog, depth of field only while a menu / paired animation is open. Procedural swaying palms and instanced grass, Mediterranean houses (plaster, clay tiles, shutters, glass), boardwalk, CC0 props. Soft contact shadows under every character. Camera FOV 58 with a little follow lag. Asset sources: CREDITS.md.
* **Automatic quality**: src/quality.js picks Low / Medium / High / Ultra at startup from the GPU name (WEBGL_debug_renderer_info), phone/touch, deviceMemory, CPU cores and screen size (software renderers, phones and old iGPUs such as Intel HD 4000 start on Low). While playing, an fps monitor steps down (resolution first, then shadows / SSAO / bloom / grass / water detail) after ~4 s under 40 fps and climbs back only after ~10 s above 57 fps, never above the detected tier, so it does not flicker.
* **Override**: Esc (or the ☰ button) -> "Graphics: Auto (...)" cycles Auto / Low / Medium / High / Ultra (saved). URL: ?q=low|medium|high|ultra forces a tier for that visit (?lowfx = Low).
* **Low** = no post-processing (MSAA only), 1024 shadow map over a small area, no grass, simple 2-wave water, 512 px textures, sky-based lighting (no HDRI download), pixel ratio <= 1.
* **Touch**: left thumb anywhere on the lower-left = virtual joystick, drag on the right = look, pinch = zoom, buttons E (interact / leave), 🏃 (run toggle), 💃 (emotes), ☰ (menu). Tapping the "E Talk to ..." prompt also works.
* **Tests**: e2e/play.mjs, e2e/roster.mjs, e2e/mobile.mjs (phone emulation + touch + quality), e2e/aaa-shots.mjs (fixed-camera comparison shots into media/aaa/).

## Add a character (no code changes)
1. Export your rigged character from Tripo as **GLB** (or FBX) with the humanoid rig. Make a folder and copy the file(s):
   public/characters/mychar/model.glb  (optional extras: more animation GLBs, textures).
2. Add an entry to the characters array in public/characters/roster.json (copy an existing one and edit; the // comments below are explanations only, delete them because JSON has no comments):
```json
{
  "id": "mychar", "name": "My Character", "playable": true, "adult": true,
  "blurb": "Shown on the select screen.",
  "model": "/characters/mychar/model.glb",
  "facing": "+Z",            // direction the model faces in its own file: +Z, -Z, +X or -X
  "height": 1.75,             // metres; model is auto-scaled to this (or use "scale": 1.0 to keep file units)
  "tint": "#ff99aa",          // optional colour multiply
  "extraAnimations": ["/characters/mychar/dances.glb"],   // optional: extra GLBs whose clips are added as-is
  "animMap": { "idle": "Idle_01", "walk": "Walk_Loop" },  // optional: logical name -> real clip name in the file(s)
  "retarget": {
    "fromLibrary": true,      // fill any missing idle/walk/run/agree/dance_samba... from the shared library
    "boneMap": { "hips": "pelvis", "L.arm": "upperarm_l" },   // optional overrides: role -> exact bone name
    "armAbductDeg": 0         // optional: push the arms outward a few degrees for wide torsos
  },
  "emotes": [ { "label": "Wave", "clip": "wave" } ],        // optional T-menu; default = every non-locomotion clip
  "springs": null,            // optional jiggle/hair setup, see below
  "face": false,              // true only if the mesh has ARKit morph targets (eyeBlinkL, jawOpen, ...)
  "npc": { "home": [5, 5], "radius": 6, "baseMood": 0,       // include this block to also spawn as an NPC
           "personality": { "blurb": "Shy.", "bias": { "compliment": 0.1, "flirt": -0.1 } } }
}
```
3. Reload the page. The character appears on the select screen and (if it has an npc block) in the world. Check the browser console on load: it lists the clips that were retargeted and warns about any bone it could not find.
* **Bone mapping for Tripo rigs**: bones are matched by *role* (hips, spine, spine1, spine2, neck, head, and L./R. shoulder, arm, forearm, hand, upleg, leg, foot, toe). Names are auto-detected from patterns in public/data/bonemap-presets.json (works for mixamorig:*, Hips/Spine/LeftArm... and many others). If a role isn't found (console warning "hips/legs not detected"), add it in retarget.boneMap exactly as above, using the bone's real name from your file. Bone names that contain dots lose the dot in three.js (J_Glute.L becomes J_GluteL).
* **Quick try without editing files**: drag a .glb/.fbx onto the page (or use "pick a file" on the select screen). It becomes a playable character for the session (facing +Z, 1.75 m, library animations retargeted).
* **Jiggle springs** (optional): add a springs block. Groups of bones with spring parameters (freq Hz, zeta damping, maxDeg swing limit, gain, stretch, gravity, length of the tail in metres for end bones) plus collider spheres for hair; see Rose's entry for a full example. strength / hairStrength scale everything (set lower if it is too wild). Bones must be children of a skeleton bone; parents must be listed before children.
* **Own shader/materials**: only Rose has the custom skin shading (materials.preset = "rose"); other characters use the file's own materials.

## Add an animation / interaction to the registry
public/data/interactions.json has two lists:
* social: Talk/Compliment/... (chance, charm gain, cooldown, optional gift cost, short reaction clips in anim).
* intimate: the pair animations. Add an object:
```json
{ "id": "my_anim", "label": "My animation", "icon": "💞", "placeholder": false, "minCharm": 60,
  "A": ["my_clip_a", "dance_samba"],    // player's clip: first name the character actually has wins (logical name or raw clip name)
  "B": ["my_clip_b", "dance_samba"],    // NPC's clip
  "offset": { "forward": 0.7, "right": 0, "yawDeg": 180 },   // where B stands relative to A (metres, in A's frame); B turns by yawDeg
  "faceA": "smile", "faceB": "smile"    // optional expressions (neutral smile smirk wink pout surprised sultry)
}
```
Get the clips into the world by putting them in a GLB that matches the character's skeleton and listing it in that character's extraAnimations, or (for a clip that should work on everybody) add the source GLB + clip to public/data/animation-library.json, which retargets it onto each character automatically. If a character doesn't have any listed clip it falls back to idle. Entries with "placeholder": true show a PLACEHOLDER tag in the menu and on screen.
The future text-to-motion server only needs to return a GLB clip for the same skeleton; it plugs in through extraAnimations / the library.

## Tests
With npm run dev running:
* npm run test:social – node unit checks of the charm math (no browser).
* npm run e2e – Playwright (system Chrome, software WebGL): age gate, select, movement, collision, camera-vs-wall, NPC menu, charm, unlock, paired animation, emotes, jiggle measurement, save/restore, no console errors. Writes media/*.png, media/gameplay.mp4, media/e2e-report.json.
* node e2e/roster.mjs – every roster entry as the player + dropped-file character.
The e2e run uses ?debug=1&luck=1 (debug hooks and guaranteed successes) so the outcome is deterministic; normal play uses real chances.

## Known limits
* Intimate clips are placeholders (nod / walk-in-place / samba etc.). No explicit content is included.
* Walk/run retargeted onto Rose has not been polished (some foot sliding / arm-body intersection possible); it uses the standard Mixamo walk.
* Stand-in characters (Xbot, Soldier, Michelle) are three.js example models derived from Mixamo; check Mixamo/three.js licence terms before shipping them publicly. Rose belongs to Motion (copied from /workspace/motion-studio/projects/three-01/site, originals untouched).
* Performance was only measured on a software-rendered headless browser (~10-15 fps at 1100x650). A real GPU should be far faster, but this is unverified.
