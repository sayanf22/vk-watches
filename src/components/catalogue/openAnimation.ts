/**
 * Product window motion (Web Animations API, transform/opacity only).
 *
 * Open: the tapped card's photo flies to the big photo spot while the window
 * surface and backdrop fade in, then the details rise in one after another.
 * Close: the reverse. The details fade, the big photo flies back into its card
 * (when the card is on screen) and the window and backdrop fade out. The dialog
 * is closed while it is still invisible, so it never flashes back before closing.
 * The flying copy is position:fixed inside the dialog, so the dialog's clipped box
 * doesn't cut it off mid-flight.
 */
const EASE = "cubic-bezier(.2,.8,.2,1)";
const EASE_IN = "cubic-bezier(.5,0,.75,0)";
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function backdrop(d: HTMLDialogElement, from: number, to: number, ms: number, easing = "ease") {
  try {
    return d.animate([{ opacity: from }, { opacity: to }], { duration: ms, easing, pseudoElement: "::backdrop", fill: "forwards" });
  } catch {
    return null; // older browsers: no backdrop animation
  }
}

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

export function animateOpen(d: HTMLDialogElement, from: DOMRect | null, photoSrc: string | undefined) {
  if (reduced()) return;
  const frame = d.querySelector<HTMLElement>("[data-gallery-frame]");
  const details = Array.from(d.querySelectorAll<HTMLElement>("[data-rise]"));
  backdrop(d, 0, 1, 320);

  details.forEach((el, i) =>
    el.animate(
      [
        { opacity: 0, transform: "translateY(14px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 420, delay: (from ? 160 : 60) + i * 45, easing: EASE, fill: "backwards" },
    ),
  );

  if (!from || !frame || !photoSrc || from.width === 0) {
    d.animate(
      [
        { opacity: 0, transform: "translateY(24px) scale(.98)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 380, easing: EASE },
    );
    return;
  }

  const to = frame.getBoundingClientRect();
  d.animate([{ backgroundColor: "rgba(22,22,22,0)", borderColor: "rgba(46,48,52,0)" }, {}], { duration: 360, easing: "ease" });
  const fly = flyer(d, photoSrc, to);
  frame.style.visibility = "hidden";
  const a = fly.animate([{ transform: toward(from, to) }, { transform: "none" }], { duration: 560, easing: EASE });
  const done = () => {
    frame.style.visibility = "";
    fly.remove();
  };
  a.onfinish = done;
  a.oncancel = done;
}

/**
 * Close the window smoothly, then call done(). `back` is where the watch's card is now,
 * so the photo can fly back into it.
 */
export function animateClose(d: HTMLDialogElement, back: DOMRect | null, photoSrc: string | undefined, done: () => void) {
  if (!d.open) return done();
  if (reduced()) {
    d.close();
    return done();
  }
  const frame = d.querySelector<HTMLElement>("[data-gallery-frame]");
  const details = Array.from(d.querySelectorAll<HTMLElement>("[data-rise]"));
  const running: Animation[] = [];
  const finish = () => {
    d.close();
    running.forEach((x) => x.cancel());
    d.querySelectorAll("[data-fly-back]").forEach((n) => n.remove());
    if (frame) frame.style.visibility = "";
    done();
  };

  details.forEach((el) =>
    running.push(el.animate([{ opacity: 1 }, { opacity: 0, transform: "translateY(8px)" }], { duration: 160, easing: "ease-in", fill: "forwards" })),
  );
  const bd = backdrop(d, 1, 0, 380, "ease-in-out");
  if (bd) running.push(bd);

  const from = frame?.getBoundingClientRect() ?? null;
  if (frame && from && photoSrc && onScreen(back)) {
    const fly = flyer(d, photoSrc, back);
    fly.dataset.flyBack = "";
    frame.style.visibility = "hidden";
    running.push(d.animate([{ backgroundColor: "rgba(22,22,22,1)" }, { backgroundColor: "rgba(22,22,22,0)", borderColor: "rgba(46,48,52,0)" }], { duration: 260, easing: "ease-in", fill: "forwards" }));
    const a = fly.animate([{ transform: toward(from, back) }, { transform: "none" }], { duration: 440, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" });
    running.push(a);
    a.onfinish = finish;
    a.oncancel = finish;
    return;
  }

  const a = d.animate(
    [
      { opacity: 1, transform: "none" },
      { opacity: 0, transform: "translateY(28px) scale(.97)" },
    ],
    { duration: 300, easing: EASE_IN, fill: "forwards" },
  );
  running.push(a);
  a.onfinish = finish;
  a.oncancel = finish;
}
