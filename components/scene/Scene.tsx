'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';
import { buildFrame, type Frame, type Point, type Purpose } from '@/lib/geometry';
import { fitShot, type Shot, type Vec3 } from '@/lib/view';
import { useDesign } from '../design';
import { AWAY, Bike } from './Bike';
import { studioLight } from './environment';
import { motion, TURN, YAWS } from './motion';
import { MM, type Vec } from './shapes';
import { Track } from './Track';

interface View {
  points: Vec3[];
  /** Horizontal angle, 0 = square to the bike, positive = towards the front wheel. */
  yaw: number;
  pitch: number;
}

/** The outline of a bike in metres: both wheels, the saddle and the bars. */
function outline(frame: Frame): Vec3[] {
  const p = frame.points;
  const at = (x: number, y: number, z = 0): Vec3 => [x * MM, (y + frame.bbHeight) * MM, z * MM];
  const points = [at(p.saddle.x - 134, p.saddle.y + 9), at(p.saddle.x + 148, p.saddle.y)];
  for (const side of [-1, 1]) points.push(at(p.bar.x + 125, p.bar.y + 20, (side * frame.barWidth) / 2));
  for (const axle of [p.rearAxle, p.frontAxle])
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      points.push(at(axle.x + Math.cos(angle) * frame.wheelRadius, axle.y + Math.sin(angle) * frame.wheelRadius));
    }
  return points;
}

function views(frame: Frame, purpose: Purpose): View[] {
  const p = frame.points;
  const at = (point: Point, [dx, dy]: Vec = [0, 0, 0]): Vec3 => [point.x * MM + dx, (point.y + frame.bbHeight) * MM + dy, 0];
  // Leave room for a tall rider's bike, so that a longer body visibly makes a
  // bigger frame. Only past that size does the camera step back.
  const tall = buildFrame({ height: 1900, inseam: 890, arm: 675, weight: 80, posture: 0.4, purpose });
  const bike = [...outline(tall), ...outline(frame)];
  const apart = [
    at(p.seatTop),
    at(p.bb, AWAY.shell),
    at(p.seatJoint, AWAY.top),
    at(p.topJoint, AWAY.top),
    at(p.headTop, AWAY.head),
    at(p.rearAxle, AWAY.chainstays),
    at(p.seatJoint, AWAY.seatstays),
    at(p.rearAxle, AWAY.seatstays),
    at(p.crown, AWAY.fork),
    at(p.frontAxle, AWAY.fork),
  ];
  const lug = { x: p.headTop.x - 20, y: p.headTop.y - 95 };
  return [
    { points: bike, yaw: YAWS[0], pitch: 0.1 },
    { points: apart, yaw: YAWS[1], pitch: 0.12 },
    { points: [at(lug, [-0.33, -0.2, 0]), at(lug, [0.33, 0.2, 0])], yaw: YAWS[2], pitch: 0.1 },
    { points: bike, yaw: YAWS[3], pitch: 0.16 },
  ];
}

const ease = (t: number) => t * t * (3 - 2 * t);

function Rig({ frame, purpose, still }: { frame: Frame; purpose: Purpose; still: boolean }) {
  const { camera, size, invalidate } = useThree();
  const list = useMemo(() => views(frame, purpose), [frame, purpose]);
  const shots = useRef<{ key: unknown[]; list: (Shot & View)[] }>({ key: [], list: [] });
  const now = useRef<{ target: THREE.Vector3; yaw: number; pitch: number; distance: number; x: number; y: number } | null>(null);

  useFrame((_, delta) => {
    const cam = camera as THREE.PerspectiveCamera;
    const key = [list, motion.free, size.width, size.height];
    if (key.some((item, i) => item !== shots.current.key[i])) {
      const whole = { left: 0, top: 0, right: size.width, bottom: size.height };
      shots.current = {
        key,
        list: list.map((view, i) => ({ ...view, ...fitShot(view.points, view, motion.free[i] ?? whole, size, cam.fov) })),
      };
    }
    const chapter = THREE.MathUtils.clamp(motion.chapter, 0, list.length - 1);
    const from = shots.current.list[Math.floor(chapter)]!;
    const to = shots.current.list[Math.min(list.length - 1, Math.floor(chapter) + 1)]!;
    const t = ease(chapter % 1);
    const mix = (a: number, b: number) => a + (b - a) * t;
    const goal = {
      target: new THREE.Vector3(...from.target).lerp(new THREE.Vector3(...to.target), t),
      yaw: THREE.MathUtils.clamp(mix(from.yaw, to.yaw) + motion.yaw, -TURN.total, TURN.total),
      pitch: mix(from.pitch, to.pitch),
      distance: mix(from.distance, to.distance),
      x: mix(from.x, to.x),
      y: mix(from.y, to.y),
    };
    if (!now.current) now.current = { ...goal, target: goal.target.clone() };
    const n = now.current;
    const k = still ? 1 : 1 - Math.exp(-Math.min(delta, 0.05) * 9);
    n.target.lerp(goal.target, k);
    let rest = n.target.distanceTo(goal.target);
    for (const key of ['yaw', 'pitch', 'distance', 'x', 'y'] as const) {
      n[key] += (goal[key] - n[key]) * k;
      rest += Math.abs(goal[key] - n[key]);
    }

    cam.position.set(
      n.target.x + Math.sin(n.yaw) * Math.cos(n.pitch) * n.distance,
      n.target.y + Math.sin(n.pitch) * n.distance,
      n.target.z + Math.cos(n.yaw) * Math.cos(n.pitch) * n.distance,
    );
    cam.lookAt(n.target);
    cam.setViewOffset(size.width, size.height, (0.5 - n.x) * size.width, (0.5 - n.y) * size.height, size.width, size.height);
    if (rest > 0.0008) invalidate();
  }, -2);
  return null;
}

/** Below this many pixels to a metre the labels move off the bike. */
const ROOMY = 360;
const SMALL_LABEL = { width: 74, height: 21 };

/** Writes the projected dimension lines and their labels straight into the SVG. */
function Dimensions({ frame, svg }: { frame: Frame; svg: RefObject<SVGSVGElement | null> }) {
  const { camera, size } = useThree();
  const lines = useMemo(() => {
    const p = frame.points;
    const world = (x: number, y: number) => new THREE.Vector3(x * MM, (y + frame.bbHeight) * MM, 0);
    // `free` is the empty spot next to the line where a small screen puts the
    // label, and `side` which way the label grows from there.
    return [
      { name: 'stack', a: world(p.headTop.x, 0), b: world(p.headTop.x, p.headTop.y), free: world(p.headTop.x + 10, p.bar.y + 30), side: [1, -1] },
      { name: 'reach', a: world(0, p.headTop.y), b: world(p.headTop.x, p.headTop.y), free: world(p.headTop.x - 14, p.headTop.y + 12), side: [-1, -1] },
      { name: 'saddle', a: world(0, 0), b: world(p.saddle.x, p.saddle.y), free: world(p.saddle.x - 150, p.saddle.y - 5), side: [-1, 0] },
    ] as const;
  }, [frame]);
  const scratch = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    const root = svg.current;
    if (!root) return;
    const opacity = Math.max(0, 1 - motion.chapter * 3);
    root.style.opacity = String(opacity);
    if (opacity === 0) return;
    camera.updateMatrixWorld();
    const screen = (point: THREE.Vector3) => {
      scratch.copy(point).project(camera);
      return [((scratch.x + 1) / 2) * size.width, ((1 - scratch.y) / 2) * size.height] as const;
    };
    const [stack] = lines;
    const small = (screen(stack.a)[1] - screen(stack.b)[1]) / ((stack.b.y - stack.a.y) || 1) < ROOMY;
    root.toggleAttribute('data-small', small);
    for (const { name, a, b, free, side } of lines) {
      const group = root.querySelector(`[data-line="${name}"]`);
      if (!group) continue;
      const [x1, y1] = screen(a);
      const [x2, y2] = screen(b);
      const line = group.querySelector('line');
      line?.setAttribute('x1', x1.toFixed(1));
      line?.setAttribute('y1', y1.toFixed(1));
      line?.setAttribute('x2', x2.toFixed(1));
      line?.setAttribute('y2', y2.toFixed(1));
      let [x, y] = [(x1 + x2) / 2, (y1 + y2) / 2];
      if (small) {
        [x, y] = screen(free);
        x += (side[0] * SMALL_LABEL.width) / 2;
        y += (side[1] * SMALL_LABEL.height) / 2;
      }
      group.querySelector('g')?.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    }
  }, -1);
  return null;
}

/** Tells the page when the graphics driver takes the context away. */
function ContextWatch({ onLost }: { onLost: () => void }) {
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    const lost = (event: Event) => {
      event.preventDefault();
      onLost();
    };
    canvas.addEventListener('webglcontextlost', lost);
    return () => canvas.removeEventListener('webglcontextlost', lost);
  }, [canvas, onLost]);
  return null;
}

/** Asks for a frame when drawing becomes possible, and tells the page about the first one. */
function Wake({ active, onReady }: { active: boolean; onReady: (invalidate: () => void) => void }) {
  const invalidate = useThree((state) => state.invalidate);
  const told = useRef(false);
  useEffect(() => {
    if (!active) return;
    const wake = () => invalidate();
    wake();
    document.addEventListener('visibilitychange', wake);
    return () => document.removeEventListener('visibilitychange', wake);
  }, [active, invalidate]);
  useFrame(() => {
    if (told.current) return;
    told.current = true;
    onReady(() => invalidate());
  });
  return null;
}

/** Reflections and shaders first, then `onDone`: nothing is drawn before that. */
function Prepare({ onDone }: { onDone: () => void }) {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    let gone = false;
    let light: THREE.WebGLRenderTarget | undefined;
    void (async () => {
      light = await studioLight(gl);
      if (gone) return light.dispose();
      scene.environment = light.texture;
      scene.environmentIntensity = 0.42;
      await gl.compileAsync(scene, camera);
      if (!gone) onDone();
    })();
    return () => {
      gone = true;
      scene.environment = null;
      light?.dispose();
    };
  }, [gl, scene, camera, onDone]);
  return null;
}

function Light() {
  return (
    <>
      <hemisphereLight args={['#dfeaff', '#7a4a1e', 0.25]} />
      <directionalLight
        position={[1.6, 5.2, 3.4]}
        intensity={2.1}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-radius={5}
        shadow-bias={-0.0004}
        shadow-normalBias={0.004}
        shadow-camera-left={-1.7}
        shadow-camera-right={1.7}
        shadow-camera-top={1.6}
        shadow-camera-bottom={-1.4}
        shadow-camera-near={2}
        shadow-camera-far={10}
      />
    </>
  );
}

/** The far end of the hall. Light and warm, so dark text stays readable on it. */
const HAZE = '#e6cda6';

interface Props {
  svg: RefObject<SVGSVGElement | null>;
  still: boolean;
  /** False while the stage is scrolled away: then nothing is drawn. */
  active: boolean;
  onReady: (invalidate: () => void) => void;
  onLost: () => void;
}

export default function Scene({ svg, still, active, onReady, onLost }: Props) {
  const { frame, rider, build } = useDesign();
  const [prepared, setPrepared] = useState(false);
  const done = useCallback(() => setPrepared(true), []);
  const drawing = active && prepared;
  return (
    <Canvas
      frameloop={drawing ? 'demand' : 'never'}
      shadows="percentage"
      dpr={[1, 1.75]}
      camera={{ fov: 24, near: 0.1, far: 40 }}
      gl={{ antialias: true, toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 0.92 }}
      aria-hidden="true"
    >
      <color attach="background" args={[HAZE]} />
      <fog attach="fog" args={[HAZE, 13, 36]} />
      <ContextWatch onLost={onLost} />
      <Prepare onDone={done} />
      <Wake active={drawing} onReady={onReady} />
      <Light />
      <Rig frame={frame} purpose={rider.purpose} still={still} />
      <Dimensions frame={frame} svg={svg} />
      <Track />
      <Bike frame={frame} purpose={rider.purpose} build={build} />
    </Canvas>
  );
}
