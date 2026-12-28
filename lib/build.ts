import type { Frame, Purpose, Rider } from './geometry';

/** The nine keirin colours, in race order. A rider in Japan knows 3 is red. */
export const PAINTS = [
  { id: 1, name: 'White', hex: '#f4f6f8', ink: '#10151c' },
  { id: 2, name: 'Black', hex: '#14171c', ink: '#ffffff' },
  { id: 3, name: 'Red', hex: '#d11f2d', ink: '#ffffff' },
  { id: 4, name: 'Blue', hex: '#0a58b8', ink: '#ffffff' },
  { id: 5, name: 'Yellow', hex: '#f5c400', ink: '#10151c' },
  { id: 6, name: 'Green', hex: '#0b7a43', ink: '#ffffff' },
  { id: 7, name: 'Orange', hex: '#ef6a0a', ink: '#10151c' },
  { id: 8, name: 'Pink', hex: '#f08bb0', ink: '#10151c' },
  { id: 9, name: 'Purple', hex: '#5b2d8e', ink: '#ffffff' },
] as const;

export type PaintId = (typeof PAINTS)[number]['id'];
export type Lugs = 'nickel' | 'painted';
export type Level = 'frame' | 'rolling' | 'complete';

export interface Build {
  paint: PaintId;
  lugs: Lugs;
  level: Level;
}

export const PURPOSES: Record<Purpose, { name: string }> = {
  track: { name: 'Track' },
  road: { name: 'Road' },
  allroad: { name: 'All-road' },
};

export const postureName = (posture: number) => (posture < 0.3 ? 'Low' : posture < 0.7 ? 'Middle' : 'Upright');

export const LEVELS: Record<Level, { name: string; line: string }> = {
  frame: { name: 'Frame and fork', line: 'You or your shop build it up' },
  rolling: { name: 'With wheels', line: 'Frame, fork, headset, hand-laced wheels' },
  complete: { name: 'Ready to ride', line: 'Everything on it, set up to your fit' },
};

export interface PriceLine {
  label: string;
  amount: number;
}

export function priceLines(rider: Rider, frame: Frame, build: Build): PriceLine[] {
  const lines: PriceLine[] = [{ label: 'Frame and fork, made to measure', amount: 2150 }];
  if (frame.tubing === 'light') lines.push({ label: 'Light tubeset', amount: 180 });
  if (frame.tubing === 'strong') lines.push({ label: 'Strong tubeset', amount: 90 });
  if (rider.purpose === 'allroad') lines.push({ label: 'Disc mounts', amount: 140 });
  if (build.lugs === 'nickel') lines.push({ label: 'Nickel-plated lugs', amount: 260 });
  if (build.level !== 'frame') {
    lines.push({
      label: rider.purpose === 'track' ? 'Track wheels and tyres' : 'Hub-gear wheels and tyres',
      amount: rider.purpose === 'track' ? 540 : 890,
    });
  }
  if (build.level === 'complete') {
    lines.push({
      label: 'Cranks, chain, bars, stem, saddle' + (rider.purpose === 'track' ? '' : ', brakes'),
      amount: rider.purpose === 'track' ? 620 : 980,
    });
  }
  return lines;
}

export const total = (lines: PriceLine[]) => lines.reduce((sum, line) => sum + line.amount, 0);

export const euro = (amount: number) =>
  new Intl.NumberFormat('en-IE', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(amount);
