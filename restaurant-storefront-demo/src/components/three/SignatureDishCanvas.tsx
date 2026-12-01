'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import { isWebGLAvailable } from '@/lib/format';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';

const LazySignatureDishScene = dynamic(() => import('./SignatureDishScene'), {
  ssr: false,
});

class WebGLErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  override render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

export function SignatureDishCanvas({
  scrollProgress,
  poster,
}: {
  scrollProgress: number;
  poster: string;
}) {
  const reducedMotion = usePrefersReducedMotion();
  const [webglSupported, setWebglSupported] = React.useState(false);

  React.useEffect(() => {
    setWebglSupported(isWebGLAvailable());
  }, []);

  const fallback = (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-3xl bg-[#EFE8DB]">
      <img
        src={poster || '/images/dishes/grilled-steak.svg'}
        alt="Signature Plated Dish"
        className="h-full w-full object-cover"
      />
    </div>
  );

  if (!webglSupported || reducedMotion) {
    return fallback;
  }

  return (
    <WebGLErrorBoundary fallback={fallback}>
      <LazySignatureDishScene scrollProgress={scrollProgress} />
    </WebGLErrorBoundary>
  );
}