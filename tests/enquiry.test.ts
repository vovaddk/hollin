import { describe, expect, it, vi } from 'vitest';
import { enquiryText, sendEnquiry, type Contact } from '../lib/enquiry';
import { DEFAULT_DESIGN } from '../lib/share';

const contact: Contact = { name: 'Ana Test', email: 'ana@example.com', meet: 'video', note: '  I ride in the rain.  ' };
const url = 'https://example.com/enquiries';
const answer = (status: number) => vi.fn<typeof fetch>(async () => new Response(null, { status }));

describe('enquiryText', () => {
  it('carries everything the workshop needs', () => {
    const text = enquiryText(DEFAULT_DESIGN, contact, 'https://example.com/?h=1780');
    for (const part of ['Ana Test <ana@example.com>', 'by video call', '178 cm', 'inside leg 83 cm', '75 kg, posture middle (40% upright)', 'Road, ready to ride', 'stack 591, reach 388', '3 Red, nickel-plated lugs', '€4,280', 'https://example.com/?h=1780'])
      expect(text).toContain(part);
    expect(text.endsWith('\n\nI ride in the rain.')).toBe(true);
  });

  it('leaves an empty note out', () => {
    expect(enquiryText(DEFAULT_DESIGN, { ...contact, note: '  ' }, 'x').endsWith('Design: x')).toBe(true);
  });
});

describe('sendEnquiry', () => {
  it('sends nothing in the demo', async () => {
    const request = answer(200);
    expect(await sendEnquiry('text', contact, undefined, request)).toEqual({ ok: true, demo: true });
    expect(await sendEnquiry('text', contact, '', request)).toEqual({ ok: true, demo: true });
    expect(request).not.toHaveBeenCalled();
  });

  it('posts the contact and the text as JSON', async () => {
    const request = answer(201);
    expect(await sendEnquiry('text', contact, url, request)).toEqual({ ok: true, demo: false });
    const [address, init] = request.mock.calls[0]!;
    expect(address).toBe(url);
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({ ...contact, text: 'text' });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('tells a server error from a missing network', async () => {
    expect(await sendEnquiry('text', contact, url, answer(500))).toEqual({ ok: false, reason: 'server' });
    expect(await sendEnquiry('text', contact, url, answer(404))).toEqual({ ok: false, reason: 'server' });
    const offline = vi.fn<typeof fetch>(async () => { throw new TypeError('Failed to fetch'); });
    expect(await sendEnquiry('text', contact, url, offline)).toEqual({ ok: false, reason: 'offline' });
  });
});
