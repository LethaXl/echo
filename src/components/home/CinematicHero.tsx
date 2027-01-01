"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { getImageProps } from "next/image";
import Link from "next/link";
import ButtonLink from "@/components/ButtonLink";
import EchoPlus from "@/components/EchoPlus";
import { ArrowRightIcon, ChevronRightIcon } from "@/components/icons";
import { MEDIA_TYPES } from "@/components/media/media-types";
import { APP_NAME } from "@/lib/brand";
import type { HeroSlide } from "@/lib/home/hero";
import { titleHref } from "@/lib/media-routes";
import { getTmdbImageUrl } from "@/lib/tmdb/images";

const ROTATE_MS = 10_000;
const FADE_MS = 800;
const MOBILE_MEDIA = "(width < 48rem)";

function subscribeReducedMotion(onStoreChange: () => void) {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", onStoreChange);
  return () => media.removeEventListener("change", onStoreChange);
}

function getReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function slideIndexFor(index: number, length: number) {
  if (length === 0) return 0;
  return ((index % length) + length) % length;
}

function inLoadWindow(slideIndex: number, active: number, length: number) {
  if (length === 0) return false;
  const current = slideIndexFor(active, length);
  const next = (current + 1) % length;
  const previous = (current - 1 + length) % length;
  return slideIndex === current || slideIndex === next || slideIndex === previous;
}

function HeroCredit({ slide }: { slide: HeroSlide }) {
  const Icon = MEDIA_TYPES[slide.mediaType].Icon;
  return (
    <Link prefetch={false} href={titleHref(slide)} className="max-w-[18rem] text-right transition-colors hover:text-accent">
      <p className="flex items-center justify-end gap-1.5 text-xs leading-none font-semibold tracking-[0.08em] text-accent uppercase">
        <Icon className="size-3.5" />
        {MEDIA_TYPES[slide.mediaType].label}
      </p>
      <p className="mt-2 truncate text-2xl leading-[1.05] font-bold tracking-tight text-foreground max-md:text-xl">
        {slide.title}
      </p>
      {slide.year !== null && (
        <p className="mt-1 text-sm text-muted tabular-nums">{slide.year}</p>
      )}
    </Link>
  );
}

function HeroControls({
  slides,
  index,
  onShow,
}: {
  slides: HeroSlide[];
  index: number;
  onShow: (next: number) => void;
}) {
  if (slides.length < 2) return null;
  return (
    <div className="flex items-center">
      <button
        type="button"
        aria-label="Show previous background"
        onClick={() => onShow(index - 1)}
        className="flex size-6 items-center justify-center text-foreground/70 transition-colors hover:text-accent max-md:size-8"
      >
        <ChevronRightIcon className="size-3.5 rotate-180" />
      </button>
      <div className="flex items-center" role="tablist" aria-label="Featured backgrounds">
        {slides.map((slide, slideIndex) => (
          <button
            key={`${slide.mediaType}-${slide.tmdbId}`}
            type="button"
            role="tab"
            aria-selected={slideIndex === index}
            aria-label={`Show ${slide.title}`}
            onClick={() => onShow(slideIndex)}
            className="flex size-4 items-center justify-center max-md:size-5"
          >
            <span
              className={`rounded-full transition-colors duration-150 motion-reduce:transition-none ${
                slideIndex === index ? "size-1.5 bg-accent" : "size-1 bg-foreground/40 hover:bg-foreground/70"
              }`}
            />
          </button>
        ))}
      </div>
      <button
        type="button"
        aria-label="Show next background"
        onClick={() => onShow(index + 1)}
        className="flex size-6 items-center justify-center text-foreground/70 transition-colors hover:text-accent max-md:size-8"
      >
        <ChevronRightIcon className="size-3.5" />
      </button>
    </div>
  );
}

function HeroBackdrop({
  desktop,
  mobile,
  priority,
  desktopVisible,
  mobileVisible,
  reduceMotion,
}: {
  desktop: HeroSlide | undefined;
  mobile: HeroSlide | undefined;
  priority: boolean;
  desktopVisible: boolean;
  mobileVisible: boolean;
  reduceMotion: boolean;
}) {
  const desktopUrl = desktop ? getTmdbImageUrl(desktop.backdropPath, desktop.imageSize) : null;
  const mobileUrl = mobile ? getTmdbImageUrl(mobile.backdropPath, mobile.imageSize) : null;
  const fallbackUrl = desktopUrl ?? mobileUrl;
  if (!fallbackUrl) return null;

  const imageProps = {
    alt: "",
    fill: true,
    sizes: "(max-width: 88rem) 100vw, 88rem",
    loading: "lazy" as const,
    fetchPriority: priority ? ("high" as const) : ("auto" as const),
  };
  const mobileProps = mobileUrl ? getImageProps({ ...imageProps, src: mobileUrl }).props : null;
  const { props: desktopProps } = getImageProps({
    ...imageProps,
    src: desktopUrl ?? fallbackUrl,
  });
  const mobileSrcSet = mobileProps?.srcSet || mobileUrl;

  return (
    <picture
      className={`absolute inset-0 transition-opacity ease-out ${
        mobileVisible ? "max-md:opacity-100" : "max-md:opacity-0"
      } ${desktopVisible ? "md:opacity-100" : "md:opacity-0"}`}
      style={{ transitionDuration: reduceMotion ? "0ms" : `${FADE_MS}ms` }}
    >
      {mobileSrcSet && <source media={MOBILE_MEDIA} srcSet={mobileSrcSet} />}
      {/* Art direction needs a picture/img pair so each viewport loads one backdrop. */}
      <img
        {...desktopProps}
        alt=""
        className="absolute inset-0 h-full w-full object-cover max-md:object-center md:[object-position:var(--hero-pos)]"
        style={{
          ...desktopProps.style,
          ["--hero-pos" as string]: desktop?.objectPosition ?? "center",
        }}
      />
    </picture>
  );
}

export default function CinematicHero({
  slides,
  mobileSlides,
  echoPlus,
}: {
  slides: HeroSlide[];
  mobileSlides: HeroSlide[];
  echoPlus: boolean;
}) {
  const phoneSlides = mobileSlides.length > 0 ? mobileSlides : slides;
  const [index, setIndex] = useState(0);
  const reduceMotion = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => false);
  const desktopIndex = slideIndexFor(index, slides.length);
  const mobileIndex = slideIndexFor(index, phoneSlides.length);
  const desktopActive = slides[desktopIndex];
  const mobileActive = phoneSlides[mobileIndex];
  const slideCount = Math.max(slides.length, phoneSlides.length);

  function showSlide(next: number) {
    setIndex(next);
  }

  useEffect(() => {
    if (slideCount < 2 || reduceMotion) return;

    let timer = 0;
    const stop = () => window.clearInterval(timer);
    const start = () => {
      stop();
      if (document.hidden) return;
      timer = window.setInterval(() => {
        setIndex((current) => current + 1);
      }, ROTATE_MS);
    };

    start();
    document.addEventListener("visibilitychange", start);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", start);
    };
  }, [reduceMotion, slideCount]);

  return (
    <section className="relative isolate mx-auto flex min-h-[28rem] w-full max-w-[88rem] flex-1 flex-col overflow-hidden rounded-lg border border-line max-md:min-h-[32rem] md:w-[calc(100%-2.5rem)]">
      <div className="absolute inset-0 bg-background">
        {Array.from({ length: slideCount }, (_, slideIndex) => {
          const desktop = slides[slideIndex];
          const mobile = phoneSlides[slideIndex];
          if (
            !inLoadWindow(slideIndex, desktopIndex, slides.length) &&
            !inLoadWindow(slideIndex, mobileIndex, phoneSlides.length)
          ) {
            return null;
          }
          return (
            <HeroBackdrop
              key={`${desktop?.mediaType ?? "none"}-${desktop?.tmdbId ?? "none"}-${mobile?.mediaType ?? "none"}-${mobile?.tmdbId ?? "none"}`}
              desktop={desktop}
              mobile={mobile}
              priority={slideIndex === 0}
              desktopVisible={slideIndex === desktopIndex}
              mobileVisible={slideIndex === mobileIndex}
              reduceMotion={reduceMotion}
            />
          );
        })}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,var(--color-background)_0%,color-mix(in_oklab,var(--color-background)_52%,transparent)_28%,color-mix(in_oklab,var(--color-background)_12%,transparent)_52%,transparent_68%,color-mix(in_oklab,var(--color-background)_42%,transparent)_88%,var(--color-background)_100%),linear-gradient(to_bottom,var(--color-background)_0%,transparent_16%,transparent_78%,color-mix(in_oklab,var(--color-background)_82%,transparent)_100%)] max-md:bg-[linear-gradient(to_right,color-mix(in_oklab,var(--color-background)_82%,transparent)_0%,color-mix(in_oklab,var(--color-background)_46%,transparent)_42%,color-mix(in_oklab,var(--color-background)_14%,transparent)_74%,color-mix(in_oklab,var(--color-background)_40%,transparent)_100%),linear-gradient(to_bottom,var(--color-background)_0%,transparent_16%,transparent_72%,color-mix(in_oklab,var(--color-background)_80%,transparent)_100%)]" />
      </div>

      <div className="relative z-10 flex w-full flex-1 flex-col justify-center px-5 py-12 md:px-10 md:py-16">
        <div className="max-w-xl">
          <p className="text-xs leading-none font-semibold tracking-[0.08em] text-accent uppercase">
            Welcome to {APP_NAME}
          </p>
          <h1 className="mt-3 text-[3rem] leading-[1.05] font-bold tracking-tight text-balance text-foreground max-md:mt-2 max-md:text-[clamp(1.75rem,8vw,2.35rem)] max-md:leading-[1.12]">
            Find what you&apos;ll watch next.
          </h1>
          <p className="mt-4 max-w-md text-[1.0625rem] leading-[1.6] font-normal text-foreground/80 max-md:mt-3 max-md:text-[15px] max-md:leading-relaxed">
            Browse movies and shows, explore the details and discover where your next watch leads.
          </p>
          <div className="mt-7 flex items-center gap-3 max-md:mt-5 max-md:flex-wrap max-md:gap-2 max-[23rem]:flex-col max-[23rem]:items-stretch">
            <ButtonLink prefetch={false} href="/browse" size="lg" className="group max-md:px-4 max-md:whitespace-nowrap max-[23rem]:w-full">
              Start browsing
              <ArrowRightIcon className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </ButtonLink>
            {!echoPlus && (
              <ButtonLink prefetch={false}
                href="/plans"
                variant="secondary"
                size="lg"
                className="bg-background/50 max-md:px-4 max-md:whitespace-nowrap max-[23rem]:w-full"
              >
                <span>
                  Explore <EchoPlus />
                </span>
              </ButtonLink>
            )}
          </div>
        </div>
      </div>

      {(desktopActive || mobileActive) && (
        <div className="absolute right-4 bottom-4 z-10 flex flex-col items-end gap-2 md:right-6 md:bottom-5">
          {desktopActive && (
            <div className="flex flex-col items-end gap-2 max-md:hidden">
              <HeroCredit slide={desktopActive} />
              <HeroControls slides={slides} index={desktopIndex} onShow={showSlide} />
            </div>
          )}
          {mobileActive && (
            <div className="flex flex-col items-end gap-2 md:hidden">
              <HeroCredit slide={mobileActive} />
              <HeroControls slides={phoneSlides} index={mobileIndex} onShow={showSlide} />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
