import type { Area } from '@/lib/view';

/**
 * Values the scroll, the layout and the pointer write and the render loop
 * reads. They live outside React: a scroll must not re-render the page 60 times
 * a second.
 */
export const motion = {
  /** 0 = assembled, 1 = taken apart. */
  explode: 0,
  /** 0 = wheels, bars and saddle on, 1 = bare frame. */
  strip: 0,
  /** Which chapter of the stage is on screen, with fractions in between. */
  chapter: 0,
  /** Turn added by dragging, in radians. */
  yaw: 0,
  /** For each chapter, the part of the stage no text or panel covers. */
  free: [] as Area[],
};

/**
 * How far the bike turns. Beyond this the camera would leave the infield and
 * end up under the banking.
 */
export const TURN = { left: -1.3, right: 1.05, total: 1.25 };

/** Where the camera stands in each chapter before the visitor turns the bike. */
export const YAWS = [0.16, 0.2, 0.5, 0.72] as const;

/** The turn that is left in the chapter on screen. */
export function turnLimits() {
  const base = YAWS[Math.round(motion.chapter)] ?? 0;
  return { left: Math.max(TURN.left, -TURN.total - base), right: Math.min(TURN.right, TURN.total - base) };
}

export function clampTurn(yaw: number) {
  const { left, right } = turnLimits();
  return Math.min(right, Math.max(left, yaw));
}
