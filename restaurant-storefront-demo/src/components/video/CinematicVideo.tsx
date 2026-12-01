'use client';

import * as React from 'react';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';

interface CinematicVideoProps {
  src: string;
  poster: string;
  alt: string;
  className?: string;
  lazy?: boolean;
  loop?: boolean;
}

export function CinematicVideo({
  src,
  poster,
  alt,
  className = '',
  lazy = true,
  loop = true,
}: CinematicVideoProps) {
  const reducedMotion = usePrefersReducedMotion();
  const containerRef = React.useRef<HTMLDivElement>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);

  const [shouldLoad, setShouldLoad] = React.useState(!lazy);
  const [hasError, setHasError] = React.useState(false);
  const [isPlaying, setIsPlaying] = React.useState(false);

  React.useEffect(() => {
    if (!lazy || shouldLoad) return;
    const node = containerRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [lazy, shouldLoad]);

  React.useEffect(() => {
    const video = videoRef.current;
    if (!video || !shouldLoad || hasError) return;

    if (reducedMotion) {
      video.pause();
      setIsPlaying(false);
      return;
    }

    const playPromise = video.play();
    if (playPromise !== undefined) {
      playPromise
        .then(() => setIsPlaying(true))
        .catch(() => {
          setIsPlaying(false);
        });
    }
  }, [shouldLoad, hasError, reducedMotion]);

  return (
    <div ref={containerRef} className={`relative overflow-hidden bg-[#33251E] ${className}`}>
      <img
        src={poster}
        alt={alt}
        className={`h-full w-full object-cover transition-transform duration-1000 ${
          !reducedMotion && !isPlaying ? 'scale-105' : 'scale-100'
        }`}
      />

      {shouldLoad && !hasError && !reducedMotion && (
        <video
          ref={videoRef}
          src={src}
          poster={poster}
          muted
          playsInline
          loop={loop}
          preload="metadata"
          onCanPlay={() => setIsPlaying(true)}
          onError={() => {
            setHasError(true);
            setIsPlaying(false);
          }}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${
            isPlaying ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
}