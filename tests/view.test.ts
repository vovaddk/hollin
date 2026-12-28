import { describe, expect, it } from 'vitest';
import { chapterAt, fitShot, type Area, type Vec3 } from '../lib/view';

/** The camera of the scene, written out by hand, to check `fitShot` against. */
function project(p: Vec3, shot: ReturnType<typeof fitShot>, yaw: number, pitch: number, size: { width: number; height: number }, fov: number) {
  const back = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)] as const;
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)] as const;
  const up = [-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch)] as const;
  const eye = shot.target.map((value, i) => value + back[i]! * shot.distance);
  const ray = p.map((value, i) => value - eye[i]!);
  const dot = (a: readonly number[]) => a.reduce((sum, value, i) => sum + value * ray[i]!, 0);
  const scale = size.height / 2 / Math.tan((fov * Math.PI) / 360) / -dot(back);
  return { x: size.width * shot.x + dot(right) * scale, y: size.height * shot.y - dot(up) * scale };
}

const box: Vec3[] = [-0.8, 0.8].flatMap((x) => [0, 1.1].flatMap((y) => [-0.2, 0.2].map((z): Vec3 => [x, y, z])));

describe('fitShot', () => {
  const cases: [string, { width: number; height: number }, Area][] = [
    ['phone', { width: 390, height: 304 }, { left: 16, top: 34, right: 374, bottom: 252 }],
    ['laptop', { width: 1440, height: 900 }, { left: 600, top: 80, right: 1380, bottom: 740 }],
    ['low window', { width: 1280, height: 620 }, { left: 520, top: 80, right: 1230, bottom: 440 }],
  ];
  for (const [name, size, area] of cases)
    for (const yaw of [0, 0.16, 0.72])
      it(`fills the free area and stays inside it: ${name}, yaw ${yaw}`, () => {
        const shot = fitShot(box, { yaw, pitch: 0.12 }, area, size, 24);
        const seen = box.map((p) => project(p, shot, yaw, 0.12, size, 24));
        const [left, right] = [Math.min(...seen.map((p) => p.x)), Math.max(...seen.map((p) => p.x))];
        const [top, bottom] = [Math.min(...seen.map((p) => p.y)), Math.max(...seen.map((p) => p.y))];
        expect(left).toBeGreaterThanOrEqual(area.left - 0.01);
        expect(right).toBeLessThanOrEqual(area.right + 0.01);
        expect(top).toBeGreaterThanOrEqual(area.top - 0.01);
        expect(bottom).toBeLessThanOrEqual(area.bottom + 0.01);
        // One of the two directions is used up, and the rest is shared evenly.
        const spare = Math.min(area.right - area.left - (right - left), area.bottom - area.top - (bottom - top));
        expect(spare).toBeLessThan(0.5);
        expect(left - area.left).toBeCloseTo(area.right - right, 3);
      });

  it('survives an area that is still being measured', () => {
    const shot = fitShot(box, { yaw: 0, pitch: 0 }, { left: 0, top: 0, right: 0, bottom: 0 }, { width: 300, height: 150 }, 24);
    expect(Number.isFinite(shot.distance)).toBe(true);
  });
});

describe('chapterAt', () => {
  const chapters = [{ top: 0, bottom: 1000 }, { top: 1000, bottom: 1600 }, { top: 1600, bottom: 1700 }];

  it('goes from middle to middle on a wide screen', () => {
    expect(chapterAt(0, chapters)).toBe(0);
    expect(chapterAt(500, chapters)).toBe(0);
    expect(chapterAt(900, chapters)).toBeCloseTo(0.5);
    expect(chapterAt(1300, chapters)).toBe(1);
    expect(chapterAt(9999, chapters)).toBe(2);
  });

  it('holds a long chapter until its end comes close', () => {
    expect(chapterAt(790, chapters, 200)).toBe(0);
    expect(chapterAt(1000, chapters, 200)).toBeCloseTo(0.5);
    expect(chapterAt(1210, chapters, 200)).toBe(1);
    // A chapter shorter than two edges still gets its turn, at its middle.
    expect(chapterAt(1650, chapters, 200)).toBe(2);
  });

  it('never runs backwards', () => {
    let last = 0;
    for (let line = -100; line < 2000; line += 5) {
      const now = chapterAt(line, chapters, 200);
      expect(now).toBeGreaterThanOrEqual(last);
      last = now;
    }
  });
});
