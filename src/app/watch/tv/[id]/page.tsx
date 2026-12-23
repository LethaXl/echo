import { notFound, redirect } from "next/navigation";
import ButtonLink from "@/components/ButtonLink";
import ViewerBackdrop from "@/components/viewer/ViewerBackdrop";
import ViewerFrame, { ViewerScreen } from "@/components/viewer/ViewerFrame";
import { parseRouteNumber, titleHref, watchEpisodeHref } from "@/lib/media-routes";
import { getTvShowDetails } from "@/lib/tmdb/details";
import { getFirstEpisode } from "@/lib/viewer/queries";
import { getResumeEpisode } from "@/lib/viewing-progress/show";
import { getWatchlistAccess } from "@/lib/watchlist/access";
import { getTitleViewingStatus } from "@/lib/viewing-status/queries";

// "Watch now" resumes an unfinished episode when possible; otherwise it opens the first available one.
export default async function WatchShowPage({ params }: PageProps<"/watch/tv/[id]">) {
  const showId = parseRouteNumber((await params).id);
  const show = showId === null ? null : await getTvShowDetails(showId);
  if (!show) notFound();

  const access = await getWatchlistAccess();
  const viewing = access.status === "member"
    ? await getTitleViewingStatus({ tmdbId: show.tmdbId, mediaType: "tv" })
    : { status: null };
  const resume =
    access.status === "member" && viewing.status !== "completed" ? await getResumeEpisode(show) : null;
  if (resume) {
    redirect(watchEpisodeHref(show.tmdbId, resume.seasonNumber, resume.episodeNumber));
  }

  const first = await getFirstEpisode(show);
  if (first) {
    redirect(watchEpisodeHref(show.tmdbId, first.seasonNumber, first.episode.episodeNumber));
  }

  return (
    <ViewerFrame backHref={titleHref(show)} backLabel={`Back to ${show.title}`}>
      <ViewerScreen backdrop={<ViewerBackdrop image={{ path: show.backdropPath, size: "w1280" }} />}>
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
          No episodes to watch yet
        </h1>
        <p className="mt-2 text-sm text-foreground/80 sm:text-base">
          TMDB doesn&apos;t list any aired episodes of {show.title}.
        </p>
        <ButtonLink href={titleHref(show)} variant="secondary" className="mt-6 bg-background/40">
          Back to {show.title}
        </ButtonLink>
      </ViewerScreen>
    </ViewerFrame>
  );
}
