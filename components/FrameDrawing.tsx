import type { Level } from '@/lib/build';
import type { Frame, StockMatch } from '@/lib/geometry';

/**
 * Side drawing of the frame in plain SVG, from the same points as the 3D scene.
 * Used in the numbers section and wherever WebGL is missing.
 */
export function FrameDrawing({ frame, stock, dimensions = false, level = 'complete', title }: { frame: Frame; stock?: StockMatch; dimensions?: boolean; level?: Level; title: string }) {
  const p = frame.points;
  const r = frame.wheelRadius;
  const left = p.rearAxle.x - r - 30;
  const right = p.frontAxle.x + r + 30;
  const top = Math.max(p.bar.y, p.saddle.y) + 60;
  const bottom = -frame.bbHeight - 30;
  const y = (value: number) => -value;
  const d = (...points: { x: number; y: number }[]) =>
    points.map((q, i) => `${i ? 'L' : 'M'}${q.x.toFixed(1)} ${y(q.y).toFixed(1)}`).join(' ');

  // The shop frame: same angles, its own stack and reach.
  const ghost = stock && {
    headTop: { x: stock.reach, y: stock.stack },
    headBottom: {
      x: stock.reach + (p.headBottom.x - p.headTop.x) * ((stock.stack - p.headBottom.y) / (p.headTop.y - p.headBottom.y)),
      y: p.headBottom.y,
    },
  };

  const fork = [p.frontAxle.x - p.crown.x, p.frontAxle.y - p.crown.y] as const;
  const tubes: [path: string, width: number][] = [
    [d(p.bb, p.seatTop), 28],
    [d(p.seatJoint, p.topJoint), 28],
    [d(p.bb, p.downJoint), 32],
    [d(p.headTop, p.headBottom), 36],
    [d(p.bb, p.rearAxle), 18],
    [d(p.seatJoint, p.rearAxle), 13],
    [`M${p.crown.x} ${y(p.crown.y)} Q${p.crown.x + fork[0] * 0.45} ${y(p.crown.y + fork[1] * 0.78)} ${p.frontAxle.x} ${y(p.frontAxle.y)}`, 20],
  ];

  return (
    <svg className="drawing" viewBox={`${left} ${-top} ${right - left} ${top - bottom}`} role="img" aria-label={title}>
      {level !== 'frame' && <g className="drawing-wheels">
        {[p.rearAxle, p.frontAxle].map((axle, i) => (
          <g key={i}>
            <circle cx={axle.x} cy={y(axle.y)} r={r - frame.tyre / 2} strokeWidth={frame.tyre} />
            <circle cx={axle.x} cy={y(axle.y)} r={8} className="drawing-axle" />
          </g>
        ))}
      </g>}
      <line className="drawing-ground" x1={left} x2={right} y1={frame.bbHeight} y2={frame.bbHeight} />
      {/* Some paints are close to the colour of the track, so every tube has a dark edge. */}
      <g className="drawing-edge">
        {tubes.map(([path, width]) => (
          <path key={path} d={path} strokeWidth={width + 14} />
        ))}
      </g>
      <g className="drawing-frame">
        {tubes.map(([path, width]) => (
          <path key={path} d={path} strokeWidth={width} />
        ))}
      </g>
      {level === 'complete' && <g className="drawing-parts">
        <path d={d(p.seatTop, p.saddle)} />
        <path d={`M${p.saddle.x - 130} ${y(p.saddle.y + 6)} L${p.saddle.x + 145} ${y(p.saddle.y)}`} strokeWidth={18} />
        <path d={d(p.headTop, p.steererTop, p.bar)} />
        <path d={`M${p.bar.x} ${y(p.bar.y)} h70 q34 4 30 50 q-6 66 -70 70 h-40`} />
      </g>}
      {ghost && (
        <g className="drawing-stock">
          <path d={d(ghost.headTop, ghost.headBottom)} />
          <path d={d({ x: ghost.headTop.x + 9, y: ghost.headTop.y - 32 }, { x: p.seatJoint.x, y: p.seatJoint.y + (stock.stack - frame.stack) * 0.8 })} />
          <path d={d(p.bb, { x: ghost.headBottom.x - 9, y: ghost.headBottom.y + 30 })} />
        </g>
      )}
      {dimensions && (
        <g className="drawing-dims">
          <path d={`M${p.headTop.x} 0 V${y(p.headTop.y)} M0 ${y(p.headTop.y)} H${p.headTop.x} M0 0 V${y(p.headTop.y)}`} />
          <text x={p.headTop.x - 14} y={-140} textAnchor="end">stack {Math.round(frame.stack)}</text>
          <text x={p.headTop.x / 2} y={y(p.headTop.y) - 18} textAnchor="middle">reach {Math.round(frame.reach)}</text>
        </g>
      )}
    </svg>
  );
}

