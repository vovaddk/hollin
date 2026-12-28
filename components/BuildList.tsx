'use client';

import { useEffect, useState } from 'react';
import { euro, LEVELS, type Level } from '@/lib/build';
import { useDesign } from './design';

export function BuildList() {
  const { rider, build, price, setBuild, link } = useDesign();
  const [copied, setCopied] = useState<'idle' | 'done' | 'failed'>('idle');
  const [address, setAddress] = useState('');

  // A copied link is old news once the design has changed.
  useEffect(() => setCopied('idle'), [rider, build]);

  const copy = async () => {
    const url = link();
    setAddress(url);
    try {
      await navigator.clipboard.writeText(url);
      setCopied('done');
    } catch {
      setCopied('failed');
    }
  };

  return (
    <section className="build" id="build" aria-labelledby="build-title">
      <div className="build-choice">
        <h2 id="build-title">How much of it shall we build?</h2>
        <fieldset>
          <legend className="visually-hidden">Build level</legend>
          {(Object.keys(LEVELS) as Level[]).map((key) => (
            <label key={key}>
              <input type="radio" name="level" value={key} checked={build.level === key} onChange={() => setBuild({ level: key })} />
              <span>
                <b>{LEVELS[key].name}</b>
                {LEVELS[key].line}
              </span>
            </label>
          ))}
        </fieldset>
      </div>
      <div className="receipt">
        <table>
          <caption>What you would pay</caption>
          <tbody>
            {price.lines.map((line) => (
              <tr key={line.label}>
                <th scope="row">{line.label}</th>
                <td>{euro(line.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Total, tax included</th>
              <td aria-live="polite">{euro(price.total)}</td>
            </tr>
          </tfoot>
        </table>
        <div className="receipt-actions">
          <a className="button" href="#enquiry">Request this frame</a>
          <button type="button" className="button button-plain" onClick={copy}>
            Copy link to this design
          </button>
        </div>
        <p role="status">
          {copied === 'done' && 'Link copied. It opens the same measurements, colour and build.'}
          {copied === 'failed' && (
            <>
              Your browser blocked copying. Here is the link: <a href={address}>{address}</a>
            </>
          )}
        </p>
      </div>
    </section>
  );
}
