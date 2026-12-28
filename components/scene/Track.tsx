'use client';

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

/**
 * The home straight of a velodrome. `s` is the distance up the track from the
 * wheels, `x` runs along it. Boards and lines are drawn in the shader, so they
 * stay sharp at any distance.
 */
function surface() {
  const profile: [number, number, number][] = []; // z, y, s
  const flat = 0.35;
  const angle = THREE.MathUtils.degToRad(30);
  const radius = 3.2;
  // Long enough that its ends are lost in the haze from every angle.
  for (let s = -50; s <= 14; s += s < -1 ? 1 : 0.1) {
    let z: number;
    let y: number;
    const arc = radius * angle;
    if (s <= flat) {
      z = -s;
      y = 0;
    } else if (s <= flat + arc) {
      const a = (s - flat) / radius;
      z = -(flat + radius * Math.sin(a));
      y = radius * (1 - Math.cos(a));
    } else {
      const rest = s - flat - arc;
      z = -(flat + radius * Math.sin(angle) + rest * Math.cos(angle));
      y = radius * (1 - Math.cos(angle)) + rest * Math.sin(angle);
    }
    profile.push([z, y, s]);
  }
  const half = 60;
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  profile.forEach(([z, y, s], i) => {
    positions.push(-half, y, z, half, y, z);
    uvs.push(-half, s, half, s);
    if (i > 0) {
      const a = (i - 1) * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const BOARDS = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.31, 289.17))) * 43758.5453); }
float band(float s, float from, float to) {
  float e = fwidth(s) * 0.75;
  return smoothstep(from - e, from + e, s) * (1.0 - smoothstep(to - e, to + e, s));
}
vec3 track(vec2 p) {
  float width = 0.043;
  float row = floor(p.y / width);
  float shift = hash(vec2(row, 1.0)) * 4.0;
  float board = floor((p.x + shift) / 4.0);
  float tone = hash(vec2(row, board));
  float grain = hash(vec2(floor(p.x * 9.0 + tone * 50.0), floor(p.y * 900.0)));
  vec3 wood = mix(vec3(0.60, 0.345, 0.135), vec3(0.80, 0.52, 0.245), tone);
  float near = 1.0 - smoothstep(0.0006, 0.004, fwidth(p.y));
  wood *= 1.0 - 0.13 * grain * near;
  float across = abs(fract(p.y / width) - 0.5) * width;
  float seam = smoothstep(width * 0.5 - 0.0016 - fwidth(p.y), width * 0.5 - 0.0004, across);
  float butt = 1.0 - smoothstep(0.0, 0.002 + fwidth(p.x), abs(fract((p.x + shift) / 4.0) * 4.0));
  float seamFade = 1.0 - smoothstep(0.006, 0.03, fwidth(p.y));
  wood *= 1.0 - (0.5 * seam + 0.4 * butt) * seamFade;
  vec3 color = wood;
  color = mix(color, vec3(0.018, 0.235, 0.56), band(p.y, -0.95, -0.16));
  color = mix(color, vec3(0.012, 0.016, 0.024), band(p.y, 0.16, 0.21));
  color = mix(color, vec3(0.62, 0.012, 0.022), band(p.y, 0.86, 0.91));
  color = mix(color, vec3(0.018, 0.17, 0.52), band(p.y, 2.45, 2.5));
  return color;
}
`;

export function Track() {
  const geometry = useMemo(surface, []);
  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.46, metalness: 0, envMapIntensity: 0.55 });
    m.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vTrack;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTrack = uv;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec2 vTrack;\n${BOARDS}`)
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = track(vTrack);');
    };
    return m;
  }, []);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  return <mesh geometry={geometry} material={material} receiveShadow />;
}
