/* eslint-disable @next/next/no-img-element -- photos come from R2 later; next/image optimiser isn't used on Workers Free */
import type { ProductPhoto as Photo } from "@/lib/types";

/**
 * Photo that fills its frame edge to edge (no bands at the sides or bottom).
 * Frames are square, so square photos with the watch in the middle look best.
 */
export function ProductPhoto({
  photo,
  className = "",
  dim = false,
  eager = false,
}: {
  photo: Photo;
  className?: string;
  dim?: boolean;
  eager?: boolean;
}) {
  return (
    <img
      src={photo.src}
      alt={photo.alt}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
      className={`block bg-ink-3 object-cover ${dim ? "opacity-55 grayscale" : ""} ${className}`}
    />
  );
}
