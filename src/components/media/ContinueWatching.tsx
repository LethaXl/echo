"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDownIcon, FilmIcon, PlayIcon } from "@/components/icons";
import TmdbImage from "@/components/details/TmdbImage";
import type { ViewingCardItem } from "@/lib/viewing-progress/card-model";
import scrollStyles from "./MobileScroll.module.css";

const COLUMNS_CLASS_NAME = "[--cols:2] max-md:[--cols:1.35] md:[--cols:3] lg:[--cols:4] xl:[--cols:5]";

export default function ContinueWatching({ items }: { items: ViewingCardItem[] }) {
  const headingId = useId();
  const scrollerRef = useRef<HTMLUListElement>(null);
  const [canScroll, setCanScroll] = useState({ back: false, forward: false });

  function updateScrollState() {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const back = scroller.scrollLeft > 4;
    const forward = scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 4;
    setCanScroll((current) =>
      current.back === back && current.forward === forward ? current : { back, forward },
    );
  }

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const observer = new ResizeObserver(updateScrollState);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, []);

  function scrollByPage(direction: 1 | -1) {
    const scroller = scrollerRef.current;
    const firstCard = scroller?.firstElementChild;
    if (!scroller || !(firstCard instanceof HTMLElement)) return;
    const gap = Number.parseFloat(getComputedStyle(scroller).columnGap) || 0;
    const step = firstCard.offsetWidth + gap;
    const cardsPerPage = Math.max(1, Math.floor((scroller.clientWidth + gap) / step));
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scroller.scrollBy({
      left: direction * cardsPerPage * step,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }

  const arrowClassName =
    "flex h-14 w-8 items-center justify-center rounded-md border border-line bg-elevated text-muted transition-colors duration-150 hover:border-accent/50 hover:text-accent focus-visible:border-accent/50 focus-visible:text-accent";

  return (
    <section aria-labelledby={headingId}>
      <div className="mb-3 flex items-end justify-between gap-4">
        <h2 id={headingId} className="text-xl font-semibold tracking-tight">
          Continue Watching
        </h2>
        <Link prefetch={false} href="/cave?tab=watching" className="text-sm font-medium text-muted transition-colors hover:text-accent">
          View All
        </Link>
      </div>
      <div className="group/row relative">
        <ul
          ref={scrollerRef}
          tabIndex={0}
          aria-label="Continue watching titles"
          onScroll={updateScrollState}
          className={`${scrollStyles.scroller} -mx-1 -my-2 flex snap-x snap-mandatory scroll-px-1 gap-5 max-md:gap-2 max-md:overscroll-x-contain overflow-x-auto px-1 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${COLUMNS_CLASS_NAME}`}
        >
          {items.map((item) => {
            const imagePath = item.stillPath ?? item.backdropPath ?? item.posterPath;
            const episodeInfo = [item.playback.episodeLabel, item.playback.episodeTitle].filter(Boolean).join(" · ");
            const showAction = item.playback.action === "resume" || item.playback.action === "next";
            return (
              <li
                key={`${item.mediaType}-${item.tmdbId}`}
                className="w-[calc((100%-(var(--cols)-1)*1.25rem)/var(--cols))] shrink-0 snap-start max-md:w-[calc((100%-0.5rem)/1.35)]"
              >
                <div className="relative aspect-video overflow-hidden rounded-md bg-elevated ring-1 ring-line">
                  <Link prefetch={false} href={`/${item.mediaType}/${item.tmdbId}`} aria-label={`View ${item.title}`} className="group absolute inset-0">
                    <TmdbImage
                      path={imagePath}
                      size={item.stillPath || item.backdropPath ? "w780" : "w342"}
                      sizes="(max-width: 767px) 72vw, (min-width: 80rem) 18vw, (min-width: 64rem) 22vw, 30vw"
                      className="h-full w-full"
                      imageClassName="transition duration-200 group-hover:brightness-110"
                      fallback={<FilmIcon className="size-6 text-muted/60" />}
                    />
                  </Link>
                  {showAction && (
                    <Link prefetch={false}
                      href={item.playback.href}
                      className="absolute bottom-2.5 left-1/2 z-10 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-1 rounded-md bg-background/55 px-2 py-1 text-[11px] font-medium text-foreground ring-1 ring-line/70 backdrop-blur-sm transition-colors hover:bg-background/70 hover:ring-accent/50 max-md:bottom-2 max-md:px-1.5 max-md:text-[10px]"
                    >
                      <PlayIcon className="size-3 shrink-0 text-accent" />
                      <span className="truncate">{item.playback.label}</span>
                    </Link>
                  )}
                </div>
                <Link prefetch={false} href={`/${item.mediaType}/${item.tmdbId}`} className="mt-2 block rounded-sm">
                  <h3 className="truncate text-sm font-medium text-foreground" title={item.title}>
                    {item.title}
                  </h3>
                </Link>
                {episodeInfo && <p className="mt-1 truncate text-xs text-muted">{episodeInfo}</p>}
              </li>
            );
          })}
        </ul>
        {canScroll.back && (
          <div className="absolute top-0 bottom-[3.25rem] left-0 hidden -translate-x-1/2 items-center md:flex">
            <button type="button" aria-label="Scroll Continue Watching back" onClick={() => scrollByPage(-1)} className={arrowClassName}>
              <ChevronDownIcon className="size-4 rotate-90" />
            </button>
          </div>
        )}
        {canScroll.forward && (
          <div className="absolute top-0 bottom-[3.25rem] right-0 hidden translate-x-1/2 items-center md:flex">
            <button type="button" aria-label="Scroll Continue Watching forward" onClick={() => scrollByPage(1)} className={arrowClassName}>
              <ChevronDownIcon className="size-4 -rotate-90" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
