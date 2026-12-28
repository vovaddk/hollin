/**
 * Rider measurements -> frame geometry.
 *
 * All lengths are millimetres, all angles degrees. Points are in the plane of
 * the frame with the bottom bracket at (0, 0), x forward and y up. The 3D
 * scene, the drawing, the numbers, the price and the enquiry all read this one
 * result.
 */

export type Purpose = 'track' | 'road' | 'allroad';

export interface Rider {
  /** Standing height, barefoot. */
  height: number;
  /** Floor to crotch, barefoot. */
  inseam: number;
  /** Shoulder bone to the middle of a closed fist. */
  arm: number;
  /** Kilograms. Chooses the tube walls, not the angles. */
  weight: number;
  /** 0 = long and low, 1 = upright. */
  posture: number;
  purpose: Purpose;
}

export interface Point {
  x: number;
  y: number;
}

export type Tubing = 'light' | 'standard' | 'strong';

export interface Frame {
  // The numbers of a geometry table.
  stack: number;
  reach: number;
  seatTube: number;
  topTube: number;
  headTube: number;
  headAngle: number;
  seatAngle: number;
  chainstay: number;
  wheelbase: number;
  bbDrop: number;
  bbHeight: number;
  forkOffset: number;
  trail: number;
  standover: number;
  standoverClearance: number;
  slope: number;
  // Fit.
  saddleHeight: number;
  barDrop: number;
  /** The drop the posture asks for. The head tube cannot always follow. */
  wantedDrop: number;
  stem: number;
  crank: number;
  barWidth: number;
  // Wheels and tubes.
  wheel: '700c' | '650b';
  rimRadius: number;
  tyre: number;
  wheelRadius: number;
  tubing: Tubing;
  frameMass: number;
  toeClearance: number;
  points: {
    bb: Point;
    seatTop: Point;
    seatJoint: Point;
    saddle: Point;
    headTop: Point;
    headBottom: Point;
    topJoint: Point;
    downJoint: Point;
    crown: Point;
    steererTop: Point;
    bar: Point;
    rearAxle: Point;
    frontAxle: Point;
  };
}

export const LIMITS = {
  height: { min: 1450, max: 2050, step: 5 },
  inseam: { min: 640, max: 1010, step: 5 },
  arm: { min: 500, max: 780, step: 5 },
  weight: { min: 40, max: 130, step: 1 },
  posture: { min: 0, max: 1, step: 0.05 },
} as const;

/** Inseam and arm that go with a height, before the rider measures them. */
export const typicalInseam = (height: number) => round(height * 0.467, 5);
export const typicalArm = (height: number) => round(height * 0.354, 5);

const PURPOSE = {
  track: {
    seatAngle: 74.5,
    headAngle: 74.5,
    chainstay: 390,
    bbDrop: 55,
    tyre: 23,
    fork: 368,
    offset: 38,
    clearance: 10,
    dropBias: 35,
  },
  road: {
    seatAngle: 73.5,
    headAngle: 73,
    chainstay: 412,
    bbDrop: 70,
    tyre: 30,
    fork: 376,
    offset: 45,
    clearance: 25,
    dropBias: 0,
  },
  allroad: {
    seatAngle: 73,
    headAngle: 71.5,
    chainstay: 432,
    bbDrop: 75,
    tyre: 42,
    fork: 398,
    offset: 50,
    clearance: 45,
    dropBias: -20,
  },
} as const;

/** Grams per metre for each tubeset: main tubes, stays. */
const DENSITY: Record<Tubing, { main: number; stay: number; fixed: number }> = {
  light: { main: 395, stay: 265, fixed: 420 },
  standard: { main: 455, stay: 300, fixed: 450 },
  strong: { main: 545, stay: 345, fixed: 480 },
};

export const TUBE_RADIUS: Record<Tubing, { down: number; top: number; seat: number }> = {
  light: { down: 14.3, top: 12.7, seat: 14.3 },
  standard: { down: 15.9, top: 14.3, seat: 14.3 },
  strong: { down: 17.5, top: 15.9, seat: 15.9 },
};

/** Below this height a 700c front wheel starts to reach the rider's toes. */
const SMALL_WHEEL_BELOW = 1620;

const HEADSET = 15;
const LOWER_HEADSET = 12;
// Shorter, and the lugs of the top and the down tube would run into each other.
const MIN_HEAD_TUBE = 102;
const MAX_HEAD_TUBE = 230;
const TOP_JOINT = 34;
const DOWN_JOINT = 30;
const MAX_SLOPE = 18;
/** Least air between the front tyre and the down tube. */
const TYRE_GAP = 8;
const MIN_STEM = 60;

const rad = (deg: number) => (deg * Math.PI) / 180;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const round = (v: number, step: number) => Math.round(v / step) * step;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * A leg longer than 53% or shorter than 41% of the height is a slip of the
 * tape, and it would put the saddle in the wrong place without a warning. The
 * sliders and a shared link obey the same limits.
 */
export function bodyLimits(height: number) {
  const share = (key: 'inseam' | 'arm', from: number, to: number) => {
    const { min, max, step } = LIMITS[key];
    return {
      min: Math.max(min, Math.ceil((height * from) / step) * step),
      max: Math.min(max, Math.floor((height * to) / step) * step),
      step,
    };
  };
  return { inseam: share('inseam', 0.41, 0.53), arm: share('arm', 0.29, 0.42) };
}

export function clampRider(rider: Rider): Rider {
  const within = (value: number, { min, max }: { min: number; max: number }) => clamp(value, min, max);
  const height = within(rider.height, LIMITS.height);
  const limits = bodyLimits(height);
  return {
    ...rider,
    height,
    inseam: within(rider.inseam, limits.inseam),
    arm: within(rider.arm, limits.arm),
    weight: within(rider.weight, LIMITS.weight),
    posture: within(rider.posture, LIMITS.posture),
  };
}

export function buildFrame(input: Rider): Frame {
  const rider = clampRider(input);
  const spec = PURPOSE[rider.purpose];
  const { seatAngle, headAngle, bbDrop, offset } = spec;
  const seat = rad(seatAngle);
  const head = rad(headAngle);

  // Wheels.
  const wheel = rider.height < SMALL_WHEEL_BELOW ? '650b' : '700c';
  const rimRadius = wheel === '700c' ? 311 : 292;
  const wheelRadius = rimRadius + spec.tyre;
  const bbHeight = wheelRadius - bbDrop;

  // Contact points: saddle from the leg, bars from the back and the arm.
  const saddleHeight = rider.inseam * 0.883;
  const crank = clamp(round(rider.inseam * 0.205, 2.5), 155, 180);
  const saddle: Point = {
    x: -saddleHeight * Math.cos(seat),
    y: saddleHeight * Math.sin(seat),
  };
  const back = rider.height * 0.82 - rider.inseam;
  const cockpit = (back + rider.arm) / 2 + 40 + (0.5 - rider.posture) * 30;
  const wantedDrop = 120 - rider.posture * 105 + spec.dropBias;

  const tubing = tubingFor(rider.weight, rider.purpose);
  const radii = TUBE_RADIUS[tubing];

  // Head tube: the fork fixes its foot, the bars its top.
  const forkRun = Math.sqrt(spec.fork ** 2 - offset ** 2);
  const crownY = bbDrop + forkRun * Math.sin(head) - offset * Math.cos(head);
  const footY = crownY + LOWER_HEADSET * Math.sin(head);
  const wantedStack = saddle.y - wantedDrop - (HEADSET + 20) * Math.sin(head);
  const headTube = clamp((wantedStack - footY) / Math.sin(head), MIN_HEAD_TUBE, MAX_HEAD_TUBE);
  const stack = footY + headTube * Math.sin(head);
  const spacers = clamp((wantedStack - stack) / Math.sin(head) + 20, 5, 45);

  const down = (from: Point, length: number): Point => ({
    x: from.x + length * Math.cos(head),
    y: from.y - length * Math.sin(head),
  });
  const front = (stem: number, longer = 0) => {
    const topTube = cockpit - stem + longer;
    const headTop: Point = { x: topTube - stack / Math.tan(seat), y: stack };
    const headBottom = down(headTop, headTube);
    const crown = down(headBottom, LOWER_HEADSET);
    const foot = down(crown, forkRun);
    const frontAxle: Point = { x: foot.x + offset * Math.sin(head), y: foot.y + offset * Math.cos(head) };
    const downJoint = down(headBottom, -DOWN_JOINT);
    // Distance from the axle to the down tube, which starts at (0, 0).
    const toTube =
      Math.abs(downJoint.x * frontAxle.y - downJoint.y * frontAxle.x) / Math.hypot(downJoint.x, downJoint.y);
    return { stem, topTube, headTop, headBottom, crown, frontAxle, downJoint, gap: toTube - wheelRadius - radii.down };
  };
  // Long legs with short arms bring the front wheel back to the down tube. The
  // hands stay where they are: the stem gets shorter and the frame longer. In the
  // rare case that the shortest stem is not enough, the frame grows further and
  // the bars move forward with it.
  let chosen = front(clamp(round(rider.height * 0.0615, 10), 80, 130));
  while (chosen.gap < TYRE_GAP && chosen.stem > MIN_STEM) chosen = front(chosen.stem - 10);
  for (let longer = 2; chosen.gap < TYRE_GAP; longer += 2) chosen = front(chosen.stem, longer);
  const { stem, topTube, headTop, headBottom, crown, frontAxle, downJoint } = chosen;
  const reach = headTop.x;
  const steererTop = down(headTop, -(HEADSET + spacers));
  const bar: Point = { x: steererTop.x + stem, y: steererTop.y };

  // Top tube: as level as the rider's legs allow.
  const topJoint = down(headTop, TOP_JOINT);
  const seatJointAt = (slope: number): Point => {
    // Intersection of the sloping top tube with the seat tube axis.
    const m = Math.tan(rad(slope));
    const t = (topJoint.y - m * topJoint.x) / (Math.sin(seat) + m * Math.cos(seat));
    return { x: -t * Math.cos(seat), y: t * Math.sin(seat) };
  };
  const standoverAt = (slope: number) => {
    const joint = seatJointAt(slope);
    return (joint.y + topJoint.y) / 2 + radii.top + bbHeight;
  };
  const shoes = 15;
  let slope = 0;
  while (slope < MAX_SLOPE && rider.inseam + shoes - standoverAt(slope) < spec.clearance) {
    slope += 0.25;
  }
  const seatJoint = seatJointAt(slope);
  const standover = standoverAt(slope);
  const seatTube = distance({ x: 0, y: 0 }, seatJoint) + 28;
  const seatTop: Point = { x: -seatTube * Math.cos(seat), y: seatTube * Math.sin(seat) };

  const chainstay = spec.chainstay + (rider.height > 1880 ? 8 : 0) - (wheel === '650b' ? 6 : 0);
  const rearAxle: Point = { x: -Math.sqrt(chainstay ** 2 - bbDrop ** 2), y: bbDrop };
  const frontCentre = distance({ x: 0, y: 0 }, frontAxle);
  // Shoe tip sits about 95 mm ahead of the pedal axle.
  const toeClearance = frontCentre - wheelRadius - crank - 95;

  const metres = {
    main:
      (distance(topJoint, seatJoint) + distance({ x: 0, y: 0 }, downJoint) + seatTube + headTube * 1.6) /
      1000,
    stay: (2 * chainstay + 2 * distance(rearAxle, seatJoint)) / 1000,
  };
  const density = DENSITY[tubing];
  const frameMass = metres.main * density.main + metres.stay * density.stay + density.fixed;

  return {
    stack,
    reach,
    seatTube,
    topTube,
    headTube,
    headAngle,
    seatAngle,
    chainstay,
    wheelbase: frontAxle.x - rearAxle.x,
    bbDrop,
    bbHeight,
    forkOffset: offset,
    trail: (wheelRadius * Math.cos(head) - offset) / Math.sin(head),
    standover,
    standoverClearance: rider.inseam + shoes - standover,
    slope,
    saddleHeight,
    barDrop: saddle.y - bar.y,
    wantedDrop,
    stem,
    crank,
    barWidth: clamp(round(rider.height * 0.236, 20), 360, 460),
    wheel,
    rimRadius,
    tyre: spec.tyre,
    wheelRadius,
    tubing,
    frameMass,
    toeClearance,
    points: {
      bb: { x: 0, y: 0 },
      seatTop,
      seatJoint,
      saddle,
      headTop,
      headBottom,
      topJoint,
      downJoint,
      crown,
      steererTop,
      bar,
      rearAxle,
      frontAxle,
    },
  };
}

export function tubingFor(weight: number, purpose: Purpose): Tubing {
  const load = weight + (purpose === 'allroad' ? 15 : purpose === 'track' ? 5 : 0);
  if (load < 68) return 'light';
  if (load < 98) return 'standard';
  return 'strong';
}

/** A made-up but typical size run, the kind a shop has on the wall. */
export const STOCK = [
  { name: '48', stack: 505, reach: 366 },
  { name: '50', stack: 522, reach: 372 },
  { name: '52', stack: 540, reach: 377 },
  { name: '54', stack: 556, reach: 382 },
  { name: '56', stack: 574, reach: 388 },
  { name: '58', stack: 594, reach: 393 },
  { name: '60', stack: 614, reach: 399 },
] as const;

export interface StockMatch {
  name: string;
  stack: number;
  reach: number;
  /** Positive when the stock frame is taller / longer than the rider's. */
  stackError: number;
  reachError: number;
}

export function nearestStock(frame: Pick<Frame, 'stack' | 'reach'>): StockMatch {
  const scored = STOCK.map((size) => ({
    ...size,
    stackError: size.stack - frame.stack,
    reachError: size.reach - frame.reach,
  }));
  return scored.reduce((best, size) =>
    Math.hypot(size.stackError, size.reachError) < Math.hypot(best.stackError, best.reachError)
      ? size
      : best,
  );
}
