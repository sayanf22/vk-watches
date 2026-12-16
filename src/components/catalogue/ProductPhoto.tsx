/* eslint-disable @next/next/no-img-element -- photos come from R2 later; next/image optimiser isn't used on Workers Free */
import type { ProductPhoto as Photo } from "@/lib/types";

/**
 * Shows the whole product (object-contain, never cropped). Spare space is filled
 * with a blurred copy of the same photo instead of flat bands.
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
    <div className={`relative isolate overflow-hidden bg-[#eceef1] ${className}`}>
      <img
        src={photo.src}
        alt=""
        aria-hidden
        loading={eager ? "eager" : "lazy"}
        className="absolute inset-0 -z-10 size-full scale-[2] object-cover opacity-80 blur-[90px]"
        draggable={false}
      />
      <img
        src={photo.src}
        alt={photo.alt}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        className={`size-full object-contain transition-[filter,opacity] duration-300 ${
          dim ? "opacity-60 grayscale" : ""
        }`}
        draggable={false}
      />
    </div>
  );
}
