/**
 * Flat version of the curved panels from the VK Watches logo artwork.
 * Solid fills only (no gradients), purely decorative. Desktop and tablet only:
 * phones get a plain background so the form stays clean.
 */
const EDGE_A = "M150 1000 C 168 720, 186 400, 236 262 C 284 130, 380 44, 560 0";
const EDGE_B = "M330 1000 C 470 760, 600 440, 690 296 C 732 228, 766 130, 800 64";

export function GateArt() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 800 1000"
      preserveAspectRatio="xMaxYMax slice"
      className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-[62%] max-w-[72rem] md:block"
    >
      <path d={`${EDGE_A} L 800 0 L 800 1000 Z`} fill="#1b1f26" />
      <path d={`${EDGE_B} L 800 1000 Z`} fill="#222a36" />
      <path d={EDGE_B} fill="none" stroke="#6fa8ff" strokeOpacity="0.55" strokeWidth="1.5" />
      <path d={EDGE_A} fill="none" stroke="#b9bdc7" strokeOpacity="0.18" strokeWidth="1.5" />
    </svg>
  );
}
