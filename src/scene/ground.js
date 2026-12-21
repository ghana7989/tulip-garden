import * as THREE from 'three';
import { VIEW_DISTANCE } from '../constants.js';

/** Procedural earth: mossy grass, bare soil patches and clods, with bump-mapped lighting. */
export function createGround() {
  const geo = new THREE.PlaneGeometry(VIEW_DISTANCE * 2.6, VIEW_DISTANCE * 2.6, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec3 vWPos;
        float gh(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
        float gn(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(gh(i), gh(i + vec2(1, 0)), u.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), u.x), u.y); }
        float gf(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += gn(p) * a; p = p * 2.03 + 11.7; a *= 0.5; } return s; }
        // surface height used for bump lighting: clods + fine grit
        float hgt(vec2 p, float detail) { return gf(p * 1.4) * 0.6 + gn(p * 9.0) * 0.3 * detail + gn(p * 31.0) * 0.12 * detail; }
        float gDist;`
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        vec2 gp = vWPos.xz;
        gDist = length(vWPos - cameraPosition);
        float detail = 1.0 - smoothstep(6.0, 22.0, gDist);
        float n1 = gf(gp * 0.09);
        float soilMask = smoothstep(0.42, 0.62, gf(gp * 0.33 + 17.0));
        float grit = gn(gp * 31.0);
        float clump = gf(gp * 2.2 + 5.0);

        vec3 moss  = mix(vec3(0.045, 0.085, 0.018), vec3(0.11, 0.17, 0.035), n1);
        moss *= 0.75 + 0.5 * clump;
        vec3 soil  = mix(vec3(0.075, 0.048, 0.028), vec3(0.15, 0.1, 0.06), gf(gp * 1.7 + 3.0));
        soil *= 0.85 + 0.3 * mix(0.5, grit, detail);
        vec3 col = mix(moss, soil, soilMask * 0.85);
        // scattered dry straw / dead leaves
        float straw = smoothstep(0.9, 0.96, gn(vec2(gp.x * 40.0, gp.y * 6.0) + 7.0)) * detail;
        col = mix(col, vec3(0.26, 0.2, 0.1), straw * 0.35);
        // pebbles
        float peb = smoothstep(0.9, 0.93, gn(gp * 40.0 + 51.0)) * soilMask * detail;
        col = mix(col, vec3(0.2, 0.18, 0.16), peb * 0.7);
        diffuseColor.rgb = col;`
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
        {
          float e = 0.015;
          float d = 1.0 - smoothstep(6.0, 22.0, gDist);
          float h0 = hgt(vWPos.xz, d);
          float hx = hgt(vWPos.xz + vec2(e, 0.0), d);
          float hz = hgt(vWPos.xz + vec2(0.0, e), d);
          float strength = 0.08 * (0.35 + 0.65 * d);
          vec3 nW = normalize(vec3(-(hx - h0) / e * strength, 1.0, -(hz - h0) / e * strength));
          normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
        }`
      );
  };
  mat.customProgramCacheKey = () => 'ground-v2';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}
