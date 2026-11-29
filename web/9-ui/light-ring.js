// light-ring.js — the light sign at the ring, shown and read (28.11., Plan step 4a; the code: 1-model/light.js).
//
// Purpose:   shine() lets an element (the ring round the window, or any shape) show this device's mark as colours,
//            round after round; readLight() watches the middle of the live picture and says the first mark it reads;
//            findByMark() picks the card among the waiting ones (a group's hellos, swarm.js). Together: two phones face
//            each other, one shows, the other reads – the touch takes the right device in, no server, no QR code.
// Depends:   1-model/light.js · browser: an element with style, a <video>, a canvas, crypto.subtle
// Test:      tests/swarm.test.mjs ("light": findByMark; the colours through light.js); shining and reading need a phone
// Limits:    150 ms a colour (≥ 4 pictures at 30 a second) ≈ 4 s a round · the middle 20 % of the picture is read, so
//            the ring must stand there · nothing here is wired to a gesture yet (TODO „Wege“: which gesture shows, which
//            reads – a decision of the user).

import { lightOf, markFromLight, colourOf, markOf, markText, RGB } from '../1-model/light.js';

const css = (name) => `rgb(${RGB[name].join(' ')})`;

/** Show the mark on el (its stroke and its colour), round after round. → stop() */
export function shine(el, mark, { ms = 150, every = setInterval, stopEvery = clearInterval } = {}) {
  const round = lightOf(mark);
  let i = 0;
  const before = { stroke: el.style.stroke, color: el.style.color };
  const show = () => { const c = css(round[i % round.length]); el.style.stroke = c; el.style.color = c; i += 1; };
  show();
  const timer = every(show, ms);
  return () => { stopEvery(timer); el.style.stroke = before.stroke; el.style.color = before.color; };
}

/** Watch the middle of video; onMark(mark) once, when a round reads whole. → stop() */
export function readLight(video, onMark, { doc = globalThis.document, keep = 200 } = {}) {
  const canvas = doc.createElement('canvas'); canvas.width = 24; canvas.height = 24;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  const seen = [];
  let on = true;
  const look = () => {
    if (!on) return;
    if (video.videoWidth) {
      const s = Math.min(video.videoWidth, video.videoHeight) * 0.2;
      g.drawImage(video, (video.videoWidth - s) / 2, (video.videoHeight - s) / 2, s, s, 0, 0, 24, 24);
      const px = g.getImageData(0, 0, 24, 24).data;
      let r = 0, gg = 0, b = 0;
      for (let i = 0; i < px.length; i += 4) { r += px[i]; gg += px[i + 1]; b += px[i + 2]; }
      const n = px.length / 4;
      seen.push(colourOf([r / n, gg / n, b / n]));
      if (seen.length > keep) seen.shift();
      const mark = markFromLight(seen);
      if (mark != null) { on = false; onMark(mark); return; }
    }
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(look); else requestAnimationFrame(look);
  };
  look();
  return () => { on = false; };
}

/** The card with this mark among cards ([{ id, key, label }], e.g. the waiting of a swarm). → card or null */
export async function findByMark(cards, mark, { digest = async (text) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))) } = {}) {
  for (const c of cards) if (c?.id && c.key && markOf(await digest(markText(c))) === mark) return c;
  return null;
}

/** This device's mark (to shine or to say as words). */
export async function ownMark(card, { digest = async (text) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))) } = {}) {
  return markOf(await digest(markText(card)));
}
