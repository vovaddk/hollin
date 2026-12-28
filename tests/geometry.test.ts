import { describe, expect, it } from 'vitest';
import { bodyLimits, buildFrame, clampRider, nearestStock, TUBE_RADIUS, typicalArm, typicalInseam, type Point, type Purpose, type Rider } from '../lib/geometry';

const rider: Rider = { height: 1780, inseam: 830, arm: 630, weight: 75, posture: 0.4, purpose: 'road' };
const deg = (r: number) => (r * 180) / Math.PI;
const purposes: Purpose[] = ['track', 'road', 'allroad'];

/** Every purpose and height with the shortest, usual and longest leg and arm the sliders allow. */
function* riders(): Generator<Rider> {
  for (const purpose of purposes)
    for (let height = 1450; height <= 2050; height += 25) {
      const { inseam, arm } = bodyLimits(height);
      for (const leg of [inseam.min, typicalInseam(height), inseam.max])
        for (const reach of [arm.min, typicalArm(height), arm.max])
          for (const posture of [0, 0.5, 1]) yield { height, inseam: leg, arm: reach, weight: 75, posture, purpose };
    }
}

describe('buildFrame', () => {
  it('gives an average rider an ordinary road frame', () => {
    const f = buildFrame(rider);
    expect(f.stack).toBeGreaterThan(540);
    expect(f.stack).toBeLessThan(620);
    expect(f.reach).toBeGreaterThan(370);
    expect(f.reach).toBeLessThan(410);
    expect(f.trail).toBeGreaterThan(50);
    expect(f.trail).toBeLessThan(70);
    expect(f.wheel).toBe('700c');
  });

  it('draws the angles and lengths it reports', () => {
    for (const r of riders()) {
      const f = buildFrame(r);
      const p = f.points;
      expect(deg(Math.atan2(p.seatTop.y, -p.seatTop.x))).toBeCloseTo(f.seatAngle, 6);
      expect(deg(Math.atan2(p.headTop.y - p.headBottom.y, p.headBottom.x - p.headTop.x))).toBeCloseTo(f.headAngle, 6);
      expect(Math.hypot(p.rearAxle.x, p.rearAxle.y)).toBeCloseTo(f.chainstay, 6);
      expect(p.frontAxle.y).toBeCloseTo(p.rearAxle.y, 6);
      expect(p.frontAxle.x - p.rearAxle.x).toBeCloseTo(f.wheelbase, 6);
      // The top tube joint lies on the seat tube and the tube has the slope it claims.
      expect(deg(Math.atan2(p.seatJoint.y, -p.seatJoint.x))).toBeCloseTo(f.seatAngle, 6);
      expect(deg(Math.atan2(p.topJoint.y - p.seatJoint.y, p.topJoint.x - p.seatJoint.x))).toBeCloseTo(f.slope, 6);
    }
  });

  it('stays buildable for every body in range', () => {
    for (const r of riders()) {
      const f = buildFrame(r);
      const where = JSON.stringify(r);
      expect(f.headTube, where).toBeGreaterThanOrEqual(102);
      expect(f.headTube, where).toBeLessThanOrEqual(230);
      expect(f.seatTube, where).toBeGreaterThan(300);
      expect(f.saddleHeight - f.seatTube, `${where} seatpost`).toBeGreaterThan(60);
      expect(f.points.seatJoint.y, where).toBeLessThanOrEqual(f.points.topJoint.y + 1e-6);
      expect(f.points.frontAxle.x - f.wheelRadius, `${where} wheel hits the down tube`).toBeGreaterThan(60);
      expect(f.chainstay - f.wheelRadius, where).toBeGreaterThan(30);
    }
  });

  it('keeps the tyres away from the frame', () => {
    /** Shortest distance from a point to the line through a and b. */
    const gap = (q: Point, a: Point, b: Point) =>
      Math.abs((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x)) / Math.hypot(b.x - a.x, b.y - a.y);
    for (const r of riders())
      for (const weight of [40, 75, 130]) {
        const f = buildFrame({ ...r, weight });
        const p = f.points;
        const where = JSON.stringify({ ...r, weight });
        const tube = TUBE_RADIUS[f.tubing];
        expect(gap(p.rearAxle, p.bb, p.seatTop) - f.wheelRadius - tube.seat, `${where} seat tube`).toBeGreaterThan(5);
        expect(gap(p.frontAxle, p.bb, p.downJoint) - f.wheelRadius - tube.down, `${where} down tube`).toBeGreaterThanOrEqual(8);
        expect(Math.hypot(p.crown.x - p.frontAxle.x, p.crown.y - p.frontAxle.y) - f.wheelRadius, `${where} crown`).toBeGreaterThan(18);
        // The top and the down tube need room for two lugs on the head tube.
        expect(Math.hypot(p.topJoint.x - p.downJoint.x, p.topJoint.y - p.downJoint.y), `${where} head`).toBeGreaterThan(tube.top + tube.down + 3);
      }
  });

  it('makes the frame longer, not the reach to the bars, when the wheel comes close', () => {
    const tight: Rider = { height: 1625, inseam: 820, arm: 520, weight: 75, posture: 0.5, purpose: 'road' };
    const f = buildFrame(tight);
    expect(f.stem).toBeLessThan(100);
    expect(f.stem + f.topTube).toBeCloseTo((tight.height * 0.82 - tight.inseam + tight.arm) / 2 + 40, 6);
  });

  it('lowers the top tube until the rider can stand over it', () => {
    expect(buildFrame(rider).standoverClearance).toBeGreaterThanOrEqual(25);
    const short = buildFrame({ ...rider, inseam: 760 });
    expect(short.slope).toBeGreaterThan(buildFrame(rider).slope);
  });

  it('moves the right numbers when the body changes', () => {
    const base = buildFrame(rider);
    expect(buildFrame({ ...rider, arm: 660 }).reach - base.reach).toBeCloseTo(15, 6);
    expect(buildFrame({ ...rider, posture: 0.8 }).stack).toBeGreaterThan(base.stack);
    expect(buildFrame({ ...rider, inseam: 850 }).saddleHeight - base.saddleHeight).toBeCloseTo(17.66, 2);
    expect(buildFrame({ ...rider, weight: 110 }).tubing).toBe('strong');
    expect(buildFrame({ ...rider, weight: 110 }).frameMass).toBeGreaterThan(base.frameMass);
    expect(buildFrame({ ...rider, height: 1560 }).wheel).toBe('650b');
  });
});

describe('clampRider', () => {
  it('keeps legs and arms in proportion to the height', () => {
    const r = clampRider({ ...rider, height: 1500, inseam: 1000, arm: 780 });
    expect(r.inseam).toBe(795);
    expect(r.arm).toBe(630);
  });
});

describe('bodyLimits', () => {
  it('puts both ends on a step of the slider', () => {
    for (let height = 1450; height <= 2050; height += 5)
      for (const { min, max, step } of Object.values(bodyLimits(height))) {
        expect(min % step).toBe(0);
        expect(max % step).toBe(0);
        expect(max).toBeGreaterThan(min + 100);
      }
  });
});

describe('nearestStock', () => {
  it('reports how far the nearest shop size is off', () => {
    const match = nearestStock({ stack: 580, reach: 380 });
    expect(match).toMatchObject({ name: '56', stackError: -6, reachError: 8 });
  });
});
