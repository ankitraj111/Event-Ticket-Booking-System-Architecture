import { useState } from "react";

interface EventImageProps {
  src: string;
  alt: string;
  className?: string;
}

export function EventImage({ src, alt, className = "" }: EventImageProps) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        aria-label={alt}
        className={`h-full w-full bg-gradient-to-br from-[#f05537] via-rose-600 to-violet-700 ${className}`}
      />
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onLoad={() => setLoaded(true)}
      onError={() => setFailed(true)}
      className={`h-full w-full object-cover transition-all duration-500 ${
        loaded ? "blur-0 scale-100" : "scale-105 bg-slate-800 blur-sm"
      } ${className}`}
    />
  );
}
