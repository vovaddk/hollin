import { clampRider, LIMITS, typicalArm, typicalInseam, type Purpose, type Rider } from './geometry';
import { PAINTS, type Build, type Level, type Lugs, type PaintId } from './build';

export interface Design {
  rider: Rider;
  build: Build;
}

/** Which lengths the rider has measured. The others follow the height. */
export interface Measured {
  inseam: boolean;
  arm: boolean;
}

export const DEFAULT_DESIGN: Design = {
  rider: { height: 1780, inseam: 830, arm: 630, weight: 75, posture: 0.4, purpose: 'road' },
  build: { paint: 3, lugs: 'nickel', level: 'complete' },
};

const PURPOSES: Purpose[] = ['track', 'road', 'allroad'];
const LUGS: Lugs[] = ['nickel', 'painted'];
const LEVELS: Level[] = ['frame', 'rolling', 'complete'];

export function toQuery({ rider, build }: Design, measured: Measured = { inseam: true, arm: true }): string {
  return new URLSearchParams({
    h: String(rider.height),
    ...(measured.inseam && { i: String(rider.inseam) }),
    ...(measured.arm && { a: String(rider.arm) }),
    w: String(rider.weight),
    p: String(Math.round(rider.posture * 100)),
    for: rider.purpose,
    c: String(build.paint),
    l: build.lugs,
    b: build.level,
  }).toString();
}

const read = (params: URLSearchParams, key: string) => {
  const raw = params.get(key);
  return raw === null || raw.trim() === '' ? NaN : Number(raw);
};

export function measuredIn(query: string): Measured {
  const params = new URLSearchParams(query);
  return { inseam: Number.isFinite(read(params, 'i')), arm: Number.isFinite(read(params, 'a')) };
}

/**
 * Reads a shared link. A missing or damaged leg or arm follows the height,
 * anything else falls back to the default.
 */
export function fromQuery(query: string): Design {
  const params = new URLSearchParams(query);
  const base = DEFAULT_DESIGN;
  // Rounded to the step of the slider, so the page never shows a number the
  // slider cannot stand on.
  const number = (key: string, fallback: number, step = 1) => {
    const value = read(params, key);
    return Number.isFinite(value) ? Math.round(value / step) * step : fallback;
  };
  const oneOf = <T extends string>(key: string, allowed: T[], fallback: T): T =>
    allowed.find((item) => item === params.get(key)) ?? fallback;
  const paint = PAINTS.find((item) => item.id === number('c', base.build.paint));
  const height = Math.min(LIMITS.height.max, Math.max(LIMITS.height.min, number('h', base.rider.height, 5)));

  return {
    rider: clampRider({
      height,
      inseam: number('i', typicalInseam(height), 5),
      arm: number('a', typicalArm(height), 5),
      weight: number('w', base.rider.weight),
      posture: number('p', base.rider.posture * 100, 5) / 100,
      purpose: oneOf('for', PURPOSES, base.rider.purpose),
    }),
    build: {
      paint: (paint?.id ?? base.build.paint) as PaintId,
      lugs: oneOf('l', LUGS, base.build.lugs),
      level: oneOf('b', LEVELS, base.build.level),
    },
  };
}
