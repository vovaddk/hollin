'use client';

import { nearestStock } from '@/lib/geometry';
import { useDesign } from './design';
import { FrameDrawing } from './FrameDrawing';

const mm = (value: number) => `${Math.round(value)} mm`;

export function Numbers() {
  const { frame } = useDesign();
  const stock = nearestStock(frame);
  const off = (value: number, more: string, less: string) =>
    Math.abs(value) < 2 ? null : `${Math.round(Math.abs(value))}\u00a0mm too ${value > 0 ? more : less}`;
  const errors = [off(stock.reachError, 'long', 'short'), off(stock.stackError, 'tall', 'low')].filter(Boolean);
  const spare = Math.round(frame.standoverClearance);
  const toes = 'A toe can brush the tyre in a very tight, slow turn';
  const wheelNote =
    frame.toeClearance < 0
      ? `${frame.wheel === '650b' ? 'Smaller, so your toes stay further from the tyre' : 'Full size'}. ${toes}`
      : frame.wheel === '650b'
        ? 'Smaller, so your toes clear the tyre'
        : 'Full size, your toes clear the tyre';
  // The head tube has a shortest and a longest useful length.
  const missed = frame.barDrop - frame.wantedDrop;
  const barNote =
    Math.abs(missed) < 5
      ? 'Set by the posture you choose'
      : `As ${missed < 0 ? 'low' : 'high'} as this frame allows. Your posture asks for ${Math.round(Math.abs(missed))} mm ${missed < 0 ? 'lower' : 'higher'}`;
  const standNote = 'As low as these wheels allow. Lean the bike when you stop';
  const cautions = [
    Math.abs(missed) >= 5 && `Bars: ${barNote}.`,
    spare < 0 && `Stand-over: ${standNote}.`,
    frame.toeClearance < 0 && `Wheels: ${toes}.`,
  ].filter((text) => text !== false);
  const rows: [string, string, string][] = [
    ['Stack', mm(frame.stack), 'Crank axle to the top of the head tube, straight up'],
    ['Reach', mm(frame.reach), 'The same two points, straight forward'],
    ['Seat angle', `${frame.seatAngle.toFixed(1)}°`, 'Where your knee sits over the pedal'],
    ['Head angle', `${frame.headAngle.toFixed(1)}°`, 'How quickly it steers'],
    ['Trail', mm(frame.trail), 'How firmly it holds a line'],
    ['Wheelbase', mm(frame.wheelbase), 'Axle to axle'],
    spare >= 0
      ? ['Stand-over', `${mm(frame.standover)}, ${spare} spare`, 'Room when you stop, in shoes']
      : ['Stand-over', `${mm(frame.standover)}, ${-spare} too high`, standNote],
    ['Saddle height', mm(frame.saddleHeight), 'Crank axle to the top of the saddle'],
    ['Bars', `${Math.round(Math.abs(frame.barDrop))} mm ${frame.barDrop < 0 ? 'above' : 'below'} saddle`, barNote],
    ['Stem and cranks', `${frame.stem} and ${frame.crank} mm`, 'Sized with the frame, not left over'],
    ['Wheels', frame.wheel === '650b' ? '650b' : '700c', wheelNote],
  ];
  return (
    <section className="numbers" id="numbers" aria-labelledby="numbers-title">
      <div className="lines" aria-hidden="true" />
      <div className="numbers-head">
        <h2 id="numbers-title">
          The nearest shop size is {stock.name}.{' '}
          {errors.length ? `It is ${errors.join(' and ')} for you.` : 'It fits you, and we will tell you so.'}
        </h2>
        <p>
          {errors.length
            ? 'A shop closes that gap with spacers and a different stem. We close it with the frame.'
            : 'If a stock frame is right, buy it and ride. Come to us for the steel, the lugs and the paint.'}
        </p>
      </div>
      <figure>
        <FrameDrawing
          frame={frame}
          stock={stock}
          dimensions
          title={`Your frame, stack ${Math.round(frame.stack)} and reach ${Math.round(frame.reach)} millimetres, over a size ${stock.name} shop frame, stack ${stock.stack} and reach ${stock.reach}.`}
        />
        <figcaption>
          <span className="key">Yours, stack {Math.round(frame.stack)}, reach {Math.round(frame.reach)}</span>
          <span className="key key-stock">Shop size {stock.name}, stack {stock.stack}, reach {stock.reach}</span>
        </figcaption>
      </figure>
      <table>
        <caption className="visually-hidden">Geometry of your frame</caption>
        <tbody>
          {rows.map(([name, value, note]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td className="value">{value}</td>
              <td className="note">{note}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {/* Phones have no room for the notes column, so they get the warnings here. */}
      {cautions.length > 0 && (
        <ul className="cautions">
          {cautions.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      )}
      <p className="small">
        This is an estimate from five measurements. We check every number at the fitting before any
        steel is cut. The shop sizes are a typical run made up for this demo.
      </p>
    </section>
  );
}
