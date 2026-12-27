// Ocean: Gerstner waves (vertex), depth-aware colour + see-through sand in the shallows, shoreline/breaker/crest foam,
// two scrolling normal maps, PBR fresnel reflections of the environment and sun glints (MeshStandardMaterial patch).
import * as THREE from 'three';

export function createOcean({ depthTex, ext, sandTex, normalTex, waterY, detail = 2, segs = [160, 120] }) {
  // non-uniform grid: dense near the beach, sparse towards the horizon
  const g = new THREE.PlaneGeometry(1, 1, segs[0], segs[1]); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, v = p.getZ(i) + 0.5;            // u in [-1,1], v in [0,1]
    const a = Math.abs(u), x = Math.sign(u) * (a * 70 + a ** 4 * 1430), z = 18 + v * 95 + v ** 4 * 1400;
    p.setXYZ(i, x, 0, z);
  }
  g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox();
  normalTex.wrapS = normalTex.wrapT = THREE.RepeatWrapping;
  const U = { uTime: { value: 0 }, uDepth: { value: depthTex }, uExt: { value: ext }, uSand: { value: sandTex }, uWN: { value: normalTex }, uDetail: { value: detail }, uAmp: { value: 1.0 } };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0.0, envMapIntensity: 1.0 });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    const common = 'uniform float uTime; uniform sampler2D uDepth; uniform vec4 uExt; uniform float uDetail; uniform float uAmp;\nvarying vec3 vWPos; varying float vDepth; varying float vCrest;\n' +
      'float depthAt(vec2 xz){ vec2 uv = (xz - uExt.xy) / uExt.zw; if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 30.0; float s = texture2D(uDepth, uv).r; return s * s * 30.0; }\n';
    sh.vertexShader = common + `
      vec3 gerstner(vec2 p, vec2 d, float Q, float L, float amp, inout vec3 nrm, inout float crest){
        float k = 6.28318 / L; float c = sqrt(9.8 / k); float f = k * (dot(d, p) - c * uTime); float a = Q / k * amp;
        float cf = cos(f), sf = sin(f); nrm.x -= d.x * k * a * cf; nrm.z -= d.y * k * a * cf; nrm.y -= Q * amp * sf * 0.5; crest += sf * Q;
        return vec3(d.x * a * cf, a * sf, d.y * a * cf);
      }
    ` + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `
        vec3 wp0 = (modelMatrix * vec4(position, 1.0)).xyz;
        float dpt = depthAt(wp0.xz);
        float amp = uAmp * 0.42 * smoothstep(0.0, 1.4, dpt) * (1.0 - smoothstep(180.0, 520.0, length(wp0.xz - cameraPosition.xz)));
        vec3 wn = vec3(0.0, 1.0, 0.0); float crest = 0.0; vec3 disp = vec3(0.0);
        disp += gerstner(wp0.xz, normalize(vec2(-0.12, -1.0)), 0.28, 21.0, amp, wn, crest);
        disp += gerstner(wp0.xz, normalize(vec2(0.35, -1.0)), 0.22, 12.0, amp, wn, crest);
        if (uDetail > 0.5) {
          disp += gerstner(wp0.xz, normalize(vec2(-0.55, -0.8)), 0.16, 7.3, amp, wn, crest);
          disp += gerstner(wp0.xz, normalize(vec2(0.8, -0.55)), 0.10, 4.1, amp, wn, crest);
        }
        vec3 objectNormal = normalize(wn);
        vWPos = wp0 + disp; vDepth = dpt; vCrest = crest * smoothstep(0.0, 1.4, dpt);
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3( tangent.xyz );
        #endif`)
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position) + disp;');
    sh.fragmentShader = common + 'uniform sampler2D uSand; uniform sampler2D uWN;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `
        float dp = vDepth;
        vec3 sandC = texture2D(uSand, vWPos.xz * 0.25).rgb * vec3(1.05, 0.98, 0.86);
        vec3 shallow = mix(sandC * vec3(0.72, 0.9, 0.88), vec3(0.06, 0.48, 0.5), smoothstep(0.0, 0.9, dp));
        vec3 col = mix(shallow, vec3(0.012, 0.16, 0.22), smoothstep(0.7, 7.0, dp));
        col = mix(col, vec3(0.008, 0.07, 0.11), smoothstep(7.0, 25.0, dp));
        col += vec3(0.02, 0.12, 0.1) * clamp(vCrest, 0.0, 1.0) * smoothstep(0.5, 3.0, dp);
        float n1 = texture2D(uWN, vWPos.xz * 0.11 + vec2(0.01, 0.03) * uTime).r;
        float n2 = texture2D(uWN, vWPos.xz * 0.037 - vec2(0.02, 0.0) * uTime).g;
        float noise = n1 * 0.6 + n2 * 0.4;
        float swash = 0.05 + 0.035 * sin(uTime * 0.9 + vWPos.x * 0.07);
        float shoreFoam = 1.0 - smoothstep(0.0, swash, dp);
        float band = smoothstep(0.9, 0.99, sin(vWPos.z * 0.45 + uTime * 1.25 + sin(vWPos.x * 0.05) * 1.5)) * (1.0 - smoothstep(0.15, 0.9, dp)) * smoothstep(0.04, 0.12, dp);
        float crestF = uDetail > 0.5 ? smoothstep(0.55, 0.85, vCrest) * 0.6 : 0.0;
        float foam = clamp((shoreFoam * 1.1 + band * 0.55 + crestF) * smoothstep(0.32, 0.62, noise + shoreFoam * 0.25), 0.0, 1.0);
        diffuseColor.rgb = mix(col, vec3(0.92, 0.95, 0.95), foam);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.75, foam);')
      .replace('#include <normal_fragment_maps>', `
        {
          vec2 uvA = vWPos.xz * 0.06 + vec2(0.0, -0.035) * uTime; vec2 uvB = vWPos.xz * 0.023 + vec2(0.018, -0.012) * uTime;
          vec3 tA = texture2D(uWN, uvA).rgb * 2.0 - 1.0; vec3 tB = texture2D(uWN, uvB).rgb * 2.0 - 1.0;
          vec3 tn = uDetail > 0.5 ? normalize(vec3(tA.xy + tB.xy, tA.z * tB.z)) : tA;
          float s = mix(0.55, 0.12, foam) * mix(1.0, 0.35, smoothstep(60.0, 300.0, length(vWPos - cameraPosition)));
          vec3 T = normalize((viewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz); T = normalize(T - normal * dot(normal, T)); vec3 B = cross(T, normal);
          normal = normalize(T * tn.x * s + B * tn.y * s + normal * tn.z);
        }`);
  };
  const mesh = new THREE.Mesh(g, mat); mesh.position.y = waterY; mesh.receiveShadow = true; mesh.frustumCulled = false;
  return { mesh, U, update: t => { U.uTime.value = t; }, setDetail: d => { U.uDetail.value = d; } };
}
