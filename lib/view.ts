/**
 * Where the camera stands and which chapter is on screen. Plain numbers, no
 * Three.js, so both can be tested without a browser.
 */

/** A rectangle in pixels, measured from the top left corner of the stage. */
export interface Area {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export type Vec3 = readonly [number, number, number];

export interface Shot {
  target: Vec3;
  distance: number;
  /** Where the target lands on screen, as a share of the canvas. */
  x: number;
  y: number;
}

/**
 * The closest camera that still shows every point inside `area`.
 *
 * `yaw` is the angle around the bike (0 = square to its side, positive =
 * towards the front wheel) and `pitch` the angle above the ground, both in
 * radians. `fov` is vertical, in degrees.
 */
export function fitShot(
  points: Vec3[],
  { yaw, pitch }: { yaw: number; pitch: number },
  area: Area,
  size: { width: number; height: number },
  fov: number,
): Shot {
  const middle = (axis: 0 | 1 | 2) => {
    const values = points.map((p) => p[axis]);
    return (Math.min(...values) + Math.max(...values)) / 2;
  };
  const target: Vec3 = [middle(0), middle(1), middle(2)];

  // Each point in the camera's own directions: right, up, towards the camera.
  const [sy, cy, sp, cp] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch)];
  const seen = points.map((p) => {
    const [x, y, z] = [p[0] - target[0], p[1] - target[1], p[2] - target[2]];
    return [x * cy - z * sy, y * cp - (x * sy + z * cy) * sp, (x * sy + z * cy) * cp + y * sp] as const;
  });
  const focal = size.height / 2 / Math.tan((fov * Math.PI) / 360);
  const bounds = (distance: number) => {
    const box = { left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity };
    for (const [right, up, near] of seen) {
      const scale = focal / (distance - near);
      box.left = Math.min(box.left, right * scale);
      box.right = Math.max(box.right, right * scale);
      box.bottom = Math.min(box.bottom, up * scale);
      box.top = Math.max(box.top, up * scale);
    }
    return box;
  };

  const width = Math.max(40, area.right - area.left);
  const height = Math.max(40, area.bottom - area.top);
  let near = Math.max(...seen.map((p) => p[2])) + 0.05;
  let far = 60;
  for (let i = 0; i < 40; i++) {
    const distance = (near + far) / 2;
    const box = bounds(distance);
    if (box.right - box.left > width || box.top - box.bottom > height) near = distance;
    else far = distance;
  }
  const box = bounds(far);
  return {
    target,
    distance: far,
    x: ((area.left + area.right) / 2 - (box.left + box.right) / 2) / size.width,
    y: ((area.top + area.bottom) / 2 + (box.top + box.bottom) / 2) / size.height,
  };
}

/**
 * Which chapter is at `line`, with fractions on the way to the next one.
 *
 * With `edge` 0 a chapter is fully on only when its middle is at the line. A
 * larger `edge` keeps it on for its whole height except the last `edge` pixels
 * on each side, so a long chapter does not start to leave while it is read.
 */
export function chapterAt(line: number, chapters: { top: number; bottom: number }[], edge = 0): number {
  const holds = chapters.map(({ top, bottom }) => {
    const middle = (top + bottom) / 2;
    return edge > 0 ? [Math.min(top + edge, middle), Math.max(bottom - edge, middle)] as const : ([middle, middle] as const);
  });
  for (let i = 0; i < holds.length - 1; i++) {
    const leave = holds[i]![1];
    const arrive = holds[i + 1]![0];
    if (line <= leave) return i;
    if (line < arrive) return i + (line - leave) / (arrive - leave);
  }
  return Math.max(0, holds.length - 1);
}
