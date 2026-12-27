# MasterPuppet free demo - raw files and conversion pipeline
Downloaded 2026-12-13 from https://masterpuppet.itch.io/unity-sex-animation-romance-pack (free demo upload 8436757 and "Anima.rar" upload 12472856), no account needed:
  curl page -> csrf_token cookie/form -> POST <page>/file/<upload_id> -> JSON {url} (signed, 60 s) -> curl url. (Do NOT redistribute these files; licence = author comment only, see ../../CREDITS.md.)
- demo_romance.rar -> demo/pkg/*/asset = Unity .anim (humanoid muscle curves, 60 fps, 0.5 s loop). Male = 0c5702f1..., Female = 328e5897...
- anima.rar -> anima/Anima/Anima_Unity.fbx, Anima_Unreal.fbx = ASCII FBX 7.7 (Blender 5.2 cannot import ASCII FBX; three.js FBXLoader can). Auto-Rig-Pro style rig, A-pose, 182 cm, faces -Z, units cm.
- _tools/ : node-unrar-js extractor (x.mjs).
- work/parse_anim.py (../parse_anim.py), work/solve.py (muscle/goal decoder + two-bone IK), work/build_json.py -> lotus_world.json, work/make_glb.mjs -> public/animations/masterpuppet-lotus-demo.glb
Rebuild: cd work && python3 build_json.py && cd ../../.. && node vendor-src/masterpuppet/work/make_glb.mjs vendor-src/masterpuppet/work/lotus_world.json public/animations/masterpuppet-lotus-demo.glb

## Full Romance pack (NB-10, 2026-12-13)
- romance/*.rar extracted to romance/x/ with _tools/x.mjs (node-unrar-js).
- Used: romance/x/Romance Pack[FBX]/Romance Pack[FBX]/{Female,Male}/*_Loop*.fbx + Tpose/Tpose.fbx (Unity Starter-Assets style humanoid, cm, faces +Z, character-left = +X).
- Not used: the Anima FBX (Anima_Sex_Animations_Romance_Pack.fbx, 81 clips) - its bind/default pose is X-up while its animation curves are Y-up, so it cannot be a retarget rest pose; Climax / Pose clips; the .unitypackage; the [FBX Alt] combined files.
- Pair layout (pack readme): the Male_* partner stands 0.3 m back on the shared forward axis -> interactions offset forward -0.3 / swapOffset +0.3, yaw 0. romance-work/pair-geometry.json has the per-pose hip/head positions.
Rebuild: node vendor-src/masterpuppet/romance-work/build_romance_glb.mjs "vendor-src/masterpuppet/romance/x/Romance Pack[FBX]/Romance Pack[FBX]" public/animations/masterpuppet-romance.glb
