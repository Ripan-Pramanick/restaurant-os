'use client';

import * as React from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';

gsap.registerPlugin(ScrollTrigger);

interface ScrollScrubVideoProps {
  src: string;
  poster: string;
  alt: string;
  triggerRef: React.RefObject<HTMLElement | null>;
  onProgressChange?: (progress: number) => void;
  showHud?: boolean;
  hudLabel?: string;
  className?: string;
}

const DESKTOP_CACHE_FPS = 15;
const DESKTOP_MAX_FRAMES = 110;
const DESKTOP_MAX_WIDTH = 854;

const MOBILE_CACHE_FPS = 10;
const MOBILE_MAX_FRAMES = 64;
const MOBILE_MAX_WIDTH = 540;

let extractionQueue: Promise<void> = Promise.resolve();

function enqueueExtraction(task: () => Promise<void>): Promise<void> {
  const next = extractionQueue.then(task, task);
  extractionQueue = next.catch(() => {});
  return next;
}

export function ScrollScrubVideo({
  src,
  poster,
  alt,
  triggerRef,
  onProgressChange,
  className = '',
}: ScrollScrubVideoProps) {
  const reducedMotion = usePrefersReducedMotion();

  const containerRef = React.useRef<HTMLDivElement>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);

  const canvasSizeRef = React.useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const durationRef = React.useRef<number>(0);
  const targetTimeRef = React.useRef<number>(0);
  const lastSeekTimeRef = React.useRef<number>(-1);
  const frameCacheRef = React.useRef<ImageBitmap[]>([]);
  const cacheCompleteRef = React.useRef<boolean>(false);
  const cacheStepRef = React.useRef<number>(1 / DESKTOP_CACHE_FPS);
  const lastDrawnIdxRef = React.useRef<number>(-1);
  const lastReportedStepRef = React.useRef<number>(-1);

  const [isNearViewport, setIsNearViewport] = React.useState(false);
  const [metadataReady, setMetadataReady] = React.useState(false);
  const [videoFailed, setVideoFailed] = React.useState(false);

  React.useEffect(() => {
    const target = triggerRef.current ?? containerRef.current;
    if (!target) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setIsNearViewport(true);
          observer.disconnect();
        }
      },
      { rootMargin: '600px 0px' }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [triggerRef]);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;

    const updateSize = () => {
      const w = Math.max(1, Math.round(canvas.clientWidth));
      const h = Math.max(1, Math.round(canvas.clientHeight));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        canvasSizeRef.current = { w, h };
        lastDrawnIdxRef.current = -1;
      }
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  const drawFrame = React.useCallback((timeSeconds: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let { w, h } = canvasSizeRef.current;
    if (w === 0 || h === 0) {
      w = Math.max(1, Math.round(canvas.clientWidth));
      h = Math.max(1, Math.round(canvas.clientHeight));
      canvas.width = w;
      canvas.height = h;
      canvasSizeRef.current = { w, h };
    }

    const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
    if (!ctx) return;

    const cache = frameCacheRef.current;
    const step = cacheStepRef.current;

    if (cache.length > 0 && step > 0) {
      const idx = Math.min(cache.length - 1, Math.max(0, Math.round(timeSeconds / step)));
      const bitmap = cache[idx];
      if (bitmap) {
        if (lastDrawnIdxRef.current === idx) return;
        drawCover(ctx, bitmap, bitmap.width, bitmap.height, w, h);
        lastDrawnIdxRef.current = idx;
        return;
      }
    }

    const video = videoRef.current;
    if (video && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
      drawCover(ctx, video, video.videoWidth, video.videoHeight, w, h);
    }
  }, []);

  React.useEffect(() => {
    if (!isNearViewport || !metadataReady || videoFailed || reducedMotion || durationRef.current <= 0) {
      return;
    }

    let cancelled = false;
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const cacheFps = isMobile ? MOBILE_CACHE_FPS : DESKTOP_CACHE_FPS;
    const maxFrames = isMobile ? MOBILE_MAX_FRAMES : DESKTOP_MAX_FRAMES;
    const maxWidth = isMobile ? MOBILE_MAX_WIDTH : DESKTOP_MAX_WIDTH;

    const duration = durationRef.current;
    const totalFrames = Math.min(maxFrames, Math.max(20, Math.ceil(duration * cacheFps)));
    const step = duration / totalFrames;
    cacheStepRef.current = step;
    cacheCompleteRef.current = false;

    void enqueueExtraction(async () => {
      if (cancelled) return;

      const extractor = document.createElement('video');
      extractor.src = src;
      extractor.muted = true;
      extractor.playsInline = true;
      extractor.preload = 'auto';

      const extracted: ImageBitmap[] = [];

      try {
        await new Promise<void>((resolve, reject) => {
          if (extractor.readyState >= 2) {
            resolve();
            return;
          }
          extractor.onloadeddata = () => resolve();
          extractor.onerror = () => reject(new Error('Extractor failed'));
        });

        const srcW = extractor.videoWidth || 1280;
        const srcH = extractor.videoHeight || 720;
        const scale = srcW > maxWidth ? maxWidth / srcW : 1;
        const resizeWidth = Math.round(srcW * scale);
        const resizeHeight = Math.round(srcH * scale);

        for (let i = 0; i < totalFrames; i++) {
          if (cancelled) break;
          const t = Math.min(duration - 0.03, i * step);

          await new Promise<void>((resolve) => {
            const onSeeked = () => {
              extractor.removeEventListener('seeked', onSeeked);
              resolve();
            };
            extractor.addEventListener('seeked', onSeeked, { once: true });
            extractor.currentTime = t;
          });

          if (cancelled) break;

          if (typeof createImageBitmap === 'function' && extractor.videoWidth > 0) {
            const bmp = await createImageBitmap(extractor, {
              resizeWidth,
              resizeHeight,
              resizeQuality: 'low',
            });
            extracted.push(bmp);
            frameCacheRef.current = extracted;

            if (i === 0) {
              drawFrame(targetTimeRef.current);
            }
          }

          await new Promise<void>((r) => window.setTimeout(r, 8));
        }

        if (!cancelled && extracted.length >= totalFrames * 0.9) {
          cacheCompleteRef.current = true;
        }
      } catch {
        // Fallback to direct video seeking
      } finally {
        extractor.removeAttribute('src');
        extractor.load();
      }
    });

    return () => {
      cancelled = true;
      cacheCompleteRef.current = false;
      for (const bmp of frameCacheRef.current) {
        bmp.close();
      }
      frameCacheRef.current = [];
      lastDrawnIdxRef.current = -1;
    };
  }, [src, isNearViewport, metadataReady, videoFailed, reducedMotion, drawFrame]);

  const handleLoadedMetadata = React.useCallback((video: HTMLVideoElement) => {
    video.pause();
    const dur = video.duration;
    if (!Number.isFinite(dur) || dur <= 0) return;

    durationRef.current = dur;
    setMetadataReady(true);

    if (lastSeekTimeRef.current < 0) {
      try {
        video.currentTime = 0.001;
        lastSeekTimeRef.current = 0.001;
      } catch {
        // Ignore transient seek lock
      }
    }
  }, []);

  React.useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    if (video.readyState >= 1 && !metadataReady) {
      handleLoadedMetadata(video);
    }
  }, [metadataReady, handleLoadedMetadata]);

  const syncToTime = React.useCallback(
    (targetTime: number) => {
      targetTimeRef.current = targetTime;
      drawFrame(targetTime);

      if (cacheCompleteRef.current) return;

      const video = videoRef.current;
      if (!video) return;
      if (!video.paused) video.pause();

      if (!video.seeking && Math.abs(targetTime - lastSeekTimeRef.current) >= 0.05) {
        try {
          video.currentTime = targetTime;
          lastSeekTimeRef.current = targetTime;
        } catch {
          // Ignore transient seek lock
        }
      }
    },
    [drawFrame]
  );

  const handleVideoSeeked = React.useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!video.paused) video.pause();
    drawFrame(targetTimeRef.current);
  }, [drawFrame]);

  React.useEffect(() => {
    const triggerEl = triggerRef.current;
    const duration = durationRef.current;
    if (!triggerEl || !metadataReady || videoFailed || reducedMotion || duration <= 0) {
      return;
    }

    const proxy = { progress: 0 };

    const ctx = gsap.context(() => {
      gsap.to(proxy, {
        progress: 1,
        ease: 'none',
        scrollTrigger: {
          trigger: triggerEl,
          start: 'top top',
          end: 'bottom bottom',
          scrub: true,
          invalidateOnRefresh: true,
          onUpdate: () => {
            const p = Math.min(1, Math.max(0, proxy.progress));
            const maxTime = Math.max(0, duration - 0.04);
            const t = p * maxTime;

            syncToTime(t);

            if (onProgressChange) {
              const quantized = Math.round(p * 50);
              if (quantized !== lastReportedStepRef.current) {
                lastReportedStepRef.current = quantized;
                onProgressChange(p);
              }
            }
          },
        },
      });
    }, triggerEl);

    return () => {
      ctx.revert();
    };
  }, [triggerRef, metadataReady, videoFailed, reducedMotion, syncToTime, onProgressChange]);

  const hasExplicitPosition = /\b(absolute|fixed|sticky|relative)\b/.test(className);
  const positionClass = hasExplicitPosition ? '' : 'relative';

  return (
    <div ref={containerRef} className={`${positionClass} overflow-hidden bg-[#231710] ${className}`}>
      <img src={poster} alt={alt} className="h-full w-full object-cover" />

      {isNearViewport && !videoFailed && !reducedMotion && (
        <>
          <video
            ref={videoRef}
            src={src}
            poster={poster}
            muted
            playsInline
            preload="metadata"
            onLoadedMetadata={(e) => handleLoadedMetadata(e.currentTarget)}
            onLoadedData={(e) => {
              handleLoadedMetadata(e.currentTarget);
              drawFrame(targetTimeRef.current);
            }}
            onSeeked={handleVideoSeeked}
            onPlay={(e) => e.currentTarget.pause()}
            onError={() => {
              setVideoFailed(true);
              setMetadataReady(false);
            }}
            className={`pointer-events-none absolute inset-0 h-full w-full object-cover ${
              metadataReady ? 'opacity-100' : 'opacity-0'
            }`}
          />

          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 h-full w-full ${
              metadataReady ? 'opacity-100' : 'opacity-0'
            }`}
          />
        </>
      )}
    </div>
  );
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number
) {
  const srcRatio = srcW / srcH;
  const dstRatio = dstW / dstH;
  let drawW = dstW;
  let drawH = dstH;
  let offsetX = 0;
  let offsetY = 0;

  if (srcRatio > dstRatio) {
    drawW = dstH * srcRatio;
    offsetX = (dstW - drawW) * 0.5;
  } else {
    drawH = dstW / srcRatio;
    offsetY = (dstH - drawH) * 0.5;
  }

  ctx.drawImage(source, offsetX, offsetY, drawW, drawH);
}