'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import { euro, PAINTS, PURPOSES, postureName, type PaintId } from '@/lib/build';
import { bodyLimits, LIMITS, type Purpose } from '@/lib/geometry';
import { chapterAt, type Area } from '@/lib/view';
import { useDesign } from './design';
import { FrameDrawing } from './FrameDrawing';
import { clampTurn, motion, turnLimits } from './scene/motion';

const Scene = dynamic(() => import('./scene/Scene'), { ssr: false });

type Mode = 'waiting' | '3d' | 'flat';

function hasWebGL() {
  try {
    const context = document.createElement('canvas').getContext('webgl2');
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(context);
  } catch {
    return false;
  }
}

const HEADER = 60;

/** Measures which part of the stage no text or panel covers, per chapter. */
function freeAreas(stage: HTMLElement): Area[] {
  const view = stage.querySelector('.stage-view')!.getBoundingClientRect();
  const chapters = [...stage.querySelectorAll<HTMLElement>('[data-chapter]')];
  if (!chaptersCover(stage)) {
    // Above or beside the text: the whole stage is free. The first chapter
    // leaves room for the labels, all of them for the two turn buttons.
    const side = Math.min(24, view.width * 0.04);
    return chapters.map((_, i) => ({ left: side, top: i ? 16 : 34, right: view.width - side, bottom: view.height - 52 }));
  }
  const pad = parseFloat(getComputedStyle(chapters[0]!).paddingLeft);
  const panel = stage.querySelector<HTMLElement>('.fit')!.offsetHeight;
  return chapters.map((chapter, i) => {
    // The text itself, not its box: a balanced heading is much narrower.
    const text = document.createRange();
    text.selectNodeContents(chapter.firstElementChild!);
    const right = i === 0 ? text.getBoundingClientRect().right : chapter.firstElementChild!.getBoundingClientRect().right;
    return {
      left: right - view.left + (i === 0 ? 20 : 40),
      top: HEADER + (i === 0 ? 20 : 36),
      right: view.width - pad,
      bottom: view.height - (i === 0 ? panel + 16 : 36),
    };
  });
}

/** On a wide screen the text lies over the stage; otherwise it is above or beside it. */
const chaptersCover = (stage: HTMLElement) => getComputedStyle(stage).getPropertyValue('--layout').trim() === 'over';

function useStageMotion(stage: React.RefObject<HTMLElement | null>, invalidate: React.RefObject<() => void>, onChapter: () => void) {
  useEffect(() => {
    const node = stage.current;
    if (!node) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    const view = node.querySelector<HTMLElement>('.stage-view')!;
    const chapters = [...node.querySelectorAll<HTMLElement>('[data-chapter]')];
    let cover = true;

    const scroll = () => {
      const boxes = chapters.map((chapter) => chapter.getBoundingClientRect());
      const stageBox = view.getBoundingClientRect();
      // The text is read in what the stage leaves free, so that is where the
      // line is that a chapter has to reach.
      const above = !cover && stageBox.right > boxes[0]!.left + 1;
      const top = above ? stageBox.bottom : cover ? 0 : HEADER;
      const position = chapterAt((top + innerHeight) / 2, boxes, cover ? 0 : (innerHeight - top) * 0.25);
      motion.chapter = still.matches ? Math.round(position) : position;
      // Apart in chapter 1, back together by chapter 2.
      motion.explode = Math.min(1, Math.max(0, 1.25 - Math.abs(motion.chapter - 1) * 1.7));
      motion.strip = Math.min(1, Math.max(0, Math.min(motion.chapter * 1.7 - 0.45, (2.75 - motion.chapter) * 2.2)));
      const now = String(Math.round(motion.chapter));
      if (view.dataset.now !== now) {
        view.dataset.now = now;
        onChapter();
      }
      invalidate.current();
    };
    const measure = () => {
      cover = chaptersCover(node);
      motion.free = freeAreas(node);
      // The flat drawing stands where the 3D bike will.
      const [first] = motion.free;
      const box = view.getBoundingClientRect();
      if (first) {
        view.dataset.placed = '';
        view.style.setProperty('--free', `${first.top}px ${box.width - first.right}px ${box.height - first.bottom}px ${first.left}px`);
      }
      scroll();
    };

    measure();
    const resized = new ResizeObserver(measure);
    for (const part of [view, ...node.querySelectorAll('.hero-copy, .fit, .board')]) resized.observe(part);
    void document.fonts.ready.then(measure);
    addEventListener('scroll', scroll, { passive: true });
    still.addEventListener('change', scroll);
    return () => {
      resized.disconnect();
      removeEventListener('scroll', scroll);
      still.removeEventListener('change', scroll);
    };
  }, [stage, invalidate, onChapter]);
}

/** True while the element is on screen or close to it. */
function useNearby(target: React.RefObject<HTMLElement | null>) {
  const [nearby, setNearby] = useState(true);
  useEffect(() => {
    if (!target.current) return;
    const observer = new IntersectionObserver(([entry]) => setNearby(entry!.isIntersecting), { rootMargin: '200px' });
    observer.observe(target.current);
    return () => observer.disconnect();
  }, [target]);
  return nearby;
}

/** Three.js is large, so it waits until the page has painted and settled. */
function whenIdle(run: () => void) {
  if ('requestIdleCallback' in window) {
    const id = requestIdleCallback(run, { timeout: 1500 });
    return () => cancelIdleCallback(id);
  }
  const id = setTimeout(run, 300);
  return () => clearTimeout(id);
}

export function Stage() {
  const { frame, build } = useDesign();
  const [mode, setMode] = useState<Mode>('waiting');
  const [still, setStill] = useState(false);
  const [shown, setShown] = useState(false);
  /** How often the graphics context was lost. After three times we stay flat. */
  const [losses, setLosses] = useState(0);
  const [edge, setEdge] = useState<'left' | 'right' | null>(null);
  const stage = useRef<HTMLElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const invalidate = useRef<() => void>(() => {});
  const nearby = useNearby(stage);
  // Each chapter looks from its own side, so each has its own ends of the turn.
  const markEdge = useCallback(() => {
    const [yaw, { left, right }] = [clampTurn(motion.yaw), turnLimits()];
    setEdge(yaw === left ? 'left' : yaw === right ? 'right' : null);
  }, []);
  useStageMotion(stage, invalidate, markEdge);

  useEffect(() => {
    const query = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setStill(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (losses > 2) return;
    if (losses === 0) return whenIdle(() => setMode(hasWebGL() ? '3d' : 'flat'));
    const timer = setTimeout(() => setMode(hasWebGL() ? '3d' : 'flat'), 1500);
    return () => clearTimeout(timer);
  }, [losses]);

  const ready = useCallback((fn: () => void) => {
    invalidate.current = fn;
    setShown(true);
  }, []);
  const lost = useCallback(() => {
    invalidate.current = () => {};
    setShown(false);
    setMode('flat');
    setLosses((count) => count + 1);
  }, []);

  const drag = useRef<{ x: number; yaw: number } | null>(null);
  const turnTo = (yaw: number) => {
    motion.yaw = clampTurn(yaw);
    markEdge();
    invalidate.current();
  };

  return (
    <section className="stage" ref={stage} aria-label="Fit and frame">
      <div
        className="stage-view"
        data-mode={mode}
        data-shown={shown || undefined}
        style={{ '--paint': PAINTS.find((item) => item.id === build.paint)?.hex } as React.CSSProperties}
        onPointerDown={(event) => {
          if (mode !== '3d' || event.button !== 0 || (event.target as Element).closest('button')) return;
          drag.current = { x: event.clientX, yaw: clampTurn(motion.yaw) };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (drag.current) turnTo(drag.current.yaw - (event.clientX - drag.current.x) * 0.006);
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <div className="stage-flat">
          <FrameDrawing frame={frame} level={build.level} title="Side view of your bicycle" />
        </div>
        {mode === '3d' && (
          <div className="stage-canvas">
            <Scene svg={svg} still={still} active={nearby} onReady={ready} onLost={lost} />
          </div>
        )}
        {mode === '3d' && (
          <svg className="stage-dims" ref={svg} aria-hidden="true">
            {(
              [
                ['stack', `stack ${Math.round(frame.stack)}`],
                ['reach', `reach ${Math.round(frame.reach)}`],
                ['saddle', `saddle ${Math.round(frame.saddleHeight)}`],
              ] as const
            ).map(([name, label]) => (
              <g key={name} data-line={name}>
                <line />
                <g>
                  <rect />
                  <text textAnchor="middle" dominantBaseline="central">
                    {label}
                  </text>
                </g>
              </g>
            ))}
          </svg>
        )}
        {mode === '3d' && (
          <div className="stage-turn">
            <button type="button" onClick={() => turnTo(clampTurn(motion.yaw) - 0.6)} aria-disabled={edge === 'left' || undefined} aria-label="Turn the bike left">
              <Arrow />
            </button>
            <button type="button" onClick={() => turnTo(clampTurn(motion.yaw) + 0.6)} aria-disabled={edge === 'right' || undefined} aria-label="Turn the bike right">
              <Arrow flip />
            </button>
          </div>
        )}
      </div>

      <div className="chapters">
        <div className="chapter chapter-fit" data-chapter id="fit">
          <div className="hero-copy">
            <h1>Your body draws the frame</h1>
            <p>
              Hollin builds steel bicycles for one person at a time. Move a slider: the frame on the
              track is calculated again from your legs, back and arms.
            </p>
          </div>
          <FitPanel />
        </div>
        <div className="chapter" data-chapter>
          <Tubes />
        </div>
        <div className="chapter" data-chapter>
          <Lugs />
        </div>
        <div className="chapter" data-chapter id="colour">
          <Colours />
        </div>
      </div>
    </section>
  );
}

function Arrow({ flip }: { flip?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" style={flip ? { transform: 'scaleX(-1)' } : undefined}>
      <path d="M9 5 4 10l5 5M4.5 10H14a6 6 0 0 1 0 12h-2" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" transform="translate(0 -1.5)" />
    </svg>
  );
}

function Slider({ name, label, value, min, max, step, shown, onChange }: { name: string; label: string; value: number; min: number; max: number; step: number; shown: string; onChange: (value: number) => void }) {
  const share = ((value - min) / (max - min)) * 100;
  return (
    <div className="slider">
      <label htmlFor={name}>{label}</label>
      <output htmlFor={name} aria-live="off">{shown}</output>
      <input
        id={name}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={shown}
        style={{ '--share': `${share}%` } as React.CSSProperties}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

/** The text once it has stopped changing, so a screen reader hears one result per move. */
function useSettled(text: string) {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), 600);
    return () => clearTimeout(timer);
  }, [text]);
  return settled;
}

const cm = (mm: number) => `${(mm / 10).toFixed(mm % 10 ? 1 : 0)} cm`;

function FitPanel() {
  const { rider, frame, price, setRider } = useDesign();
  const h = rider.height;
  const limits = bodyLimits(h);
  const result = useSettled(
    `Stack ${Math.round(frame.stack)}, reach ${Math.round(frame.reach)}, saddle height ${Math.round(frame.saddleHeight)} millimetres.`,
  );
  return (
    <form className="fit" aria-label="Your measurements" onSubmit={(event) => event.preventDefault()}>
      <fieldset className="purposes">
        <legend>What it is for</legend>
        {(Object.keys(PURPOSES) as Purpose[]).map((key) => (
          <label key={key}>
            <input type="radio" name="purpose" value={key} checked={rider.purpose === key} onChange={() => setRider({ purpose: key })} />
            <span>{PURPOSES[key].name}</span>
          </label>
        ))}
      </fieldset>
      <Slider name="height" label="Height" {...LIMITS.height} value={h} shown={cm(h)} onChange={(height) => setRider({ height })} />
      <Slider name="inseam" label="Inside leg" {...limits.inseam} value={rider.inseam} shown={cm(rider.inseam)} onChange={(inseam) => setRider({ inseam })} />
      <Slider name="arm" label="Arm to fist" {...limits.arm} value={rider.arm} shown={cm(rider.arm)} onChange={(arm) => setRider({ arm })} />
      <Slider name="weight" label="Weight" {...LIMITS.weight} value={rider.weight} shown={`${rider.weight} kg`} onChange={(weight) => setRider({ weight })} />
      <Slider
        name="posture"
        label="Posture"
        {...LIMITS.posture}
        value={rider.posture}
        shown={postureName(rider.posture)}
        onChange={(posture) => setRider({ posture })}
      />
      <a className="button" href="#enquiry">
        Request this frame <span>{euro(price.total)}</span>
      </a>
      <p className="visually-hidden" aria-live="polite">
        {result}
      </p>
    </form>
  );
}

function Tubes() {
  const { frame, rider } = useDesign();
  const stay = frame.chainstay;
  const p = frame.points;
  const length = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.round(Math.hypot(a.x - b.x, a.y - b.y));
  const rows: [string, number][] = [
    ['Seat tube, full length', Math.round(frame.seatTube)],
    ['Top tube', length(p.seatJoint, p.topJoint)],
    ['Down tube', length(p.bb, p.downJoint)],
    ['Head tube, full length', Math.round(frame.headTube)],
    ['Chainstays, two', Math.round(stay)],
    ['Seatstays, two', length(p.seatJoint, p.rearAxle)],
  ];
  return (
    <article className="board">
      <h2>Eight tubes, cut for you</h2>
      <p>
        {frame.tubing === 'light' && `At ${rider.weight} kg you get our thinnest walls. A stiffer frame would only shake you.`}
        {frame.tubing === 'standard' && `At ${rider.weight} kg you get our middle tubeset: thick at the joints, thin between them.`}
        {frame.tubing === 'strong' && `At ${rider.weight} kg you get larger tubes with thicker walls, so the frame tracks straight under you.`}{' '}
        The finished frame weighs about {(frame.frameMass / 1000).toFixed(1)} kg.
      </p>
      <table>
        <caption>Cut list, centre to centre</caption>
        <tbody>
          {rows.map(([name, value]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>{value} mm</td>
            </tr>
          ))}
        </tbody>
      </table>
    </article>
  );
}

function Lugs() {
  const { build, setBuild } = useDesign();
  return (
    <article className="board">
      <h2>Lugs, filed to a point</h2>
      <p>
        A lug is the sleeve that holds two tubes while brass flows between them. We file each one
        thin at the edge, so the load runs out gradually and the joint stays easy to repair in forty
        years.
      </p>
      <fieldset className="choices">
        <legend>Lug finish</legend>
        {(
          [
            ['nickel', 'Nickel-plated', 'Bright against the paint, + €260'],
            ['painted', 'Painted', 'Same colour as the tubes'],
          ] as const
        ).map(([value, name, line]) => (
          <label key={value}>
            <input type="radio" name="lugs" value={value} checked={build.lugs === value} onChange={() => setBuild({ lugs: value })} />
            <span>
              <b>{name}</b> {line}
            </span>
          </label>
        ))}
      </fieldset>
    </article>
  );
}

function Colours() {
  const { build, setBuild } = useDesign();
  const paint = PAINTS.find((item) => item.id === build.paint);
  return (
    <article className="board">
      <h2>Nine colours, nine numbers</h2>
      <p>
        In keirin, the Japanese track race, a rider’s number fixes the colour. Three is always red,
        five is always yellow. We kept the order.
      </p>
      <fieldset className="caps">
        <legend>
          Paint: <b>{paint?.name}</b>
        </legend>
        <div>
          {PAINTS.map((item) => (
            <label key={item.id} style={{ '--cap': item.hex, '--ink': item.ink } as React.CSSProperties}>
              <input type="radio" name="paint" value={item.id} checked={build.paint === item.id} onChange={() => setBuild({ paint: item.id as PaintId })} />
              <span aria-hidden="true">{item.id}</span>
              <span className="visually-hidden">
                {item.id}, {item.name}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </article>
  );
}
