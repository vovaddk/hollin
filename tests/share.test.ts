import { describe, expect, it } from 'vitest';
import { buildFrame, typicalInseam } from '../lib/geometry';
import { euro, priceLines, total } from '../lib/build';
import { DEFAULT_DESIGN, fromQuery, measuredIn, toQuery, type Design } from '../lib/share';

const design: Design = {
  rider: { height: 1655, inseam: 775, arm: 580, weight: 58, posture: 0.65, purpose: 'allroad' },
  build: { paint: 9, lugs: 'painted', level: 'rolling' },
};

describe('share link', () => {
  it('brings back the same design', () => {
    expect(fromQuery(toQuery(design))).toEqual(design);
    expect(fromQuery(toQuery(DEFAULT_DESIGN))).toEqual(DEFAULT_DESIGN);
  });

  it('survives an empty or damaged link', () => {
    expect(fromQuery('')).toEqual(DEFAULT_DESIGN);
    expect(fromQuery('h=&i=abc&c=77&for=unicycle&l=<script>&b=')).toEqual(DEFAULT_DESIGN);
    const huge = fromQuery('h=99999&i=-4&w=Infinity');
    expect(huge.rider.height).toBe(2050);
    expect(huge.rider.inseam).toBeGreaterThanOrEqual(840);
    expect(huge.rider.weight).toBe(DEFAULT_DESIGN.rider.weight);
  });
});

describe('leg and arm nobody measured', () => {
  it('stay out of the link and follow the height', () => {
    const query = toQuery(design, { inseam: false, arm: true });
    expect(new URLSearchParams(query).has('i')).toBe(false);
    expect(measuredIn(query)).toEqual({ inseam: false, arm: true });
    expect(fromQuery(query).rider).toMatchObject({ height: 1655, inseam: typicalInseam(1655), arm: 580 });
  });

  it('are not taken for measured because of an unrelated or damaged value', () => {
    expect(measuredIn('?utm_source=x')).toEqual({ inseam: false, arm: false });
    expect(measuredIn('i=abc&a=')).toEqual({ inseam: false, arm: false });
    expect(measuredIn(toQuery(design))).toEqual({ inseam: true, arm: true });
  });
});

describe('share link and sliders', () => {
  it('rounds to a value the slider can stand on', () => {
    const { rider } = fromQuery('h=1777.3&i=831&a=628&w=75.4&p=41');
    expect(rider).toMatchObject({ height: 1775, inseam: 830, arm: 630, weight: 75, posture: 0.4 });
  });
});

describe('price', () => {
  const price = (d: Design) => total(priceLines(d.rider, buildFrame(d.rider), d.build));

  it('adds up what is listed', () => {
    expect(price(DEFAULT_DESIGN)).toBe(2150 + 260 + 890 + 980);
    expect(euro(4280)).toBe('€4,280');
  });

  it('never costs less with more on it', () => {
    const at = (level: Design['build']['level']) => price({ ...design, build: { ...design.build, level } });
    expect(at('frame')).toBeLessThan(at('rolling'));
    expect(at('rolling')).toBeLessThan(at('complete'));
  });
});
