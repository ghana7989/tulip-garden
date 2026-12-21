import * as THREE from 'three';
import { SUN_DIR } from '../constants.js';

export function createLights(scene) {
  const hemi = new THREE.HemisphereLight('#dde8ff', '#5d6b34', 1.5);
  const sun = new THREE.DirectionalLight('#ffe0b5', 2.4);
  sun.position.copy(SUN_DIR).multiplyScalar(50);
  scene.add(hemi, sun);
  return { hemi, sun };
}
