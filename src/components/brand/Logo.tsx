/* eslint-disable @next/next/no-img-element -- small static brand files, no image optimiser needed */

type Tone = "light" | "dark";

/** Full "VK WATCHES" wordmark. light = white logo for dark backgrounds. */
export function Wordmark({ tone = "light", className = "" }: { tone?: Tone; className?: string }) {
  return (
    <img
      src={tone === "light" ? "/brand/wordmark-white.png" : "/brand/wordmark-dark.png"}
      alt="VK Watches"
      width={592}
      height={65}
      className={`h-auto select-none ${className}`}
      draggable={false}
    />
  );
}

/** Short "VK" monogram. */
export function Monogram({ tone = "light", className = "" }: { tone?: Tone; className?: string }) {
  return (
    <img
      src={tone === "light" ? "/brand/vk-white.png" : "/brand/vk-dark.png"}
      alt="VK"
      width={174}
      height={59}
      className={`h-auto select-none ${className}`}
      draggable={false}
    />
  );
}
