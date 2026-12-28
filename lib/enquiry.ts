import { euro, LEVELS, PAINTS, PURPOSES, postureName, priceLines, total } from './build';
import { buildFrame } from './geometry';
import type { Design } from './share';

export interface Contact {
  name: string;
  email: string;
  meet: 'workshop' | 'video';
  note: string;
}

/** What the workshop would receive. Plain text, so any mailbox can read it. */
export function enquiryText(design: Design, contact: Contact, link: string): string {
  const { rider, build } = design;
  const frame = buildFrame(rider);
  const paint = PAINTS.find((item) => item.id === build.paint);
  const lines = [
    `From: ${contact.name} <${contact.email}>`,
    `Fitting: ${contact.meet === 'workshop' ? 'at the workshop' : 'by video call'}`,
    '',
    `Rider: ${rider.height / 10} cm, inside leg ${rider.inseam / 10} cm, arm ${rider.arm / 10} cm, ${rider.weight} kg, posture ${postureName(rider.posture).toLowerCase()} (${Math.round(rider.posture * 100)}% upright)`,
    `Bike: ${PURPOSES[rider.purpose].name}, ${LEVELS[build.level].name.toLowerCase()}`,
    `Frame: stack ${Math.round(frame.stack)}, reach ${Math.round(frame.reach)}, seat ${frame.seatAngle}°, head ${frame.headAngle}°, ${frame.wheel}`,
    `Finish: ${paint?.id} ${paint?.name}, ${build.lugs === 'nickel' ? 'nickel-plated' : 'painted'} lugs`,
    `Price shown: ${euro(total(priceLines(rider, frame, build)))}`,
    `Design: ${link}`,
  ];
  if (contact.note.trim()) lines.push('', contact.note.trim());
  return lines.join('\n');
}

export type SendResult = { ok: true; demo: boolean } | { ok: false; reason: 'offline' | 'server' };

/**
 * Sends the enquiry to NEXT_PUBLIC_ENQUIRY_URL. Without that setting the page
 * is a demo: nothing leaves the browser and the visitor is told so.
 */
export async function sendEnquiry(
  text: string,
  contact: Contact,
  url: string | undefined,
  request: typeof fetch = fetch,
): Promise<SendResult> {
  if (!url) return { ok: true, demo: true };
  try {
    const response = await request(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...contact, text }),
      signal: AbortSignal.timeout(15_000),
    });
    return response.ok ? { ok: true, demo: false } : { ok: false, reason: 'server' };
  } catch {
    return { ok: false, reason: 'offline' };
  }
}
