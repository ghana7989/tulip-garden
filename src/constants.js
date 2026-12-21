import * as THREE from 'three';

export const CHUNK_SIZE = 10;        // metres per garden tile
export const VIEW_DISTANCE = 48;     // how far the garden extends around you
export const EYE_HEIGHT = 1.15;
export const FOG_COLOR = '#f4dcc4';
export const SUN_DIR = new THREE.Vector3(0.45, 0.22, -0.86).normalize();
export const MOON_DIR = new THREE.Vector3(-0.38, 0.33, -0.86).normalize();
