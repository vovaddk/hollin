'use client';

import { useRef, useState } from 'react';
import { euro, LEVELS, PAINTS, PURPOSES } from '@/lib/build';
import { enquiryText, sendEnquiry, type Contact, type SendResult } from '@/lib/enquiry';
import { useDesign } from './design';

type Errors = Partial<Record<'name' | 'email', string>>;

function check(contact: Contact): Errors {
  const errors: Errors = {};
  if (!contact.name) errors.name = 'Write your name, so we know who to ask for.';
  if (!contact.email) errors.email = 'Write your email. We answer there.';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact.email))
    errors.email = 'This email looks incomplete. It should look like ana@example.com.';
  return errors;
}

export function Enquiry() {
  const design = useDesign();
  const { rider, build, frame, price, link } = design;
  const form = useRef<HTMLFormElement>(null);
  const result = useRef<HTMLDivElement>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<{ result: SendResult; text: string } | null>(null);
  // Kept so that "Back to the form" brings the answers back too.
  const [contact, setContact] = useState<Contact | null>(null);
  const paint = PAINTS.find((item) => item.id === build.paint);

  const read = (): Contact => {
    const data = new FormData(form.current!);
    const text = (key: string) => String(data.get(key) ?? '').trim();
    return {
      name: text('name'),
      email: text('email'),
      meet: text('meet') === 'video' ? 'video' : 'workshop',
      note: text('note'),
    };
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (sending) return;
    const contact = read();
    setContact(contact);
    const found = check(contact);
    setErrors(found);
    const first = (['name', 'email'] as const).find((key) => found[key]);
    if (first) {
      form.current?.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
      return;
    }
    setSending(true);
    const text = enquiryText({ rider, build }, contact, link());
    const answer = await sendEnquiry(text, contact, process.env.NEXT_PUBLIC_ENQUIRY_URL);
    setSending(false);
    setSent({ result: answer, text });
    requestAnimationFrame(() => result.current?.focus());
  };

  const back = () => {
    setSent(null);
    requestAnimationFrame(() => form.current?.querySelector<HTMLInputElement>('[name="name"]')?.focus());
  };

  const field = (key: 'name' | 'email') => ({
    name: key,
    defaultValue: contact?.[key],
    id: `enquiry-${key}`,
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `enquiry-${key}-error` : undefined,
    // Clear the message as soon as the field is right, never add one while typing.
    onChange: () => errors[key] && !check(read())[key] && setErrors((current) => ({ ...current, [key]: undefined })),
  });

  return (
    <section className="enquiry" id="enquiry" aria-labelledby="enquiry-title">
      <div className="enquiry-side">
        <h2 id="enquiry-title">Send us this frame</h2>
        <p>
          We answer with a drawing and two dates for a fitting. You pay nothing until you have signed
          the drawing.
        </p>
        <dl>
          <div><dt>Bike</dt><dd>{PURPOSES[rider.purpose].name}, {LEVELS[build.level].name.toLowerCase()}</dd></div>
          <div><dt>Frame</dt><dd>Stack {Math.round(frame.stack)}, reach {Math.round(frame.reach)} mm</dd></div>
          <div><dt>Finish</dt><dd>{paint?.name}, {build.lugs === 'nickel' ? 'nickel lugs' : 'painted lugs'}</dd></div>
          <div><dt>Price</dt><dd>{euro(price.total)}</dd></div>
        </dl>
        <a href="#fit">Change something</a>
      </div>

      {sent?.result.ok ? (
        <div className="sent" ref={result} tabIndex={-1}>
          <h3>{sent.result.demo ? 'This is a demo, so nothing was sent' : 'Your frame is with us'}</h3>
          <p>
            {sent.result.demo
              ? 'Hollin is an invented company. In a real shop, this message would now be in the workshop’s inbox:'
              : 'We answer within two working days. Here is a copy for you:'}
          </p>
          <pre>{sent.text}</pre>
          <button type="button" className="button button-white" onClick={back}>
            Back to the form
          </button>
        </div>
      ) : (
        <form ref={form} onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="enquiry-name">Name</label>
            <input {...field('name')} type="text" autoComplete="name" required maxLength={120} />
            {errors.name && <p className="error" id="enquiry-name-error">{errors.name}</p>}
          </div>
          <div className="field">
            <label htmlFor="enquiry-email">Email</label>
            <input {...field('email')} type="email" autoComplete="email" inputMode="email" required maxLength={200} />
            {errors.email && <p className="error" id="enquiry-email-error">{errors.email}</p>}
          </div>
          <fieldset className="field">
            <legend>Where shall we measure you?</legend>
            <label><input type="radio" name="meet" value="workshop" defaultChecked={contact?.meet !== 'video'} /> <span>At the workshop</span></label>
            <label><input type="radio" name="meet" value="video" defaultChecked={contact?.meet === 'video'} /> <span>By video call</span></label>
          </fieldset>
          <div className="field">
            <label htmlFor="enquiry-note">Anything we should know? <span>Optional</span></label>
            <textarea id="enquiry-note" name="note" rows={3} maxLength={2000} defaultValue={contact?.note} />
          </div>
          {sent && !sent.result.ok && (
            <div className="failed" role="alert" ref={result} tabIndex={-1}>
              {sent.result.reason === 'offline'
                ? 'The message did not go out. Check your connection and press the button again. Your answers are still here.'
                : 'Our server did not take the message. Try again in a minute. Your answers are still here.'}
            </div>
          )}
          <button type="submit" className="button button-white" aria-disabled={sending || undefined}>
            {sending ? 'Sending…' : 'Send the frame'}
          </button>
        </form>
      )}
    </section>
  );
}
