'use client';

import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import * as THREE from 'three';
import { PAINTS, type Build } from '@/lib/build';
import { TUBE_RADIUS, type Frame, type Purpose } from '@/lib/geometry';
import { motion } from './motion';
import {
  MM,
  along,
  between,
  chainMatrices,
  lugSleeve,
  saddleShape,
  spokeMatrices,
  sprocket,
  taperedTube,
  v,
  type Vec,
} from './shapes';

const cylinder = new THREE.CylinderGeometry(1, 1, 1, 32, 1);
const spokeCylinder = new THREE.CylinderGeometry(0.9 * MM, 0.9 * MM, 1, 5, 1);
const link = new THREE.BoxGeometry(12.4 * MM, 7.4 * MM, 7 * MM);

/** Distance of the chain from the middle of the frame, clear of the chainstay. */
const CHAINLINE = 48;

type Mat = THREE.Material;

/** How far each part of the frame moves when it is taken apart, in metres. */
export const AWAY = {
  seat: [0, 0, 0],
  top: [0.02, 0.17, 0],
  down: [0.13, -0.06, 0],
  head: [0.3, 0.12, 0],
  shell: [0, -0.13, 0],
  chainstays: [-0.2, -0.1, 0],
  seatstays: [-0.2, 0.14, 0],
  fork: [0.44, -0.12, 0],
} satisfies Record<string, Vec>;

/** A group that drifts along `away` while the frame is taken apart. */
function Part({ away, fade, children }: { away: Vec; fade?: boolean; children: ReactNode }) {
  // `fade` marks what is bolted on. It leaves with the first turn of the
  // spanner and returns only after the lugs have been shown bare.
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    const node = group.current;
    if (!node) return;
    const t = fade ? motion.strip : motion.explode;
    node.position.set(away[0] * t, away[1] * t, away[2] * t);
    if (fade) node.visible = t < 0.98;
  });
  return <group ref={group}>{children}</group>;
}

function Tube({ a, b, r, r2 = r, material }: { a: THREE.Vector3; b: THREE.Vector3; r: number; r2?: number; material: Mat }) {
  const { position, quaternion, length } = between(a, b);
  const tapered = useMemo(
    () => (r === r2 ? null : new THREE.CylinderGeometry(r2 / r, 1, 1, 24, 1)),
    [r, r2],
  );
  useEffect(() => () => tapered?.dispose(), [tapered]);
  return (
    <mesh
      geometry={tapered ?? cylinder}
      material={material}
      position={position}
      quaternion={quaternion}
      scale={[r * MM, length, r * MM]}
      castShadow
    />
  );
}

/** Lug sleeve sitting at `at` and pointing along the tube towards `to`. */
function Lug({ at, to, r, length = 26, tip = 26, material }: { at: THREE.Vector3; to: THREE.Vector3; r: number; length?: number; tip?: number; material: Mat }) {
  const geometry = useMemo(() => lugSleeve(r, length, tip), [r, length, tip]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const { quaternion } = between(at, to);
  return <mesh geometry={geometry} material={material} position={at} quaternion={quaternion} castShadow />;
}

function Instances({ geometry, material, matrices }: { geometry: THREE.BufferGeometry; material: Mat; matrices: THREE.Matrix4[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [matrices]);
  return <instancedMesh key={matrices.length} ref={ref} args={[geometry, material, matrices.length]} castShadow />;
}

function useMaterials(build: Build) {
  const paint = PAINTS.find((item) => item.id === build.paint) ?? PAINTS[0];
  const materials = useMemo(
    () => ({
      paint: new THREE.MeshPhysicalMaterial({ roughness: 0.34, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.06 }),
      lug: new THREE.MeshPhysicalMaterial({ roughness: 0.2, metalness: 1, color: '#e9e4da', envMapIntensity: 1.9 }),
      metal: new THREE.MeshStandardMaterial({ color: '#dfe3e6', metalness: 1, roughness: 0.24, envMapIntensity: 1.7 }),
      dark: new THREE.MeshStandardMaterial({ color: '#1b1e22', metalness: 0.35, roughness: 0.5 }),
      rubber: new THREE.MeshStandardMaterial({ color: '#16181a', roughness: 0.92 }),
      wall: new THREE.MeshStandardMaterial({ color: '#b98a55', roughness: 0.85 }),
      leather: new THREE.MeshPhysicalMaterial({ color: '#23262b', roughness: 0.55, clearcoat: 0.25, side: THREE.DoubleSide }),
      tape: new THREE.MeshStandardMaterial({ color: '#23262b', roughness: 0.8 }),
      spoke: new THREE.MeshStandardMaterial({ color: '#cfd5d9', metalness: 0.9, roughness: 0.35 }),
    }),
    [],
  );
  useEffect(() => () => Object.values(materials).forEach((m) => m.dispose()), [materials]);
  useLayoutEffect(() => {
    materials.paint.color.set(paint.hex);
    if (build.lugs === 'nickel') {
      materials.lug.color.set('#e9e4da');
      materials.lug.metalness = 1;
      materials.lug.roughness = 0.2;
    } else {
      materials.lug.color.set(paint.hex);
      materials.lug.metalness = 0.05;
      materials.lug.roughness = 0.34;
    }
  }, [materials, paint.hex, build.lugs]);
  return materials;
}

function Wheel({ frame, purpose, rear, m }: { frame: Frame; purpose: Purpose; rear?: boolean; m: ReturnType<typeof useMaterials> }) {
  const gearHub = rear && purpose !== 'track';
  const flange = gearHub ? 36 : 22;
  const shapes = useMemo(() => {
    const section = frame.tyre / 2;
    const tyre = new THREE.TorusGeometry((frame.rimRadius + section) * MM, section * MM, 18, 120);
    const tread = new THREE.TorusGeometry((frame.rimRadius + section + 1.2) * MM, (section - 0.6) * MM, 14, 120);
    const rim = new THREE.LatheGeometry(
      [
        [-20, -9], [-24, 0], [-20, 9], [0, 10.5], [3, 10.5], [3, 8.5], [-6, 0], [3, -8.5], [3, -10.5], [0, -10.5], [-20, -9],
      ].map(([r, z]) => new THREE.Vector2((frame.rimRadius + (r ?? 0)) * MM, (z ?? 0) * MM)),
      96,
    );
    rim.rotateX(Math.PI / 2);
    return { tyre, tread, rim, spokes: spokeMatrices(frame.rimRadius - 22, flange, gearHub ? 26 : 30) };
  }, [frame.rimRadius, frame.tyre, flange, gearHub]);
  useEffect(
    () => () => {
      shapes.tyre.dispose();
      shapes.tread.dispose();
      shapes.rim.dispose();
    },
    [shapes],
  );
  const half = rear ? 58 : 48;
  return (
    <group>
      <mesh geometry={shapes.tyre} material={m.wall} castShadow />
      <mesh geometry={shapes.tread} material={m.rubber} castShadow />
      <mesh geometry={shapes.rim} material={m.metal} castShadow />
      <Instances geometry={spokeCylinder} material={m.spoke} matrices={shapes.spokes} />
      <Tube a={v(0, 0, -half)} b={v(0, 0, half)} r={gearHub ? 14 : 9} material={m.metal} />
      {gearHub ? (
        <Tube a={v(0, 0, -30)} b={v(0, 0, 30)} r={34} material={m.metal} />
      ) : (
        <Tube a={v(0, 0, -30)} b={v(0, 0, 30)} r={13} material={m.metal} />
      )}
      {[-1, 1].map((side) => (
        <Tube key={side} a={v(0, 0, side * (gearHub ? 26 : 30) - 1.5)} b={v(0, 0, side * (gearHub ? 26 : 30) + 1.5)} r={flange + 4} material={m.metal} />
      ))}
      {purpose === 'allroad' && (
        <Tube a={v(0, 0, -39)} b={v(0, 0, -37)} r={80} material={m.dark} />
      )}
    </group>
  );
}

function Bars({ frame, purpose, m }: { frame: Frame; purpose: Purpose; m: ReturnType<typeof useMaterials> }) {
  const half = frame.barWidth / 2;
  const drop = purpose === 'track' ? 140 : 122;
  /** Height of the open ends of the drops, where the plugs go. */
  const end = -drop - 4;
  const shapes = useMemo(() => {
    const reach = purpose === 'track' ? 88 : 76;
    const side = (s: number) => {
      const path = [
        v(0, 0, 0),
        v(0, 0, s * (half - 70)),
        v(purpose === 'track' ? 14 : 4, -2, s * (half - 22)),
        v(30, -6, s * half),
        v(reach, -22, s * (half + 2)),
        v(reach + 10, -62, s * (half + 5)),
        v(reach - 16, -drop + 16, s * (half + 8)),
        v(20, -drop, s * (half + 10)),
        v(-38, end, s * (half + 12)),
      ];
      return {
        bare: taperedTube(path.slice(0, 3), 15.5, 12, 20),
        taped: taperedTube(path, 15.4, 15.4, 80, 14),
      };
    };
    return [side(1), side(-1)];
  }, [half, purpose, drop, end]);
  useEffect(() => () => shapes.forEach((s) => { s.bare.dispose(); s.taped.dispose(); }), [shapes]);
  return (
    <group position={v(frame.points.bar.x, frame.points.bar.y)}>
      {shapes.map((s, i) => (
        <mesh key={i} geometry={s.taped} material={m.tape} castShadow />
      ))}
      {[-1, 1].map((s) => (
        <Tube key={s} a={v(-36, end, s * (half + 12))} b={v(-42, end - 0.4, s * (half + 12.2))} r={16} r2={13} material={m.dark} />
      ))}
      <Tube a={v(0, 0, -34)} b={v(0, 0, 34)} r={16.6} material={m.metal} />
      {purpose !== 'track' &&
        [-1, 1].map((s) => (
          <group key={s} position={v(74, -14, s * (half + 2))}>
            <Tube a={v(-14, -2)} b={v(34, 20)} r={15} r2={12} material={m.dark} />
            <Tube a={v(26, 12)} b={v(46, -74)} r={6} r2={4.5} material={m.metal} />
          </group>
        ))}
    </group>
  );
}

export function Bike({ frame, purpose, build }: { frame: Frame; purpose: Purpose; build: Build }) {
  const m = useMaterials(build);
  const p = frame.points;
  const tube = TUBE_RADIUS[frame.tubing];
  const wheels = build.level !== 'frame';
  const complete = build.level === 'complete';

  const at = useMemo(() => {
    const seatTop = v(p.seatTop.x, p.seatTop.y);
    const seatJoint = v(p.seatJoint.x, p.seatJoint.y);
    const bb = v(0, 0);
    const headTop = v(p.headTop.x, p.headTop.y);
    const headBottom = v(p.headBottom.x, p.headBottom.y);
    const topJoint = v(p.topJoint.x, p.topJoint.y);
    const downJoint = v(p.downJoint.x, p.downJoint.y);
    const crown = v(p.crown.x, p.crown.y);
    const steererTop = v(p.steererTop.x, p.steererTop.y);
    const saddle = v(p.saddle.x, p.saddle.y);
    return { seatTop, seatJoint, bb, headTop, headBottom, topJoint, downJoint, crown, steererTop, saddle };
  }, [p]);

  const bent = useMemo(() => {
    const steer = at.headBottom.clone().sub(at.headTop).normalize();
    const blade = (s: number) => {
      const start = v(p.crown.x, p.crown.y, s * 33);
      const axle = v(p.frontAxle.x, p.frontAxle.y, s * 50);
      // Straight for the first half, then an even curve out to the axle.
      const run = Math.hypot(p.frontAxle.x - p.crown.x, p.frontAxle.y - p.crown.y);
      const on = (share: number, z: number) => {
        const d = run * share;
        const bend = frame.forkOffset * Math.max(0, (share - 0.42) / 0.58) ** 1.9;
        return v(p.crown.x + steer.x * d - steer.y * bend, p.crown.y + steer.y * d + steer.x * bend, s * z);
      };
      return taperedTube([start, on(0.2, 35), on(0.42, 39), on(0.6, 42), on(0.76, 45), on(0.9, 48), axle], 13.5, 7, 48, 18);
    };
    const spread = frame.tyre / 2 + 13;
    const chainstay = (s: number) =>
      taperedTube(
        [
          v(-12, 0, s * 22),
          v(p.rearAxle.x * 0.24, p.rearAxle.y * 0.24, s * (spread - 1)),
          v(p.rearAxle.x * 0.6, p.rearAxle.y * 0.6, s * (spread + 22)),
          v(p.rearAxle.x + 14, p.rearAxle.y, s * 62),
        ],
        11,
        7,
        30,
      );
    const seatstay = (s: number) => {
      const top = p.seatJoint;
      const lerp = (t: number, z: number) =>
        v(top.x + (p.rearAxle.x - top.x) * t, top.y + (p.rearAxle.y - top.y) * t, s * z);
      return taperedTube([lerp(0.005, tube.seat + 3), lerp(0.3, spread + 12), lerp(0.7, spread + 28), lerp(0.965, 63)], 7.5, 6.5, 30);
    };
    return { blades: [blade(1), blade(-1)], chainstays: [chainstay(1), chainstay(-1)], seatstays: [seatstay(1), seatstay(-1)] };
  }, [at, p, frame.tyre, frame.forkOffset, tube.seat]);
  useEffect(
    () => () => Object.values(bent).forEach((pair) => pair.forEach((g) => g.dispose())),
    [bent],
  );

  const seatGeometry = useMemo(saddleShape, []);
  const drive = useMemo(() => {
    const ring = sprocket(purpose === 'track' ? 48 : 42, 5, 16);
    const cog = sprocket(purpose === 'track' ? 15 : 18, 0, 17);
    const links = chainMatrices(
      new THREE.Vector2(0, 0),
      ring.radius,
      new THREE.Vector2(p.rearAxle.x, p.rearAxle.y),
      cog.radius,
      CHAINLINE,
    );
    return { ring, cog, links };
  }, [purpose, p.rearAxle.x, p.rearAxle.y]);
  useEffect(
    () => () => {
      drive.ring.geometry.dispose();
      drive.cog.geometry.dispose();
    },
    [drive],
  );
  useEffect(() => () => seatGeometry.dispose(), [seatGeometry]);

  // Crank angle that shows both arms from the side.
  const crankAngle = -0.42;
  const crankEnd = (s: number) => {
    const angle = crankAngle + (s < 0 ? Math.PI : 0);
    return { x: Math.cos(angle) * frame.crank, y: Math.sin(angle) * frame.crank };
  };

  return (
    <group position={[0, frame.bbHeight * MM, 0]}>
      <Part away={AWAY.seat}>
        <Tube a={at.bb} b={at.seatTop} r={tube.seat} material={m.paint} />
        <Lug at={at.bb} to={at.seatTop} r={tube.seat} length={30} material={m.lug} />
        <Lug at={along(at.seatJoint, at.bb, -30)} to={at.bb} r={tube.seat} length={34} tip={30} material={m.lug} />
      </Part>
      <Part away={AWAY.top}>
        <Tube a={at.seatJoint} b={at.topJoint} r={tube.top} material={m.paint} />
        <Lug at={along(at.seatJoint, at.topJoint, tube.seat - 2)} to={at.topJoint} r={tube.top} material={m.lug} />
        <Lug at={along(at.topJoint, at.seatJoint, 15)} to={at.seatJoint} r={tube.top} material={m.lug} />
      </Part>
      <Part away={AWAY.down}>
        <Tube a={at.bb} b={at.downJoint} r={tube.down} material={m.paint} />
        <Lug at={along(at.bb, at.downJoint, 14)} to={at.downJoint} r={tube.down} length={24} material={m.lug} />
        <Lug at={along(at.downJoint, at.bb, 15)} to={at.bb} r={tube.down} material={m.lug} />
      </Part>
      <Part away={AWAY.head}>
        <Tube a={at.headBottom} b={at.headTop} r={18} material={m.paint} />
        <Lug at={along(at.headTop, at.headBottom, -1)} to={at.headBottom} r={18} length={46} tip={14} material={m.lug} />
        <Lug at={along(at.headBottom, at.headTop, -1)} to={at.headTop} r={18} length={44} tip={14} material={m.lug} />
        <Tube a={at.headTop} b={along(at.headTop, at.headBottom, -13)} r={20} material={m.metal} />
        <Tube a={at.headBottom} b={at.crown} r={20} material={m.metal} />
      </Part>
      <Part away={AWAY.shell}>
        <Tube a={v(0, 0, -34)} b={v(0, 0, 34)} r={20} material={m.lug} />
      </Part>
      <Part away={AWAY.chainstays}>
        {bent.chainstays.map((g, i) => (
          <mesh key={i} geometry={g} material={m.paint} castShadow />
        ))}
        {[-1, 1].map((s) => (
          <Tube key={s} a={v(p.rearAxle.x, p.rearAxle.y, s * 60)} b={v(p.rearAxle.x, p.rearAxle.y, s * 65)} r={14} material={m.lug} />
        ))}
      </Part>
      <Part away={AWAY.seatstays}>
        {bent.seatstays.map((g, i) => (
          <mesh key={i} geometry={g} material={m.paint} castShadow />
        ))}
      </Part>
      <Part away={AWAY.fork}>
        {bent.blades.map((g, i) => (
          <mesh key={i} geometry={g} material={m.paint} castShadow />
        ))}
        <Tube a={v(p.crown.x, p.crown.y, -40)} b={v(p.crown.x, p.crown.y, 40)} r={13} material={m.lug} />
        <Tube a={v(p.frontAxle.x, p.frontAxle.y, -53)} b={v(p.frontAxle.x, p.frontAxle.y, -47)} r={12} material={m.lug} />
        <Tube a={v(p.frontAxle.x, p.frontAxle.y, 47)} b={v(p.frontAxle.x, p.frontAxle.y, 53)} r={12} material={m.lug} />
      </Part>

      {wheels && (
        <>
          <Part away={[-1.9, 0, 0]} fade>
            <group position={v(p.rearAxle.x, p.rearAxle.y)}>
              <Wheel frame={frame} purpose={purpose} rear m={m} />
              <mesh geometry={drive.cog.geometry} material={m.metal} position={v(0, 0, CHAINLINE)} castShadow />
            </group>
          </Part>
          <Part away={[2.1, 0, 0]} fade>
            <group position={v(p.frontAxle.x, p.frontAxle.y)}>
              <Wheel frame={frame} purpose={purpose} m={m} />
            </group>
          </Part>
        </>
      )}

      {complete && (
        <>
          <Part away={[0, -1.5, 0.3]} fade>
            <mesh geometry={drive.ring.geometry} material={m.metal} position={v(0, 0, CHAINLINE)} rotation={[0, 0, 0.1]} castShadow />
            <Instances geometry={link} material={m.metal} matrices={drive.links} />
            <Tube a={v(0, 0, -62)} b={v(0, 0, 62)} r={12} material={m.metal} />
            {[1, -1].map((s) => {
              const end = crankEnd(s);
              return (
                <group key={s}>
                  <Tube a={v(0, 0, s * 58)} b={v(end.x, end.y, s * 70)} r={13} r2={9} material={m.metal} />
                  <Tube a={v(end.x, end.y, s * 66)} b={v(end.x, end.y, s * 132)} r={7} material={m.metal} />
                  {[-22, 22].map((dx) => (
                    <Tube key={dx} a={v(end.x + dx, end.y, s * 84)} b={v(end.x + dx, end.y, s * 140)} r={5} material={m.dark} />
                  ))}
                </group>
              );
            })}
          </Part>
          <Part away={[0.2, 1.7, 0]} fade>
            <Tube a={at.headTop} b={at.steererTop} r={15} material={m.dark} />
            <Tube a={at.steererTop} b={v(p.bar.x, p.bar.y)} r={14.5} material={m.metal} />
            <Tube a={along(at.steererTop, at.headTop, -20)} b={along(at.steererTop, at.headTop, 20)} r={18} material={m.metal} />
            <Bars frame={frame} purpose={purpose} m={m} />
          </Part>
          <Part away={[-0.2, 1.7, 0]} fade>
            <Tube a={along(at.seatTop, at.bb, 60)} b={along(at.saddle, at.bb, 42)} r={13.2} material={m.metal} />
            <group position={at.saddle}>
              <mesh geometry={seatGeometry} material={m.leather} castShadow />
              {[-1, 1].map((s) => (
                <Tube key={s} a={v(-95, -26, s * 20)} b={v(110, -22, s * 14)} r={3.5} material={m.metal} />
              ))}
              <Tube a={v(-6, -44, 0)} b={v(-2, -22, 0)} r={17} material={m.metal} />
            </group>
          </Part>
          {purpose === 'road' && (
            <Part away={[0.44, 1.6, 0]} fade>
              <group position={v(p.crown.x + 24, p.crown.y - 18)}>
                <Tube a={v(0, 14, -30)} b={v(4, -26, -27)} r={8} material={m.metal} />
                <Tube a={v(0, 14, 30)} b={v(4, -26, 27)} r={8} material={m.metal} />
                <Tube a={v(0, 14, -32)} b={v(0, 14, 32)} r={7} material={m.metal} />
              </group>
            </Part>
          )}
        </>
      )}
    </group>
  );
}
