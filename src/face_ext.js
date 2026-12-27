// Game copy of Motion's chars-02 face_ext.js (original untouched in motion-studio). Change: presets are per character, not global.
// face_ext.js — optional add-on for three-01's js/face.js (put it next to face.js).
//   import { extendFace } from './face_ext.js';
//   face = new FaceController(model); extendFace(face);      // right after the FaceController is created
// What it adds (face.js itself stays unchanged):
//  * blink / angry / sad presets, and drives every morph the character ships (42 ARKit-style keys; face.js MORPHS drives 22)
//  * eye look limits that fit these eyelids (face.js allows 28° in any direction, which hides the iris under the upper lid
//    on these narrower openings): up 12°, down 14°, sideways 24° by default
//  * eyelid follow: looking up opens the lids a little (eyeWide), looking down lowers them (eyeBlink)
import * as THREE from 'three';
import { PRESETS, PRESET_LABELS } from './face.js';
const both = (k, v) => ({ [k + 'L']: v, [k + 'R']: v });
const EXT_PRESETS = {
  blink: { ...both('eyeBlink', 1) },
  angry: { ...both('browDown', 1), ...both('eyeSquint', 0.55), ...both('noseSneer', 0.8), ...both('mouthFrown', 0.6), ...both('mouthPress', 0.4), ...both('mouthStretch', 0.2) },
  // stronger smile / surprised so they read at game-camera distance (overrides face.js values at runtime; face.js file unchanged)
  smile: { ...both('mouthSmile', 1), ...both('cheekSquint', 0.6), ...both('browOuterUp', 0.2), ...both('mouthUpperUp', 0.2), jawOpen: 0.07 },
  surprised: { jawOpen: 0.52, ...both('eyeWide', 1.0), browInnerUp: 1.0, ...both('browOuterUp', 1.0), mouthFunnel: 0.3, mouthClose: 0.0 },
  sad: { browInnerUp: 0.9, ...both('browDown', 0.15), ...both('mouthFrown', 0.8), mouthShrugLower: 0.4, ...both('eyeBlink', 0.25) },
};
Object.assign(PRESET_LABELS, { blink: 'Blink', angry: 'Angry', sad: 'Sad' });
const D2R = Math.PI / 180, Y = new THREE.Vector3(0, 1, 0);
export function extendFace(face, opts = {}) {
  const o = { up: 10, down: 12, side: 14, lidFollow: 0.35, ...opts };
  if (!face.meshes.length) return face;
  face.presets = { ...PRESETS, ...EXT_PRESETS };   // game copy: only this character gets the extended presets (Rose keeps face.js values)
  for (const k of Object.keys(face.meshes[0].morphTargetDictionary)) if (!face.available.includes(k)) face.available.push(k);
  const look = face.look.bind(face);
  const qr = new THREE.Quaternion(), q = new THREE.Quaternion(), pq = new THREE.Quaternion(), hq = new THREE.Quaternion();
  const fr = new THREE.Vector3(), f = new THREE.Vector3(), up = new THREE.Vector3(), side = new THREE.Vector3(), dir = new THREE.Vector3();
  face.look = (camPos, t) => {
    look(camPos, t);
    let pitchSum = 0;
    for (const e of face.eyes) {
      const b = e.bone; b.parent.getWorldQuaternion(pq); qr.copy(pq).multiply(e.restQ); q.copy(pq).multiply(b.quaternion);
      fr.copy(Y).applyQuaternion(qr); f.copy(Y).applyQuaternion(q);
      b.parent.getWorldQuaternion(hq); up.copy(Y).applyQuaternion(hq);          // Head bone +Y = up the head
      up.addScaledVector(fr, -up.dot(fr)).normalize(); side.crossVectors(fr, up).normalize();
      let pitch = Math.asin(THREE.MathUtils.clamp(f.dot(up), -1, 1)), yaw = Math.atan2(f.dot(side), f.dot(fr));
      pitch = THREE.MathUtils.clamp(pitch, -o.down * D2R, o.up * D2R); yaw = THREE.MathUtils.clamp(yaw, -o.side * D2R, o.side * D2R);
      dir.copy(fr).multiplyScalar(Math.cos(pitch) * Math.cos(yaw)).addScaledVector(side, Math.cos(pitch) * Math.sin(yaw)).addScaledVector(up, Math.sin(pitch)).normalize();
      const qd = new THREE.Quaternion().setFromUnitVectors(fr, dir).multiply(qr);
      b.quaternion.copy(pq.invert().multiply(qd)); b.updateWorldMatrix(false, false);
      pitchSum += pitch;
    }
    const p = pitchSum / Math.max(1, face.eyes.length);
    if (o.lidFollow) for (const m of face.meshes) {
      const d = m.morphTargetDictionary, inf = m.morphTargetInfluences;
      const wide = p > 0 ? o.lidFollow * p / (o.up * D2R) : 0, shut = p < 0 ? o.lidFollow * -p / (o.down * D2R) : 0;
      for (const s of ['L', 'R']) {
        if (d['eyeWide' + s] !== undefined) inf[d['eyeWide' + s]] = Math.min(1, inf[d['eyeWide' + s]] + wide);
        if (d['eyeBlink' + s] !== undefined) inf[d['eyeBlink' + s]] = Math.min(1, inf[d['eyeBlink' + s]] + shut * (1 - inf[d['eyeBlink' + s]]));
      }
    }
  };
  return face;
}
