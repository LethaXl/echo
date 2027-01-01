import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { FilmIcon, PlayIcon } from "@/components/icons";
import { MEDIA_TYPES } from "@/components/media/media-types";
import { titleHref } from "@/lib/media-routes";
import { getTmdbImageUrl } from "@/lib/tmdb/images";
import type { ViewingCardItem } from "@/lib/viewing-progress/card-model";

const POSTER_SIZES =
  "(max-width: 767px) calc((100vw - 44px) / 2), (min-width: 96rem) 220px, (min-width: 80rem) 17vw, (min-width: 64rem) 20vw, 26vw";

export default function ViewingLibraryCard({
  item,
  titleAction,
  showPlaybackAction,
}: {
  item: ViewingCardItem;
  titleAction: ReactNode;
  showPlaybackAction: boolean;
}) {
  const posterUrl = getTmdbImageUrl(item.posterPath, "w342");
  const mediaType = MEDIA_TYPES[item.mediaType];
  const episodeInfo = [item.playback.episodeLabel, item.playback.episodeTitle].filter(Boolean).join(" · ");

  return (
    <div>
      <div className="relative aspect-[2/3] overflow-hidden rounded-md bg-elevated">
        <Link prefetch={false} href={titleHref(item)} aria-label={`View ${item.title}`} className="group absolute inset-0">
          {posterUrl ? (
            <Image src={posterUrl} alt="" fill sizes={POSTER_SIZES} className="object-cover transition duration-200 ease-out group-hover:scale-[1.02] group-hover:brightness-110" />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 border border-line px-3 text-center text-muted">
              <FilmIcon className="size-6 text-muted/60" />
              <span className="text-xs">No poster available</span>
            </div>
          )}
        </Link>
        {showPlaybackAction && (
          <Link prefetch={false}
            href={item.playback.href}
            className="absolute bottom-2.5 left-1/2 z-10 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-1 rounded-md bg-background/55 px-2 py-1 text-[11px] font-medium text-foreground ring-1 ring-line/70 backdrop-blur-sm transition-colors hover:bg-background/70 hover:ring-accent/50 max-md:bottom-2 max-md:px-1.5 max-md:text-[10px]"
          >
            <PlayIcon className="size-3 shrink-0 text-accent" />
            <span className="truncate">{item.playback.label}</span>
          </Link>
        )}
      </div>
      <div className="mt-2 flex items-center gap-2 max-md:mt-2.5 max-md:items-start">
        <div className="min-w-0 flex-1">
          <Link prefetch={false} href={titleHref(item)} className="block rounded-sm">
            <h3 className="truncate text-sm leading-7 font-medium text-foreground max-md:leading-5" title={item.title}>
              {item.title}
            </h3>
          </Link>
          <p className="mt-1 flex h-4 max-md:h-auto max-md:min-h-4 max-md:gap-x-1.5 max-md:text-[11px] items-center gap-2 text-xs text-muted">
            {item.year !== null && <span className="tabular-nums">{item.year}</span>}
            <span title={mediaType.label} className="flex">
              <mediaType.Icon className="size-3.5" />
              <span className="sr-only">{mediaType.label}</span>
            </span>
          </p>
          {episodeInfo && <p className="mt-1 truncate text-xs text-muted">{episodeInfo}</p>}
        </div>
        <div className="shrink-0">{titleAction}</div>
      </div>
    </div>
  );
}
