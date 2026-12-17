'use client';

import { Children, useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { A11y, Autoplay, EffectFade, Keyboard, Navigation, Pagination } from 'swiper/modules';
import type { Swiper as SwiperInstance, SwiperOptions } from 'swiper/types';
import 'swiper/css';
import 'swiper/css/effect-fade';
import 'swiper/css/navigation';
import 'swiper/css/pagination';

export type SliderProps = {
  children: ReactNode;
  effect?: 'fade' | 'slide';
  autoplay?: boolean;
  delay?: number;
  loop?: boolean;
  arrows?: boolean;
  /** Put the arrows beside the slides instead of on top of them. */
  arrowsOutside?: boolean;
  dots?: boolean;
  slidesPerView?: number;
  spaceBetween?: number;
  breakpoints?: SwiperOptions['breakpoints'];
  className?: string;
  ariaLabel: string;
};

/** Used until the CSS values are read, so the first slide follows these. Keep equal to --slider-* in styles/theme.css. */
const DEFAULT_FADE_MS = 3000;
const DEFAULT_DELAY_MS = 7000;

/** Read a CSS time as milliseconds. The production build shortens "5000ms" to "5s", so both units are handled. */
function cssMs(name: string, fallback: number): number {
  if (typeof window === 'undefined') return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const amount = parseFloat(value);
  return (value.endsWith('ms') ? amount : amount * 1000) || fallback;
}

/** Base slider (Swiper). Autoplay pauses on hover and is disabled for reduced-motion users. */
export function Slider({
  children,
  effect = 'slide',
  autoplay = false,
  delay,
  loop = false,
  arrows = true,
  arrowsOutside = false,
  dots = false,
  slidesPerView = 1,
  spaceBetween = 16,
  breakpoints,
  className,
  ariaLabel,
}: SliderProps) {
  const [reducedMotion, setReducedMotion] = useState(false);
  const [timing, setTiming] = useState({ fade: DEFAULT_FADE_MS, delay: delay ?? DEFAULT_DELAY_MS });

  useEffect(() => {
    setReducedMotion(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    setTiming({ fade: cssMs('--slider-fade-duration', DEFAULT_FADE_MS), delay: delay ?? cssMs('--slider-autoplay-delay', DEFAULT_DELAY_MS) });
  }, [delay]);

  const slides = Children.toArray(children);
  const canLoop = loop && slides.length > 1;
  const hasArrows = arrows && slides.length > 1;
  const outside = hasArrows && arrowsOutside;
  const navId = `slider-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const canAutoplay = autoplay && !reducedMotion && slides.length > 1;
  const swiperRef = useRef<SwiperInstance | null>(null);

  const swiper = (
    <Swiper
      onSwiper={(s) => {
        swiperRef.current = s;
      }}
      modules={[A11y, Autoplay, EffectFade, Keyboard, Navigation, Pagination]}
      effect={effect}
      fadeEffect={effect === 'fade' ? { crossFade: true } : undefined}
      speed={effect === 'fade' ? timing.fade : 500}
      autoplay={canAutoplay ? { delay: timing.delay, pauseOnMouseEnter: !outside, disableOnInteraction: false } : false}
      loop={canLoop}
      navigation={outside ? { prevEl: `#${navId}-prev`, nextEl: `#${navId}-next` } : hasArrows}
      pagination={dots && slides.length > 1 ? { clickable: true } : false}
      keyboard={{ enabled: true }}
      a11y={{ enabled: true }}
      slidesPerView={slidesPerView}
      spaceBetween={spaceBetween}
      breakpoints={breakpoints}
      className={className}
      aria-label={ariaLabel}
      style={
        {
          '--swiper-navigation-color': 'var(--color-primary)',
          '--swiper-navigation-size': '22px',
        } as React.CSSProperties
      }
    >
      {slides.map((child, i) => (
        <SwiperSlide key={i}>{child}</SwiperSlide>
      ))}
    </Swiper>
  );

  if (!outside) return swiper;

  // Outside arrows are not part of Swiper's own hover area, so hold autoplay here for slides and arrows together.
  // Otherwise the slides could move on their own while the mouse is on an arrow.
  const holdAutoplay = (hold: boolean) => (e: PointerEvent) => {
    const s = swiperRef.current;
    if (e.pointerType !== 'mouse' || !canAutoplay || !s || s.destroyed) return;
    if (hold) s.autoplay.stop();
    else s.autoplay.start();
  };

  // Phones: the slides are inset to make room. Wider screens: the arrows sit in the page's side margin.
  const arrowClass =
    'absolute top-[calc(50%-18px)] z-10 flex h-11 w-8 -translate-y-1/2 cursor-pointer items-center justify-center text-primary disabled:cursor-default disabled:opacity-35';
  return (
    <div className="relative px-6 md:px-0" onPointerEnter={holdAutoplay(true)} onPointerLeave={holdAutoplay(false)}>
      <button type="button" id={`${navId}-prev`} aria-label="Previous slide" className={`${arrowClass} -left-3 md:-left-10`}>
        <ChevronLeft className="h-7 w-7" strokeWidth={1.5} aria-hidden />
      </button>
      {swiper}
      <button type="button" id={`${navId}-next`} aria-label="Next slide" className={`${arrowClass} -right-3 md:-right-10`}>
        <ChevronRight className="h-7 w-7" strokeWidth={1.5} aria-hidden />
      </button>
    </div>
  );
}
