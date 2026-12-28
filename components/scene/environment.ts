import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/**
 * Soft studio reflections for the paint and the metal.
 *
 * Waiting for shaders to link is what blocks a page when a 3D scene starts.
 * `compileAsync` leaves that to the driver, so the page stays responsive. The
 * generator draws the room without tone mapping into a linear target, and three
 * only finds the prepared shaders again if they were prepared the same way.
 */
export async function studioLight(gl: THREE.WebGLRenderer) {
  const room = new RoomEnvironment();
  const like = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace });
  const { toneMapping } = gl;
  gl.toneMapping = THREE.NoToneMapping;
  gl.setRenderTarget(like);
  const compiled = gl.compileAsync(room, new THREE.PerspectiveCamera(90, 1, 0.1, 100));
  gl.setRenderTarget(null);
  gl.toneMapping = toneMapping;
  await compiled;

  const generator = new THREE.PMREMGenerator(gl);
  const light = generator.fromScene(room, 0.03);
  like.dispose();
  room.dispose();
  generator.dispose();
  return light;
}
