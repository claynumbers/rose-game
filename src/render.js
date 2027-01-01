// Post-processing pipeline (pmndrs postprocessing + N8AO). Low tier renders straight to screen (no composer).
import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, SMAAEffect, SMAAPreset, ToneMappingEffect, ToneMappingMode, VignetteEffect,
  HueSaturationEffect, BrightnessContrastEffect, DepthOfFieldEffect, NormalPass, SSAOEffect, BlendFunction } from 'postprocessing';

export function createPipeline(renderer, scene, camera) {
  const P = { preset: null, res: 1, dofOn: false, dofTarget: new THREE.Vector3(), composer: null };
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; renderer.outputColorSpace = THREE.SRGBColorSpace;
  const build = () => {
    if (P.composer) { P.composer.dispose(); P.composer = null; }
    const pr = P.preset; if (!pr.post) { resize(); return; }
    const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 0 });
    composer.addPass(new RenderPass(scene, camera));
    let ssao = null;
    if (pr.ao) {   // SSAO (pmndrs) from a normal pre-pass; half-res on High, full-res on Ultra
      const np = new NormalPass(scene, camera); composer.addPass(np);
      ssao = new SSAOEffect(camera, np.texture, { blendFunction: BlendFunction.MULTIPLY, samples: pr.ao >= 2 ? 21 : 13, rings: 4, worldDistanceThreshold: 30, worldDistanceFalloff: 8,
        worldProximityThreshold: 0.6, worldProximityFalloff: 0.3, luminanceInfluence: 0.55, radius: 0.06, intensity: 2.2, bias: 0.03, fade: 0.02, resolutionScale: pr.ao >= 2 ? 1 : 0.5, color: new THREE.Color(0x0a0d14) });
    }
    if (pr.dof) {
      const dof = new DepthOfFieldEffect(camera, { focusDistance: 3, focusRange: 2.5, bokehScale: 2.5, resolutionScale: 0.5 });
      P.dof = dof; P.dofPass = new EffectPass(camera, dof); P.dofPass.enabled = P.dofOn; composer.addPass(P.dofPass);
    } else { P.dof = null; P.dofPass = null; }
    const fx = []; if (ssao) fx.push(ssao);
    if (pr.bloom) fx.push(new BloomEffect({ intensity: 0.35, luminanceThreshold: 1.25, luminanceSmoothing: 0.35, mipmapBlur: true, radius: 0.6 }));
    fx.push(new HueSaturationEffect({ saturation: 0.08 }), new BrightnessContrastEffect({ contrast: 0.06 }));
    fx.push(new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }));
    fx.push(new VignetteEffect({ offset: 0.32, darkness: 0.42 }));
    composer.addPass(new EffectPass(camera, ...fx));
    if (pr.smaa) composer.addPass(new EffectPass(camera, new SMAAEffect({ preset: pr.ao >= 2 ? SMAAPreset.HIGH : SMAAPreset.MEDIUM })));
    P.composer = composer; resize();
  };
  const resize = () => {
    const pr = P.preset; const ratio = Math.min(devicePixelRatio || 1, pr.pr) * P.res;
    const {clientWidth:w,clientHeight:h} = renderer.domElement.parentElement;
    if (!w || !h) return;
    camera.aspect = w/h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(ratio); renderer.setSize(w,h,false);
    if (P.composer) P.composer.setSize(w,h,false);
  };
  let pending = 0;
  function schedule() {
    if (!pending) pending = requestAnimationFrame(() => { pending = 0; if (P.preset) resize(); });
  }
  addEventListener('resize', schedule);
  window.visualViewport?.addEventListener('resize', schedule);
  new ResizeObserver(schedule).observe(renderer.domElement.parentElement);
  P.setPreset = (pr, res) => {
    const rebuild = !P.preset || ['post', 'ao', 'bloom', 'smaa', 'dof'].some(k => P.preset[k] !== pr[k]);
    P.preset = pr; P.res = res;
    if (rebuild) build(); else resize();
  };
  P.setDof = (on, target) => { P.dofOn = on; if (target) P.dofTarget.copy(target); if (P.dofPass) P.dofPass.enabled = on; };
  P.render = (dt) => {
    if (P.composer) {
      if (P.dof && P.dofOn) { P.dof.target = P.dofTarget; P.dof.cocMaterial.focusRange = Math.max(1.5, camera.position.distanceTo(P.dofTarget) * 0.55); }
      P.composer.render(dt);
    } else renderer.render(scene, camera);
  };
  return P;
}
