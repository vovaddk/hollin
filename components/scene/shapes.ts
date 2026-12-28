import * as THREE from 'three';

/** Millimetres in the geometry, metres in the scene. */
export const MM = 0.001;

export type Vec = [number, number, number];

export const v = (x: number, y: number, z = 0) => new THREE.Vector3(x * MM, y * MM, z * MM);

const UP = new THREE.Vector3(0, 1, 0);

/** Position and rotation that lay a unit Y cylinder between two points. */
export function between(a: THREE.Vector3, b: THREE.Vector3) {
  const axis = b.clone().sub(a);
  const length = axis.length();
  return {
    position: a.clone().add(b).multiplyScalar(0.5),
    quaternion: new THREE.Quaternion().setFromUnitVectors(UP, axis.normalize()),
    length,
  };
}

export function along(a: THREE.Vector3, b: THREE.Vector3, distance: number) {
  return a.clone().add(b.clone().sub(a).normalize().multiplyScalar(distance * MM));
}

/** A bent tube with a radius that changes along it (fork blades, stays). */
export function taperedTube(points: THREE.Vector3[], r0: number, r1: number, segments = 28, sides = 16) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const geometry = new THREE.TubeGeometry(curve, segments, 1, sides, false);
  const position = geometry.attributes.position as THREE.BufferAttribute;
  const point = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const centre = curve.getPointAt(i / segments);
    const radius = THREE.MathUtils.lerp(r0, r1, i / segments) * MM;
    for (let j = 0; j <= sides; j++) {
      const index = i * (sides + 1) + j;
      point.fromBufferAttribute(position, index).sub(centre).multiplyScalar(radius).add(centre);
      position.setXYZ(index, point.x, point.y, point.z);
    }
  }
  return geometry;
}

/**
 * A lug sleeve: a thin cylinder whose far edge is cut into two long points,
 * the way lugs are filed by hand. Runs from y = 0 (the joint) to y = length + tip.
 */
export function lugSleeve(radius: number, length: number, tip: number, wall = 1.5) {
  const sides = 48;
  const outer = (radius + wall) * MM;
  const inner = radius * MM;
  const positions: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= sides; i++) {
    const angle = (i / sides) * Math.PI * 2;
    const point = Math.pow(Math.abs(Math.cos(angle)), 3);
    const top = (length + tip * point) * MM;
    const x = Math.cos(angle);
    const z = Math.sin(angle);
    positions.push(x * outer, 0, z * outer, x * outer, top, z * outer);
    positions.push(x * outer, top, z * outer, x * inner, top + wall * 0.6 * MM, z * inner);
  }
  for (let i = 0; i < sides; i++) {
    const a = i * 4;
    index.push(a, a + 1, a + 4, a + 1, a + 5, a + 4);
    index.push(a + 2, a + 3, a + 6, a + 3, a + 7, a + 6);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Saddle: cross-sections lofted from the nose (+x) to the tail (-x). */
export function saddleShape() {
  // x, half width, height of the crown, drop of the skirt (mm)
  const sections: [number, number, number, number][] = [
    [148, 4, -8, 10],
    [140, 14, -2, 20],
    [110, 18, 1, 26],
    [60, 21, 0, 30],
    [10, 27, -1, 32],
    [-35, 44, 0, 34],
    [-75, 64, 4, 36],
    [-105, 72, 8, 34],
    [-125, 64, 9, 26],
    [-134, 40, 6, 14],
  ];
  const ring = 18;
  const positions: number[] = [];
  const index: number[] = [];
  for (const [x, half, crown, skirt] of sections) {
    for (let i = 0; i <= ring; i++) {
      const t = (i / ring) * 2 - 1;
      const side = Math.sign(t) * Math.pow(Math.abs(t), 0.72);
      const fall = Math.pow(Math.abs(t), 3.2) * skirt;
      positions.push(x * MM, (crown - fall) * MM, side * half * MM);
    }
  }
  const w = ring + 1;
  for (let s = 0; s < sections.length - 1; s++) {
    for (let i = 0; i < ring; i++) {
      const a = s * w + i;
      index.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Chainring or cog: teeth outside, a bolt circle and windows inside. */
export function sprocket(teeth: number, windows: number, bore: number, thickness = 3) {
  const pitch = 12.7;
  const radius = pitch / (2 * Math.sin(Math.PI / teeth));
  const shape = new THREE.Shape();
  for (let i = 0; i < teeth; i++) {
    const step = (Math.PI * 2) / teeth;
    const at = (part: number, r: number) => {
      const angle = (i + part) * step;
      return [Math.cos(angle) * r, Math.sin(angle) * r] as const;
    };
    const [x0, y0] = at(0, radius - 3.4);
    if (i === 0) shape.moveTo(x0, y0);
    else shape.lineTo(x0, y0);
    shape.lineTo(...at(0.26, radius - 1.6));
    shape.lineTo(...at(0.42, radius + 4));
    shape.lineTo(...at(0.58, radius + 4));
    shape.lineTo(...at(0.74, radius - 1.6));
  }
  shape.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, bore, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  for (let i = 0; i < windows; i++) {
    const mid = (i / windows) * Math.PI * 2;
    const half = (Math.PI / windows) * 0.72;
    const outer = radius - 12;
    const inner = bore + 16;
    const window = new THREE.Path();
    window.absarc(0, 0, outer, mid - half, mid + half, false);
    window.absarc(0, 0, inner, mid + half, mid - half, true);
    window.closePath();
    shape.holes.push(window);
  }
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 32,
  });
  geometry.translate(0, 0, -thickness / 2);
  geometry.scale(MM, MM, MM);
  return { geometry, radius };
}

/** Matrices for the links of a chain wrapped around two sprockets. */
export function chainMatrices(front: THREE.Vector2, r1: number, rear: THREE.Vector2, r2: number, z: number) {
  const d = front.clone().sub(rear);
  const length = d.length();
  const base = Math.atan2(d.y, d.x);
  const open = Math.acos((r1 - r2) / length);
  const path = new THREE.CurvePath<THREE.Vector2>();
  const on = (c: THREE.Vector2, r: number, angle: number) =>
    new THREE.Vector2(c.x + Math.cos(angle) * r, c.y + Math.sin(angle) * r);
  // Tangent points measured from the direction rear -> front.
  const back = base + Math.PI;
  const f1 = back - open;
  const f2 = back + open;
  path.add(new THREE.LineCurve(on(rear, r2, f1), on(front, r1, f1)));
  path.add(new THREE.EllipseCurve(front.x, front.y, r1, r1, f1, f2 - Math.PI * 2, true));
  path.add(new THREE.LineCurve(on(front, r1, f2), on(rear, r2, f2)));
  path.add(new THREE.EllipseCurve(rear.x, rear.y, r2, r2, f2, f1, true));
  const count = Math.round(path.getLength() / 12.7 / 2) * 2;
  const matrices: THREE.Matrix4[] = [];
  const euler = new THREE.Euler();
  for (let i = 0; i < count; i++) {
    const a = path.getPointAt(i / count);
    const b = path.getPointAt(((i + 1) % count) / count);
    if (!a || !b) continue;
    euler.set(0, 0, Math.atan2(b.y - a.y, b.x - a.x));
    matrices.push(
      new THREE.Matrix4().compose(
        new THREE.Vector3(((a.x + b.x) / 2) * MM, ((a.y + b.y) / 2) * MM, z * MM),
        new THREE.Quaternion().setFromEuler(euler),
        new THREE.Vector3(1, 1, i % 2 ? 1 : 0.62),
      ),
    );
  }
  return matrices;
}

/** Three-cross lacing: each spoke leaves the flange at a tangent. */
export function spokeMatrices(rim: number, flange: number, width: number, count = 32) {
  const matrices: THREE.Matrix4[] = [];
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1;
    const direction = Math.floor(i / 2) % 2 ? 1 : -1;
    const rimAngle = (i / count) * Math.PI * 2;
    const hubAngle = rimAngle + direction * ((Math.PI * 2 * 6) / count);
    const from = v(Math.cos(hubAngle) * flange, Math.sin(hubAngle) * flange, side * width);
    const to = v(Math.cos(rimAngle) * rim, Math.sin(rimAngle) * rim, side * 2);
    const { position, quaternion, length } = between(from, to);
    matrices.push(new THREE.Matrix4().compose(position, quaternion, new THREE.Vector3(1, length, 1)));
  }
  return matrices;
}
