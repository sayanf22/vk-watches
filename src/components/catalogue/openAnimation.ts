/**
 * Product window motion (Web Animations API, transform/opacity only).
 *
 * Open: the tapped card's photo flies to the big photo spot while the window
 * surface and backdrop fade in, then the details rise in one after another.
 * The flying copy is position:fixed inside the dialog, so the dialog's rounded,
 * clipped box doesn't cut it off mid-flight.
 * Close: the window fades and settles back slightly.
 */
const EASE = "cubic-bezier(.2,.8,.2,1)";
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function backdrop(d: HTMLDialogElement, from: number, to: number, ms: number) {
  try {
    d.animate([{ opacity: from }, { opacity: to }], { duration: ms, easing: "ease", pseudoElement: "::backdrop", fill: "forwards" });
  } catch {
    /* older browsers: no backdrop animation */
  }
}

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
        { opacity: 0, transform: "translateY(18px) scale(.985)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 340, easing: EASE },
    );
    return;
  }

  const to = frame.getBoundingClientRect();
  d.animate([{ backgroundColor: "rgba(22,22,22,0)", borderColor: "rgba(46,48,52,0)" }, {}], { duration: 360, easing: "ease" });

  const fly = document.createElement("img");
  fly.src = photoSrc;
  fly.alt = "";
  fly.setAttribute("aria-hidden", "true");
  Object.assign(fly.style, {
    position: "fixed",
    left: `${to.left}px`,
    top: `${to.top}px`,
    width: `${to.width}px`,
    height: `${to.height}px`,
    objectFit: "cover",
    borderRadius: "1.5rem",
    zIndex: "100",
    pointerEvents: "none",
    transformOrigin: "top left",
    willChange: "transform",
  });
  d.appendChild(fly);
  frame.style.visibility = "hidden";

  const sx = from.width / to.width;
  const sy = from.height / to.height;
  const a = fly.animate(
    [
      { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${sx}, ${sy})`, borderRadius: `${24 / sx}px ${24 / sx}px 0 0` },
      { transform: "none", borderRadius: "24px" },
    ],
    { duration: 520, easing: EASE },
  );
  const done = () => {
    frame.style.visibility = "";
    fly.remove();
  };
  a.onfinish = done;
  a.oncancel = done;
}

/** Fade the window out, then call done(). */
export function animateClose(d: HTMLDialogElement, done: () => void) {
  if (reduced() || !d.open) return done();
  backdrop(d, 1, 0, 200);
  const a = d.animate(
    [
      { opacity: 1, transform: "none" },
      { opacity: 0, transform: "translateY(10px) scale(.985)" },
    ],
    { duration: 200, easing: "ease-in", fill: "forwards" },
  );
  a.onfinish = () => {
    done();
    a.cancel();
  };
}
