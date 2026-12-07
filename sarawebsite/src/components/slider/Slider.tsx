'use client';

import { Children, useEffect, useState, type ReactNode } from 'react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { A11y, Autoplay, EffectFade, Keyboard, Navigation, Pagination } from 'swiper/modules';
import type { SwiperOptions } from 'swiper/types';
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
  dots?: boolean;
  slidesPerView?: number;
  spaceBetween?: number;
  breakpoints?: SwiperOptions['breakpoints'];
  className?: string;
  ariaLabel: string;
};

function cssMs(name: string, fallback: number): number {
  if (typeof window === 'undefined') return fallback;
  return parseInt(getComputedStyle(document.documentElement).getPropertyValue(name)) || fallback;
}

/** Base slider (Swiper). Autoplay pauses on hover and is disabled for reduced-motion users. */
export function Slider({
  children,
  effect = 'slide',
  autoplay = false,
  delay,
  loop = false,
  arrows = true,
  dots = false,
  slidesPerView = 1,
  spaceBetween = 16,
  breakpoints,
  className,
  ariaLabel,
}: SliderProps) {
  const [reducedMotion, setReducedMotion] = useState(false);
  const [timing, setTiming] = useState({ fade: 1000, delay: delay ?? 5000 });

  useEffect(() => {
    setReducedMotion(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    setTiming({ fade: cssMs('--slider-fade-duration', 1000), delay: delay ?? cssMs('--slider-autoplay-delay', 5000) });
  }, [delay]);

  const slides = Children.toArray(children);
  const canLoop = loop && slides.length > 1;

  return (
    <Swiper
      modules={[A11y, Autoplay, EffectFade, Keyboard, Navigation, Pagination]}
      effect={effect}
      fadeEffect={effect === 'fade' ? { crossFade: true } : undefined}
      speed={effect === 'fade' ? timing.fade : 500}
      autoplay={autoplay && !reducedMotion && slides.length > 1 ? { delay: timing.delay, pauseOnMouseEnter: true, disableOnInteraction: false } : false}
      loop={canLoop}
      navigation={arrows && slides.length > 1}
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
}
