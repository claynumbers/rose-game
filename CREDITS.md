# Credits and licences

## Environment assets (all CC0 / public domain, from Poly Haven, https://polyhaven.com, licence: https://polyhaven.com/license)
Downloaded via the Poly Haven API on 2026-12-13, then resized/re-encoded (textures 1024 px for Medium+ in public/env/tex/hi, 512 px for Low in public/env/tex/lo; models simplified + meshopt-compressed with 256-512 px textures in public/env/models).

| Asset | Type | Used for |
|---|---|---|
| spiaggia_di_mondello (1k .hdr) | HDRI | image-based lighting / reflections on Medium, High, Ultra |
| dense_sand | texture (diff/nor_gl/arm) | dry + wet sand, see-through shallows |
| leafy_grass | texture | grass ground |
| concrete_pavers_02 | texture | paths, house plinths |
| white_plaster_02 | texture | house walls (tinted) |
| clay_roof_tiles_02 | texture | hip roofs |
| weathered_brown_planks | texture | boardwalk, shutters, doors, tiki counter, lifeguard tower |
| palm_tree_bark | texture | palm trunks, tiki poles |
| thatch_roof_angled | texture | tiki-bar roof |
| namaqualand_boulder_02 / 04 / 05 | models | boulders, rocky headlands |
| street_lamp_01, painted_wooden_bench, wooden_crate_01, barrel_03, wooden_picnic_table, outdoor_table_chair_set_01, lifebuoy, fern_02, ocean_buoy | models | street furniture and beach props |

## Other
* waternormals.jpg: from the three.js repository examples (MIT licence, https://github.com/mrdoob/three.js/blob/dev/LICENSE), resized.
* three.js (MIT), postprocessing by pmndrs (zlib licence), Vite (MIT).
* Procedural (made in code, no external asset): terrain/dunes/hills, ocean shader, palms and their fronds, grass, houses, umbrellas, towels, surfboards, shells, signage.
* Characters: Rose by Motion (user's own asset). Stand-in NPCs Xbot / Michelle / Soldier come from the three.js examples (Mixamo-derived; for prototyping only - replace before any public release). The copies in public/models and public/characters/rose/dances.glb were re-compressed (keyframe resample + meshopt); originals are unchanged at their source.

## MasterPuppet "Unity Sex Animation: Romance Pack" by MasterPuppet
* Title: "Unity Sex Animation: Romance Pack" by MasterPuppet, https://masterpuppet.itch.io/unity-sex-animation-romance-pack (purchased by the user; the full pack, kept unshipped in vendor-src/masterpuppet/romance/).
* Licence: commercial use is OK; no reselling or redistributing the animations themselves (raw or converted). They ship only inside the game build.
* What the game uses: the 10 paired 0.5 s loops from "Romance Pack[FBX]" (Female_* / Male_* Standing/Crouching/Resting Lotus, Crouching/Resting Spooning, Resting/Sitting Cowgirl, Resting ReverseCowgirl, with Loop0/Loop1 variants where the pack has them). They run on the pack's own Unity humanoid rig, rebuilt from Tpose.fbx and exported by vendor-src/masterpuppet/romance-work/build_romance_glb.mjs into public/animations/masterpuppet-romance.glb. At load the game retargets them onto every character (src/retarget.js; the pack's rp_* clips are retargeted on first use and keep the pack's ground contact so lying and sitting poses rest on the floor). The Male_* partner stands 0.3 m behind the Female_* partner (the pack readme's layout).
* Roles are not tied to gender: "role 1" = the Female_* clips, "role 2" = the Male_* clips; any two characters can play either role (each pose has a "swapped roles" menu item).
* Not used: the Climax and single-frame Pose clips, the Unity package, the combined "[FBX Alt]" files, and the Anima mesh (its bind pose is in a different axis space from its animations, so it cannot serve as a retarget rest pose; the Anima mesh itself is not shipped).
* The earlier free demo (standing lotus from the pack's free "[Demo]" unitypackage, decoded from Unity muscle curves) was replaced by the pack's real Standing_Lotus loop; the old glb is kept out of the build in vendor-src/masterpuppet/demo/.
