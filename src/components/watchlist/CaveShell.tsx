import type { ReactNode } from "react";
import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import BrowseResultsSkeleton from "@/components/media/BrowseResultsSkeleton";

export function WatchlistSkeleton() {
  return (
    <div className="pt-4">
      <BrowseResultsSkeleton count={7} />
    </div>
  );
}

/** No auth or network work here: the shell also serves as the prefetched loading UI. */
export type CaveTab = "watchlist" | "watching" | "completed" | "ratings";

const CAVE_SECTIONS = [
  { key: "watchlist", label: "Watchlist", href: "/cave" },
  { key: "watching", label: "Watching", href: "/cave?tab=watching" },
  { key: "completed", label: "Completed", href: "/cave?tab=completed" },
  { key: "ratings", label: "My Ratings", href: "/cave?tab=ratings" },
] as const;

export default function CaveShell({ children, tab = "watchlist" }: { children: ReactNode; tab?: CaveTab }) {
  const sectionId =
    tab === "watchlist" ? "watchlist" : tab === "watching" ? "watching" : tab === "completed" ? "completed" : "my-ratings";

  return (
    <div data-layout="wide" className="pt-2 pb-8">
      <PageHeader
        eyebrow="Cave"
        title="A place to call your own."
        description="Your watchlist, your ratings and everything worth revisiting."
      />
      <nav aria-label="Cave sections" className="mt-6 flex flex-wrap items-center gap-x-7 max-md:w-full max-md:flex-nowrap max-md:justify-between max-md:gap-x-1 max-md:overflow-x-hidden border-b border-line text-[15px] max-md:text-[13px]">
        {CAVE_SECTIONS.map((section) => (
          <Link prefetch={false} key={section.key} href={section.href} scroll={false} aria-current={tab === section.key ? "page" : undefined}
            className={`flex h-11 items-center gap-2 max-md:min-w-0 max-md:flex-1 max-md:justify-center max-md:gap-1 border-b-2 transition-colors ${tab === section.key ? "border-accent font-semibold text-foreground" : "border-transparent font-medium text-muted hover:text-foreground"}`}>
            <span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full max-md:hidden ${tab === section.key ? "bg-accent" : "bg-muted/50"}`} />
            <span className="max-md:truncate">{section.label}</span>
          </Link>
        ))}
      </nav>
      <div id={sectionId} className="scroll-mt-6">{children}</div>
    </div>
  );
}
