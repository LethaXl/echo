import "server-only";
import { getMovieDetails, getTvShowDetails } from "@/lib/tmdb/details";
import type { TmdbImageSize } from "@/lib/tmdb/images";
import type { MediaType } from "@/types/media";

export type HeroSlide = {
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  year: number | null;
  backdropPath: string;
  imageSize: TmdbImageSize;
  objectPosition: string;
};

type HeroTitle = {
  mediaType: MediaType;
  tmdbId: number;
  backdropPath: string;
  imageSize: TmdbImageSize;
  objectPosition: string;
};

const HERO_TITLES: HeroTitle[] = [
  {
    mediaType: "tv",
    tmdbId: 1396,
    backdropPath: "/84XPpjGvxNyExjSuLQe0SzioErt.jpg",
    imageSize: "w1280",
    objectPosition: "82% center",
  },
  {
    mediaType: "movie",
    tmdbId: 240,
    backdropPath: "/oo4PVK6AyLZN49BokxDFGyclN86.jpg",
    imageSize: "w1280",
    objectPosition: "78% center",
  },
  {
    mediaType: "tv",
    tmdbId: 1398,
    backdropPath: "/lNpkvX2s8LGB0mjGODMT4o6Up7j.jpg",
    imageSize: "w1280",
    objectPosition: "78% center",
  },
  {
    mediaType: "movie",
    tmdbId: 11324,
    backdropPath: "/jCAtxJHGWZkVaBPhxc8XuR5YgJp.jpg",
    imageSize: "w1280",
    objectPosition: "82% center",
  },
];

/** Portrait art for phones, matched to the mobile homepage slides. */
const MOBILE_HERO_TITLES: HeroTitle[] = [
  {
    mediaType: "tv",
    tmdbId: 60059,
    backdropPath: "/rbNc44otT6VRd7QpxqlUAMyByaQ.jpg",
    imageSize: "w780",
    objectPosition: "center",
  },
  {
    mediaType: "movie",
    tmdbId: 335984,
    backdropPath: "/fNVa05Jn1w26us4qnVcIybI1c4s.jpg",
    imageSize: "w780",
    objectPosition: "center",
  },
  {
    mediaType: "movie",
    tmdbId: 157336,
    backdropPath: "/9DydKQbpAgsksnG3BvuVlV28VIs.jpg",
    imageSize: "w780",
    objectPosition: "center",
  },
  {
    mediaType: "tv",
    tmdbId: 95396,
    backdropPath: "/rDFpBfO70Z8UyXDvmXeGy486NLm.jpg",
    imageSize: "w780",
    objectPosition: "center",
  },
];

async function resolveHeroSlides(titles: HeroTitle[]): Promise<HeroSlide[]> {
  const slides = await Promise.all(
    titles.map(async (item) => {
      const details =
        item.mediaType === "movie"
          ? await getMovieDetails(item.tmdbId)
          : await getTvShowDetails(item.tmdbId);
      if (!details) return null;
      return {
        tmdbId: item.tmdbId,
        mediaType: item.mediaType,
        title: details.title,
        year: details.year,
        backdropPath: item.backdropPath,
        imageSize: item.imageSize,
        objectPosition: item.objectPosition,
      } satisfies HeroSlide;
    }),
  );

  return slides.filter((slide): slide is HeroSlide => slide !== null);
}

/** Visible homepage titles with curated TMDB landscape backdrops. */
export async function getHeroSlides(): Promise<HeroSlide[]> {
  return resolveHeroSlides(HERO_TITLES);
}

/** Visible phone titles with the portrait backdrops used below the md breakpoint. */
export async function getMobileHeroSlides(): Promise<HeroSlide[]> {
  return resolveHeroSlides(MOBILE_HERO_TITLES);
}
