import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Page not found | Hollin' };

export default function NotFound() {
  return (
    <>
      <header className="bar">
        <Link className="mark" href="/">Hollin</Link>
      </header>
      <main className="lost">
        <h1>You rode off the track</h1>
        <p>There is no page at this address. A link to a saved design starts at the front page, so copy it again from there.</p>
        <Link className="button" href="/">Back to the frame</Link>
        <div className="lines" aria-hidden="true" />
      </main>
    </>
  );
}
