// PBR upgrades for the Tripo atlas model. All materials share the one 4K ETC1S colour atlas.
import * as THREE from 'three';
const Q = new URLSearchParams(location.search);
const SSS_UNI = 'uniform float uSssWrap; uniform vec3 uSssColor; uniform float uSssBack;\n';
function sssPatch(shader, mat, { wrap = 0.35, color = [0.7, 0.3, 0.2], back = 0.2 } = {}) {
  shader.uniforms.uSssWrap = { value: wrap }; shader.uniforms.uSssColor = { value: new THREE.Color(...color) }; shader.uniforms.uSssBack = { value: back };
  const chunk = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
    'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );',
    `float nlRaw = dot( geometryNormal, directLight.direction );
     float wrapNL = saturate( ( nlRaw + uSssWrap ) / ( 1.0 + uSssWrap ) );
     vec3 sss = max( wrapNL - saturate( nlRaw ), 0.0 ) * directLight.color * uSssColor;
     float bt = pow( saturate( dot( geometryViewDir, -directLight.direction ) ), 6.0 ) * uSssBack;
     reflectedLight.directDiffuse += ( irradiance + sss + bt * directLight.color * uSssColor ) * diffuseBRDF * ( 1.0 - F );`);
  shader.fragmentShader = SSS_UNI + shader.fragmentShader.replace('#include <lights_physical_pars_fragment>', chunk);
}
const SSS_TRUE = { wrap: 0.3, color: [0.42, 0.3, 0.26], back: 0.1 };   // trueColor skins: faint, near-neutral sub-surface (it multiplies the texture, so it can't shift the hue much)
// pull desaturated, very bright texels (highlights painted into the albedo) back toward the material tint
const DELIGHT = (tint, amt) => `
  { vec3 c = diffuseColor.rgb; float mx = max(c.r, max(c.g, c.b)); float mn = min(c.r, min(c.g, c.b));
    float sat = (mx - mn) / max(mx, 1e-3); float hl = smoothstep(0.6, 0.2, sat) * smoothstep(0.25, 0.75, mx);
    diffuseColor.rgb = mix(c, vec3(${tint.map(v => v.toFixed(4)).join(',')}) * (0.75 + 0.35 * mx), hl * ${amt.toFixed(2)}); }`;


// Kajiya-Kay two-lobe anisotropic hair highlight. The strand direction is the world "down" projected onto the
// surface (hair hangs down), with thin strand noise across its width and slightly shifted primary/secondary lobes.
// All vectors are in view space (three.js lights are view space).
const HAIR_DECL = `varying vec3 vHairW; varying vec3 vHairDownV; varying vec3 vHairBV;\n`;
const HAIR_FUNCS = `
  uniform float uHairPrimary; uniform float uHairSecondary; uniform float uHairStrand;
  uniform vec3 uHairPrimaryColor; uniform vec3 uHairSecondaryColor;
  float kkSin(vec3 t, vec3 v){ float d = dot(t, v); return sqrt(max(1.0 - d*d, 0.0)); }
  float kkHash(float n){ return fract(sin(n*127.1)*43758.5453); }
  float kkNoise1(float x){ float i = floor(x); float f = fract(x); f = f*f*(3.0-2.0*f); return mix(kkHash(i), kkHash(i+1.0), f); }
  vec3 hairSpecular(vec3 T, vec3 N, vec3 V, vec3 L, vec3 lightColor, float shift, float strand){
    vec3 H = normalize(L + V);
    vec3 T1 = normalize(T + N * (-0.07 + shift));
    vec3 T2 = normalize(T + N * ( 0.06 + shift));
    float lobe1 = pow(kkSin(T1, H), 110.0) * strand;
    float lobe2 = pow(kkSin(T2, H), 16.0) * (0.5 + 0.5 * strand);
    float att = smoothstep(-0.25, 0.45, dot(N, L));
    return lightColor * att * (uHairPrimary * lobe1 * uHairPrimaryColor + uHairSecondary * lobe2 * uHairSecondaryColor);
  }
`;
function hairPatch(shader, TC) {
  shader.uniforms.uHairPrimary = { value: +(Q.get('hp') ?? (TC ? 0.4 : 1.0)) }; shader.uniforms.uHairSecondary = { value: +(Q.get('hs') ?? (TC ? 0.15 : 0.4)) };
  shader.uniforms.uHairStrand = { value: 0.6 };
  shader.uniforms.uHairPrimaryColor = { value: new THREE.Color(1.0, 0.97, 0.9) };
  shader.uniforms.uHairSecondaryColor = { value: TC ? new THREE.Color(0.95, 0.9, 0.85) : new THREE.Color(1.0, 0.84, 0.58) };
  let vs = shader.vertexShader;
  vs = HAIR_DECL + vs;
  vs = vs.replace('#include <begin_vertex>', '#include <begin_vertex>\n vHairW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
  vs = vs.replace('#include <project_vertex>', `#include <project_vertex>
    vHairDownV = normalize( mat3( viewMatrix ) * vec3( 0.0, -1.0, 0.0 ) );
    vec3 radial = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; radial.y = 0.0;
    vHairBV = normalize( mat3( viewMatrix ) * radial );`);
  shader.vertexShader = vs;
  let fs = HAIR_DECL + HAIR_FUNCS + shader.fragmentShader;
  const add = `
  {
    vec3 N = normalize( normal );
    vec3 V = normalize( vViewPosition );
    vec3 down = normalize( vHairDownV );
    vec3 T = down - N * dot( N, down );
    if ( length( T ) < 0.08 ) T = normalize( vHairBV ) - N * dot( N, normalize( vHairBV ) );
    T = normalize( T );
    vec3 B = normalize( cross( N, T ) );
    float across = dot( vHairW, B ) * 850.0;
    float along = dot( vHairW, T ) * 5.0;
    float n1 = kkNoise1( across + 2.5 * kkNoise1( along ) );
    float n2 = kkNoise1( across * 0.41 + 11.0 );
    float strand = mix( 0.3, 1.0, smoothstep( 0.2, 0.8, 0.6 * n1 + 0.4 * n2 ) );
    strand = mix( 1.0, strand, uHairStrand );
    float shift = ( kkNoise1( across * 0.09 + 5.0 ) - 0.5 ) * 0.14;
    vec3 spec = vec3( 0.0 );
    #if NUM_DIR_LIGHTS > 0
      for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) spec += hairSpecular( T, N, V, directionalLights[ i ].direction, directionalLights[ i ].color, shift, strand );
    #endif
    #if NUM_SPOT_LIGHTS > 0
      for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) { vec3 lv = spotLights[ i ].position + vViewPosition; float dist = length( lv );
        float att = getDistanceAttenuation( dist, spotLights[ i ].distance, spotLights[ i ].decay );
        float cone = getSpotAttenuation( spotLights[ i ].coneCos, spotLights[ i ].penumbraCos, dot( lv / dist, spotLights[ i ].direction ) );
        spec += hairSpecular( T, N, V, lv / dist, spotLights[ i ].color * att * cone, shift, strand ); }
    #endif
    #if NUM_POINT_LIGHTS > 0
      for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) { vec3 lv = pointLights[ i ].position + vViewPosition; float dist = length( lv );
        float att = getDistanceAttenuation( dist, pointLights[ i ].distance, pointLights[ i ].decay );
        spec += hairSpecular( T, N, V, lv / dist, pointLights[ i ].color * att, shift, strand ); }
    #endif
    // compress extreme values so the highlight band stays a soft sheen, never a blown-out patch
    spec *= 0.008;
    spec = spec / ( 1.0 + 2.0 * max( max( spec.r, spec.g ), spec.b ) );
    outgoingLight += spec;
  }`;
  fs = fs.replace('#include <opaque_fragment>', add + '\n#include <opaque_fragment>');
  shader.fragmentShader = fs;
}

export function buildMaterials(atlas, extras, pores, opts = {}) {
  // opts.trueColor: the character's own skin/hair texture shows true to colour: no orange sheen, no warm sub-surface tint, no highlight-pull toward Rose's skin tone
  const TC = !!opts.trueColor;
  const M = {};
  pores.wrapS = pores.wrapT = THREE.RepeatWrapping; pores.repeat.set(90, 90);
  const skinBase = { map: atlas, roughness: 0.5, metalness: 0, sheen: TC ? 0.12 : 0.35, sheenRoughness: 0.6, sheenColor: TC ? new THREE.Color(0.8, 0.76, 0.72) : new THREE.Color(1.0, 0.72, 0.55),
    specularIntensity: 0.55, normalMap: pores, normalScale: new THREE.Vector2(0.12, 0.12), envMapIntensity: 0.7 };
  M.MAT_Skin = new THREE.MeshPhysicalMaterial({ ...skinBase, name: 'Skin' });
  M.MAT_Skin.onBeforeCompile = sh => { sssPatch(sh, M.MAT_Skin, TC ? SSS_TRUE : {});
    if (!TC) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>' + DELIGHT([0.22, 0.075, 0.025], 0.55)); };
  // face: same skin + vertex mask (R redness, G T-zone gloss, B lip gloss, A socket)
  M.MAT_Face = new THREE.MeshPhysicalMaterial({ ...skinBase, name: 'Face', clearcoat: 1.0, clearcoatRoughness: 0.08, normalScale: new THREE.Vector2(0.18, 0.18) });
  M.MAT_Face.onBeforeCompile = sh => { sssPatch(sh, M.MAT_Face, TC ? SSS_TRUE : {});
    sh.vertexShader = 'attribute vec4 color;\nvarying vec4 vFaceMask;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFaceMask = color;');
    sh.fragmentShader = 'varying vec4 vFaceMask;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>' + (TC ? '' : DELIGHT([0.22, 0.075, 0.025], 0.55)) +
        '\n diffuseColor.rgb *= mix(vec3(1.0), vec3(1.16, 0.86, 0.82), vFaceMask.r * ' + (TC ? '0.12' : '0.35') + ');\n diffuseColor.rgb *= mix(0.3, 1.0, vFaceMask.a);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor *= mix(1.0, 0.62, vFaceMask.g);\n roughnessFactor = mix(roughnessFactor, 0.22, vFaceMask.b);')
      .replace('#include <lights_physical_fragment>', THREE.ShaderChunk.lights_physical_fragment.replace('material.clearcoat = clearcoat;', 'material.clearcoat = clearcoat * smoothstep(0.15, 0.6, vFaceMask.b);'));
  };
  M.MAT_Suit = new THREE.MeshPhysicalMaterial({ name: 'Latex', map: atlas, roughness: 0.14, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, specularIntensity: 1, ior: 1.5, envMapIntensity: 1.35 });
  M.MAT_Suit.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>' + DELIGHT([0.58, 0.24, 0.018], 0.85)); };
  M.MAT_Strap = new THREE.MeshPhysicalMaterial({ name: 'Patent', map: atlas, color: 0x9a9a9a, roughness: 0.22, clearcoat: 0.9, clearcoatRoughness: 0.05, envMapIntensity: 1.2 });
  M.MAT_Hair = new THREE.MeshPhysicalMaterial({ name: 'Hair', map: atlas, roughness: TC ? 0.8 : 0.42, metalness: 0, sheen: TC ? 0.25 : 0.7, sheenRoughness: 0.32, sheenColor: TC ? new THREE.Color(0.85, 0.85, 0.85) : new THREE.Color(1.0, 0.92, 0.78),
    specularIntensity: TC ? 0.3 : 0.7, side: THREE.DoubleSide, envMapIntensity: TC ? 0.4 : 0.8 });
  M.MAT_Hair.onBeforeCompile = sh => hairPatch(sh, TC);
  M.MAT_Metal = new THREE.MeshPhysicalMaterial({ name: 'Gold', color: 0xffd08a, metalness: 1, roughness: 0.2, envMapIntensity: 1.6 });
  M.MAT_Eye = new THREE.MeshPhysicalMaterial({ name: 'Eye', map: extras.eye, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.0, ior: 1.376, specularIntensity: 0.8, envMapIntensity: 1.2 });
  M.MAT_Tear = new THREE.MeshPhysicalMaterial({ name: 'Tearline', color: 0xffffff, roughness: 0.0, transparent: true, opacity: 0.28, depthWrite: false, specularIntensity: 1, envMapIntensity: 2, side: THREE.DoubleSide });
  if (extras.lash) M.MAT_Lash = new THREE.MeshStandardMaterial({ name: 'Lashes', map: extras.lash, color: 0xffffff, roughness: 0.45, alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide, transparent: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  M.MAT_Brow = new THREE.MeshStandardMaterial({ name: 'Brows', map: extras.brow, color: 0xffffff, roughness: 0.6, transparent: true, depthWrite: false, alphaTest: 0.02, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  M.MAT_Teeth = new THREE.MeshPhysicalMaterial({ name: 'Teeth', color: 0xbfb4a2, roughness: 0.45, envMapIntensity: 0.3, side: THREE.DoubleSide });
  M.MAT_Mouth = new THREE.MeshStandardMaterial({ name: 'MouthInterior', color: 0x2a0808, roughness: 0.7, side: THREE.DoubleSide });
  M.MAT_Socket = new THREE.MeshStandardMaterial({ name: 'Socket', color: 0x1a0a06, roughness: 0.8, side: THREE.DoubleSide });
  return M;
}
