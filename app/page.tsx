import { BuildList } from '@/components/BuildList';
import { DesignProvider } from '@/components/design';
import { Enquiry } from '@/components/Enquiry';
import { Numbers } from '@/components/Numbers';
import { Stage } from '@/components/Stage';

const WEEKS = [
  { from: 1, to: 1, name: 'Fitting', text: 'Two hours on a measuring bike, or a video call with a friend and a tape.' },
  { from: 2, to: 2, name: 'Drawing', text: 'You get every number on one page. Nothing is cut until you sign it.' },
  { from: 3, to: 5, name: 'Mitring', text: 'Tube ends are filed until light no longer shows through the joint.' },
  { from: 6, to: 8, name: 'Brazing', text: 'Brass into the lugs, then filing and checking on the flat table.' },
  { from: 9, to: 10, name: 'Paint', text: 'Nickel first, then colour, then three clear coats.' },
  { from: 11, to: 13, name: 'Wheels and parts', text: 'Wheels laced by hand, contact points set to the drawing.' },
  { from: 14, to: 14, name: 'First ride', text: 'We ride it with you and move the saddle until you stop noticing it.' },
];

const QUESTIONS = [
  { q: 'How exact do my measurements have to be?', a: 'Within a centimetre is enough for this page. At the fitting we measure again, and those numbers go on the drawing.' },
  { q: 'Why steel?', a: 'It bends a little before it breaks, it can be repaired anywhere with a torch, and thin tubes make a frame that is comfortable without extra parts. It weighs more than carbon.' },
  { q: 'Why gears in the hub?', a: 'One chainring and one straight chain need less care and leave the frame clean. You get eight gears instead of twenty-two, so for racing in the mountains we are the wrong shop.' },
  { q: 'What if it does not fit?', a: 'We change the contact points for free in the first year. If the frame itself is wrong, that is our mistake and we build another.' },
];

export default function Page() {
  return (
    <DesignProvider>
      <a className="skip" href="#fit">Skip to the measurements</a>
      <header className="bar">
        <a className="mark" href="#fit" aria-label="Hollin, back to the start">Hollin</a>
        <nav aria-label="Main">
          <a href="#numbers">Numbers</a>
          <a href="#build">Price</a>
          <a href="#weeks">14 weeks</a>
          <a href="#questions">Questions</a>
        </nav>
        <a className="bar-action" href="#enquiry">Enquire</a>
      </header>
      <main>
        <Stage />
        <Numbers />
        <BuildList />
        <section className="weeks" id="weeks" aria-labelledby="weeks-title">
          <h2 id="weeks-title">One lap takes fourteen weeks</h2>
          <div className="lap" aria-hidden="true">
            <svg viewBox="0 0 700 300">
              <rect className="lap-wood" x="20" y="20" width="660" height="260" rx="130" pathLength="14" />
              <rect className="lap-line" x="20" y="20" width="660" height="260" rx="130" pathLength="14" />
              <rect className="lap-azure" x="52" y="52" width="596" height="196" rx="98" />
              <text x="350" y="150" textAnchor="middle" dominantBaseline="central">14</text>
            </svg>
          </div>
          <ol>
            {WEEKS.map((week) => (
              <li key={week.name}>
                <b>{week.from === week.to ? `Week ${week.from}` : `Weeks ${week.from}–${week.to}`}</b>
                <h3>{week.name}</h3>
                <p>{week.text}</p>
              </li>
            ))}
          </ol>
        </section>
        <section className="questions" id="questions" aria-labelledby="questions-title">
          <h2 id="questions-title">Asked at every fitting</h2>
          <div>
            {QUESTIONS.map(({ q, a }) => (
              <details key={q} name="questions">
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
        <Enquiry />
      </main>
      <footer>
        <p className="mark" aria-hidden="true">Hollin</p>
        <p>
          Hollin is an invented workshop, made as a front-end demo. The prices and people are not
          real, and the frames are an estimate, not engineering advice.
        </p>
      </footer>
    </DesignProvider>
  );
}
