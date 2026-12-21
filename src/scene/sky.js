import * as THREE from 'three';
import { SUN_DIR, MOON_DIR } from '../constants.js';
import { windUniforms } from '../garden/materials.js';

/** Sky dome with a sun by day and a moon + twinkling stars by night (linear colours). */
export function createSky() {
  const v = () => new THREE.Vector3();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    uniforms: {
      uTop: { value: v() },
      uMid: { value: v() },
      uHorizon: { value: v() },
      uNight: { value: 0 },
      uSunDir: { value: SUN_DIR },
      uMoonDir: { value: MOON_DIR },
      uTime: windUniforms.uTime,
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uMid, uHorizon, uSunDir, uMoonDir;
      uniform float uNight, uTime;
      varying vec3 vDir;
      float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.18, h));
        col = mix(col, uTop, smoothstep(0.15, 0.7, h));

        // sun (day)
        float sun = max(dot(d, normalize(uSunDir)), 0.0);
        col += vec3(1.0, 0.9, 0.7) * (pow(sun, 1500.0) * 3.0 + pow(sun, 64.0) * 0.25 + pow(sun, 8.0) * 0.06) * (1.0 - uNight);

        // moon + stars (night)
        float md = dot(d, normalize(uMoonDir));
        float disc = smoothstep(0.99935, 0.99965, md);
        col = mix(col, vec3(1.05, 1.02, 0.94), disc * uNight);
        col += vec3(0.6, 0.7, 1.0) * (pow(max(md, 0.0), 400.0) * 0.18 + pow(max(md, 0.0), 16.0) * 0.05) * uNight;

        vec3 sp = d * 260.0;
        vec3 cell = floor(sp);
        float rnd = hash3(cell);
        float star = step(0.996, rnd) * smoothstep(0.45, 0.0, length(fract(sp) - 0.5));
        star *= 0.55 + 0.45 * sin(uTime * (1.0 + rnd * 3.0) + rnd * 80.0);
        col += vec3(0.95, 0.95, 1.0) * star * smoothstep(0.03, 0.3, h) * uNight * (1.0 - disc);

        col = mix(col, uHorizon, smoothstep(0.02, -0.05, h));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 24), mat);
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  return sky;
}
