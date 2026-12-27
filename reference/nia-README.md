# char-a

char-a: adult woman (dark skin, long black curly hair with blunt bangs, gold hoops and bangles), sleeveless rust/orange ribbed mini dress, strappy gold heels. Clothing as provided.

Drop-in character for the three-01 viewer / Rose's game. It uses the same skeleton naming as three-01 `model.glb`, so three-01 `js/spring.js`, `js/face.js` and `js/dances.js` drive it unchanged.

## Files

| file | size | what |
|---|---|---|
| model.glb | 4.56 MB | skinned character, 42 face morphs, eye bones, 1 s rest clip `ArmatureAction` (three-01 main.js needs gltf.animations[0]) |
| dances.glb | 6.46 MB | three-01 dances (blended, belly, samba, hiphop, salsa) re-targeted to this body: rest offsets from this rig, Hip/IK translation scaled by hip height |
| face_ext.js | small | optional: adds blink/angry/sad presets and lets face.js drive all morphs (`extendFace(face)`) |

glTF extensions: EXT_meshopt_compression, KHR_mesh_quantization, KHR_texture_basisu (load with GLTFLoader + KTX2Loader + MeshoptDecoder, as three-01 main.js does).

## Meshes

- BodyMesh: 147826 tris, materials MAT_Skin, MAT_Suit, MAT_Hair, MAT_Metal
- EyeL: 1392 tris, materials MAT_Eye
- EyeR: 1392 tris, materials MAT_Eye
- FaceMesh: 17495 tris, materials MAT_Face, MAT_Socket, MAT_Lash, MAT_Mouth, MAT_Teeth, MAT_Brow, 42 morphs

Material names follow three-01 (MAT_Skin, MAT_Face, MAT_Hair, MAT_Suit, MAT_Lash, MAT_Brow, MAT_Eye, MAT_Teeth, MAT_Mouth, MAT_Socket ...), so `buildMaterials()` in three-01 materials.js re-skins it. Note: three-01 MAT_Suit is an orange latex look. For this character, use a plain physical material on the atlas instead (the test-site copy has the one used for the stills).

## Bones (97)

- **core** (78): BoneRoot, Hip, Pelvis, L_Thigh, L_Calf, L_CalfTwist01, L_CalfTwist02, L_Foot, L_ToeBase, L_KneeShareBone, L_ThighTwist01, L_ThighTwist02, R_Thigh, R_Calf, R_CalfTwist01, R_CalfTwist02, R_Foot, R_ToeBase, R_KneeShareBone, R_ThighTwist01, R_ThighTwist02, Waist, Spine01, Spine02, L_Clavicle, L_Upperarm, L_Forearm, L_ElbowShareBone, L_ForearmTwist01, L_ForearmTwist02, L_Hand, L_Index1, L_Index2, L_Index3, L_Mid1, L_Mid2, L_Mid3, L_Pinky1, L_Pinky2, L_Pinky3, L_Ring1, L_Ring2, L_Ring3, L_Thumb1, L_Thumb2, L_Thumb3, L_UpperarmTwist01, L_UpperarmTwist02, NeckTwist01, NeckTwist02, Head, FacialBone, L_Eye, R_Eye, R_Clavicle, R_Upperarm, R_Forearm, R_ElbowShareBone, R_ForearmTwist01, R_ForearmTwist02, R_Hand, R_Index1, R_Index2, R_Index3, R_Mid1, R_Mid2, R_Mid3, R_Pinky1, R_Pinky2, R_Pinky3, R_Ring1, R_Ring2, R_Ring3, R_Thumb1, R_Thumb2, R_Thumb3, R_UpperarmTwist01, R_UpperarmTwist02
- **jiggle** (4): J_Glute.L, J_Glute.R, J_Breast.L, J_Breast.R
- **hair** (9): H_0_0, H_0_1, H_0_2, H_1_0, H_1_1, H_1_2, H_2_0, H_2_1, H_2_2
- **eyes** (2): EyeBall.L, EyeBall.R
- **ik** (4): IK_Foot.L, Pole.L, IK_Foot.R, Pole.R

three.js strips the dots (J_Breast.L becomes J_BreastL, EyeBall.L becomes EyeBallL), and those are the names spring.js and face.js look up.

## Spring params (three-01 spring.js DEFAULTS, used unchanged)

```js
export const DEFAULTS = {
  breast: { freq: 2.25, zeta: 0.11, maxDeg: 26, stretch: 0.05, gain: 1.3, gravity: 1, length: 0.138 },
  glute:  { freq: 2.6, zeta: 0.16, maxDeg: 20, stretch: 0.04, gain: 1.2, gravity: 1, length: 0.112 },
  hair:   [{ freq: 1.6, zeta: 0.45, maxDeg: 10 }, { freq: 1.3, zeta: 0.40, maxDeg: 14 }, { freq: 1.1, zeta: 0.35, maxDeg: 18 }],
};
```

Jiggle: J_Breast.L/R and J_Glute.L/R. Hair: H_<chain>_<seg> chains, 3 segments each, colliding with the body spheres in spring.js.

## Face morphs (42)

eyeBlinkL, eyeWideL, eyeSquintL, eyeBlinkR, eyeWideR, eyeSquintR, cheekSquintL, cheekSquintR, browDownL, browOuterUpL, browDownR, browOuterUpR, browInnerUp, jawOpen, mouthClose, mouthSmileL, mouthFrownL, mouthPressL, mouthStretchL, mouthUpperUpL, mouthLowerDownL, noseSneerL, cheekPuff, mouthSmileR, mouthFrownR, mouthPressR, mouthStretchR, mouthUpperUpR, mouthLowerDownR, noseSneerR, mouthPucker, mouthFunnel, mouthRollLower, mouthRollUpper, mouthShrugLower, mouthShrugUpper, mouthLeft, mouthRight, jawForward, jawLeft, jawRight, tongueOut

Eye bones EyeBall.L/R sit at the eyeball centres (local +Y forward, as face.js expects). The eyeballs are separate meshes (EyeL/EyeR, MAT_Eye, generated iris texture).

## three-01 dances.glb

three-01 site/dances.glb works as-is: all bone names match and the clips load and play (tested in headless Chrome, 6 clips). Its translation tracks carry character 1's bone offsets, though, so on this body the hip sits about 5 cm higher and the legs and arms stretch slightly (chars-02/shots/test_<n>/compat_samba_orig.jpg). Use the dances.glb shipped here instead. It has the same clips with the rotation tracks unchanged, the constant translation tracks replaced by this rig's rest offsets, and the Hip/IK translation scaled by the hip-height ratio (compat_samba_ours.jpg).

## Face

Rebuilt head: new face patch with eye and mouth edge loops, separate eyeballs (EyeL/EyeR, eye bones EyeBall.L/R), cornea bulge, socket, mouth interior, teeth and tongue, lashes and brows as their own materials, face skin re-baked to match the body.
42 ARKit-style morphs (list above). face.js drives 22 of them and its presets; face_ext.js adds blink / angry / sad presets, makes smile / surprised / angry stronger so they read at game-camera distance, drives all 42, and clamps eye look to up 10 deg, down 12 deg, side 14 deg (face.js allows 28 deg, which rolls the iris under these lids and turns the eyeball into the lid skin) with lid follow (the upper lid tracks the gaze, lidFollow 0.35).
Use: import { extendFace } from './face_ext.js'; face = extendFace(new FaceController(model));

## Model cleanup

- Body mesh: 1 connected piece, no floating fragments; 2 one-edge boundary loops on the arms (degenerate, sub-millimetre, not visible).
- Fingers: already separate in the source; s38 found 5 touching edges between fingers, split and capped them. Curl test before/after: chars-02/shots/qc_a_final_before_hand*.png / qc_a_final_after_hand*.png.
- Shoes: both strappy gold heels match (QC feet shots shots/qc_a_s20_feet_*.png).
- Bangs trimmed into a blunt hem above the brows so the rebuilt eyes and brows are visible (18,264 hair faces removed, capped).
- Weights: 173 skin verts on the hair/skin seam no longer follow the hair spring chains (stops the back skin swinging with the hair).
- Face: chin/jaw band of the face texture smoothed and a short skirt snapped to the body under the chin to hide the patch seam; closed lids are clean skin with a lash line.

## Browser test (headless Chrome, swiftshader, local copy of three-01 site)

- all 6 clips in dances.glb play (hand moves in every clip except the static "original" pose), no NaN in bones or springs
- springs: J_Breast/J_Glute jiggle reach the spring.js swing cap (26 deg), hair chains ~17 deg
- dance crossfade max hand step 0.127 m per 1/30 s
- console: 6 warnings, all THREE.Clock deprecation from three-01 main.js; 0 other errors/warnings
- stills: chars-02/shots/test_a/ and chars-02/shots/final_a/ (expression sheet, face before/after, contact sheet)
