/**
 * Product window motion (Web Animations API).
 *
 * Open: the blue stage grows out of the tapped card, the card's photo flies to the big photo
 * spot, then the details panel slides in (from the right on large screens, from below on
 * phones) and its lines rise one after another.
 * Close: the reverse. The panel slides away, the stage shrinks back into the card and the
 * photo flies home. The dialog is closed only once it is invisible, so it never flashes.
 * The flying copy is position:fixed inside the dialog, so nothing cuts it off mid-flight.
 */
const EASE = "cubic-bezier(.2,.8,.2,1)";
const GLIDE = "cubic-bezier(.22,.9,.24,1)";
const WIPE = "cubic-bezier(.76,0,.2,1)";
const LEAVE = "cubic-bezier(.55,0,.75,.2)";
const FULL = "inset(0px 0px 0px 0px round 0px)";

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const wide = () => window.matchMedia("(min-width: 1024px)").matches;

/** clip-path that cuts the full-screen stage down to a card's rectangle. */
const clipTo = (r: DOMRect) =>
  `inset(${Math.max(0, r.top)}px ${Math.max(0, window.innerWidth - r.right)}px ${Math.max(0, window.innerHeight - r.bottom)}px ${Math.max(0, r.left)}px round 22px)`;

const panelAway = () =>
  wide() ? { transform: "translateX(104%)" } : { transform: "translateY(72px)", opacity: 0 };
const panelHome = () => (wide() ? { transform: "none" } : { transform: "none", opacity: 1 });

function flyer(d: HTMLDialogElement, src: string, at: DOMRect) {
  const img = document.createElement("img");
  img.src = src;
  img.alt = "";
  img.setAttribute("aria-hidden", "true");
  Object.assign(img.style, {
    position: "fixed",
    left: `${at.left}px`,
    top: `${at.top}px`,
    width: `${at.width}px`,
    height: `${at.height}px`,
    objectFit: "cover",
    borderRadius: "1.75rem",
    boxShadow: "0 50px 100px -30px rgba(0,0,0,.85)",
    zIndex: "100",
    pointerEvents: "none",
    transformOrigin: "top left",
    willChange: "transform",
  });
  d.appendChild(img);
  return img;
}

const toward = (from: DOMRect, to: DOMRect) =>
  `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`;

/** True when at least half of the rectangle is on screen. */
const onScreen = (r: DOMRect | null): r is DOMRect =>
  !!r && r.width > 0 && r.bottom > r.height / 2 && r.top < window.innerHeight - r.height / 2;

const all = (d: HTMLDialogElement, selector: string) => Array.from(d.querySelectorAll<HTMLElement>(selector));

export function animateOpen(d: HTMLDialogElement, from: DOMRect | null, photoSrc: string | undefined) {
  if (reduced()) return;
  const wipe = d.querySelector<HTMLElement>("[data-wipe]");
  const frame = d.querySelector<HTMLElement>("[data-gallery-frame]");
  const fromCard = !!from && from.width > 0;

  if (fromCard) wipe?.animate([{ clipPath: clipTo(from) }, { clipPath: FULL }], { duration: 660, easing: WIPE });
  else wipe?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320 });

  all(d, "[data-panel]").forEach((el) =>
    el.animate([panelAway(), panelHome()], { duration: 700, delay: fromCard ? 300 : 80, easing: GLIDE, fill: "backwards" }),
  );
  all(d, "[data-stage-fade]").forEach((el) =>
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 360, delay: fromCard ? 440 : 120, fill: "backwards" }),
  );
  all(d, "[data-rise]").forEach((el, i) =>
    el.animate(
      [
        { opacity: 0, transform: "translateY(20px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 560, delay: (fromCard ? 480 : 160) + i * 55, easing: EASE, fill: "backwards" },
    ),
  );

  if (!fromCard || !frame || !photoSrc) {
    frame?.animate(
      [
        { opacity: 0, transform: "scale(.92)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 560, easing: EASE },
    );
    return;
  }

  const to = frame.getBoundingClientRect();
  const fly = flyer(d, photoSrc, to);
  frame.style.visibility = "hidden";
  const a = fly.animate([{ transform: toward(from, to) }, { transform: "none" }], { duration: 720, easing: WIPE });
  const done = () => {
    frame.style.visibility = "";
    fly.remove();
  };
  a.onfinish = done;
  a.oncancel = done;
}

/**
 * Close the window smoothly, then call done(). `back` is where the watch's card is now,
 * so the stage can shrink into it and the photo can fly home.
 */
export function animateClose(d: HTMLDialogElement, back: DOMRect | null, photoSrc: string | undefined, done: () => void) {
  if (!d.open) return done();
  if (reduced()) {
    d.close();
    return done();
  }
  const wipe = d.querySelector<HTMLElement>("[data-wipe]");
  const frame = d.querySelector<HTMLElement>("[data-gallery-frame]");
  const running: Animation[] = [];
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    d.close();
    running.forEach((x) => x.cancel());
    d.querySelectorAll("[data-fly-back]").forEach((n) => n.remove());
    if (frame) frame.style.visibility = "";
    done();
  };
  const play = (el: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => {
    const a = el.animate(frames, { fill: "forwards", ...options });
    running.push(a);
    return a;
  };

  all(d, "[data-rise]").forEach((el) => play(el, [{ opacity: 1 }, { opacity: 0, transform: "translateY(10px)" }], { duration: 160 }));
  all(d, "[data-stage-fade]").forEach((el) => play(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 180 }));
  all(d, "[data-panel]").forEach((el) => play(el, [panelHome(), panelAway()], { duration: 320, easing: LEAVE }));

  const from = frame?.getBoundingClientRect() ?? null;
  if (wipe && frame && from && photoSrc && onScreen(back)) {
    const fly = flyer(d, photoSrc, back);
    fly.dataset.flyBack = "";
    frame.style.visibility = "hidden";
    play(fly, [{ transform: toward(from, back) }, { transform: "none", boxShadow: "0 0 0 0 rgba(0,0,0,0)" }], {
      duration: 500,
      delay: 60,
      easing: WIPE,
      fill: "both",
    });
    const a = play(
      wipe,
      [
        { clipPath: FULL, opacity: 1 },
        { clipPath: clipTo(back), opacity: 1, offset: 0.9 },
        { clipPath: clipTo(back), opacity: 0 },
      ],
      { duration: 560, delay: 60, easing: WIPE },
    );
    a.onfinish = finish;
    a.oncancel = finish;
    return;
  }

  const a = play(
    d,
    [
      { opacity: 1, transform: "none" },
      { opacity: 0, transform: "translateY(36px) scale(.97)" },
    ],
    { duration: 340, easing: LEAVE },
  );
  a.onfinish = finish;
  a.oncancel = finish;
}
