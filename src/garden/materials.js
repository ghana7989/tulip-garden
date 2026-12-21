import * as THREE from 'three';

export const windUniforms = { uTime: { value: 0 }, uWind: { value: 1 } };
export const nightUniform = { value: 0 };
// direction *towards* the key light in view space (updated every frame) + how strong the sun is
export const lightUniforms = { uLightView: { value: new THREE.Vector3(0, 1, 0) }, uSunAmount: { value: 1 } };

// Bends the plant in world space so the whole field sways in the same breeze.
const windProject = (amount) => /* glsl */ `
  vec4 mvPosition = vec4( transformed, 1.0 );
  vec3 iOrigin = vec3(0.0);
  #ifdef USE_INSTANCING
    mvPosition = instanceMatrix * mvPosition;
    iOrigin = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  #endif
  vec3 wOrigin = (modelMatrix * vec4(iOrigin, 1.0)).xyz;
  float hgt = max(transformed.y, 0.0);
  float bendW = hgt * hgt;
  float gust = sin(wOrigin.x * 0.07 + uTime * 0.55) * 0.5 + sin(wOrigin.z * 0.09 - uTime * 0.38 + wOrigin.x * 0.04) * 0.5;
  gust = gust * 0.5 + 0.5;
  float flutter = sin(uTime * 2.1 + wOrigin.x * 1.7 + wOrigin.z * 1.3) * 0.22;
  float sway = (0.3 + gust * gust * 1.1 + flutter) * uWind * ${amount.toFixed(4)};
  vec2 windDir = normalize(vec2(1.0, 0.35));
  mvPosition.xz += windDir * sway * bendW;
  mvPosition.y -= sway * sway * bendW * 0.3;
  mvPosition = modelViewMatrix * mvPosition;
  gl_Position = projectionMatrix * mvPosition;
`;

function injectWind(shader, amount) {
  shader.uniforms.uTime = windUniforms.uTime;
  shader.uniforms.uWind = windUniforms.uWind;
  shader.vertexShader =
    'uniform float uTime;\nuniform float uWind;\nvarying float vLocalY;\n' +
    shader.vertexShader
      .replace('#include <project_vertex>', windProject(amount))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocalY = position.y;');
}

/** Shared lighting tweaks: translucency when backlit by the sun (thin petals/leaves glow). */
function injectLighting(shader, translucency, extraEmissive = '') {
  shader.uniforms.uNight = nightUniform;
  shader.uniforms.uLightView = lightUniforms.uLightView;
  shader.uniforms.uSunAmount = lightUniforms.uSunAmount;
  shader.fragmentShader =
    'uniform float uNight;\nuniform vec3 uLightView;\nuniform float uSunAmount;\nvarying float vLocalY;\n' +
    shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      float backlit = pow(max(dot(normalize(-vViewPosition), -uLightView), 0.0), 3.0);
      totalEmissiveRadiance += diffuseColor.rgb * backlit * ${translucency.toFixed(3)} * uSunAmount;
      ${extraEmissive}`
    );
}

const HEAD_OPEN = 'transformed.xz *= 1.0 + aOpen * aT * aT * 0.9;';

export function createHeadMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    injectWind(shader, 0.075);
    injectLighting(shader, 0.75, 'totalEmissiveRadiance += diffuseColor.rgb * (0.04 + uNight * 0.07 + vGlow * (0.7 + uNight * 0.8));');
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aT; attribute float aU; attribute vec3 aTip; attribute float aGlow; attribute float aOpen;
        varying float vT; varying float vU; varying vec3 vTip; varying float vGlow;`
      )
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${HEAD_OPEN}\nvT = aT; vU = aU; vTip = aTip; vGlow = aGlow;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vT; varying float vU; varying vec3 vTip; varying float vGlow;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float au = abs(vU);
        diffuseColor.rgb = mix(diffuseColor.rgb, vTip, smoothstep(0.35, 1.0, vT));
        diffuseColor.rgb = mix(diffuseColor.rgb, vTip, smoothstep(0.3, 0.5, au) * 0.35 * vT);   // paler margins
        float flame = (1.0 - smoothstep(0.0, 0.26, au)) * smoothstep(0.1, 0.6, vT);
        diffuseColor.rgb *= 1.0 - flame * 0.08;                                                  // deeper midline
        float veins = pow(0.5 + 0.5 * sin(vU * 74.0 + sin(vT * 5.0) * 0.9), 5.0);
        diffuseColor.rgb *= 1.0 - veins * 0.08 * smoothstep(0.05, 0.85, vT);                     // fine veins
        diffuseColor.rgb *= mix(vec3(0.5, 0.66, 0.3), vec3(1.0), smoothstep(0.0, 0.28, vT));     // green base`
      );
  };
  m.customProgramCacheKey = () => 'tulip-head-v2';
  return m;
}

export function createGreenMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.48, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    injectWind(shader, 0.075);
    injectLighting(shader, 0.45);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aLeaf; attribute float aU;\nvarying float vLeaf; varying float vU;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeaf = aLeaf; vU = aU;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLeaf; varying float vU;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
        vec3 glaucous = mix(vec3(lum), diffuseColor.rgb, 0.5) * vec3(0.9, 1.04, 1.06) * 1.25;   // blue-grey waxy leaves
        diffuseColor.rgb = mix(diffuseColor.rgb, glaucous, vLeaf);
        float rib = 1.0 - smoothstep(0.0, 0.05, abs(vU));
        diffuseColor.rgb *= 1.0 + rib * 0.2 * vLeaf;
        diffuseColor.rgb *= 1.0 - pow(0.5 + 0.5 * sin(vU * 110.0), 4.0) * 0.06 * vLeaf;        // parallel veins
        diffuseColor.rgb *= mix(0.4, 1.0, smoothstep(0.0, 0.42, vLocalY));                      // ambient occlusion near soil`
      );
  };
  m.customProgramCacheKey = () => 'tulip-green-v2';
  return m;
}

export function createGrassMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    injectWind(shader, 1.1);
    injectLighting(shader, 0.5);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      float gy = smoothstep(0.0, 0.32, vLocalY);
      diffuseColor.rgb *= mix(0.3, 1.15, gy);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.25, 1.15, 0.7), gy * gy * 0.4);`
    );
  };
  m.customProgramCacheKey = () => 'grass-v2';
  return m;
}

/** Depth material for shadows that sways with the same wind. */
export function createDepthMaterial(amount, head = false) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    injectWind(shader, amount);
    if (head) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aT; attribute float aOpen;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${HEAD_OPEN}`);
    }
  };
  m.customProgramCacheKey = () => `depth-${amount}-${head}`;
  return m;
}
