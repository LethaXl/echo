"use client";

import { useRef, useState } from "react";
import ButtonLink from "@/components/ButtonLink";
import { ArrowUpDownIcon, CircleCheckIcon, EyeIcon } from "@/components/icons";
import { ContentTypeToggle, FilterMenu, MenuOption } from "@/components/media/BrowseFilterBar";
import { RESULTS_GRID_CLASS_NAME } from "@/components/media/BrowseResultsSkeleton";
import MobileCollectionFilters from "@/components/media/MobileCollectionFilters";
import MediaSearchField from "@/components/media/MediaSearchField";
import ViewingStatusControl from "./ViewingStatusControl";
import ViewingLibraryCard from "./ViewingLibraryCard";
import { selectWatchlist, type WatchlistSort } from "@/lib/watchlist/model";
import type { ViewingCardItem } from "@/lib/viewing-progress/card-model";
import type { ContentType } from "@/lib/browse";

const VIEWING_SORTS = {
  recent: "Recently watched",
  oldest: "Oldest watched",
  az: "Title A–Z",
  newest: "Newest Release",
} as const;

export default function ViewingActivity({
  items,
  collection,
}: {
  items: ViewingCardItem[];
  collection: "watching" | "completed";
}) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<WatchlistSort>("recent");
  const [type, setType] = useState<ContentType>("all");
  const search = useRef<HTMLInputElement>(null);
  const shown = selectWatchlist(items, query, sort, type);
  const filtered = Boolean(query.trim()) || type !== "all";
  const heading = collection === "watching" ? "Watching" : "Completed";
  const EmptyIcon = collection === "watching" ? EyeIcon : CircleCheckIcon;

  function clearSearch() {
    setQuery("");
    search.current?.focus();
  }

  return (
    <section aria-labelledby="viewing-heading" className="pt-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-line pb-3">
        <div>
          <h2 id="viewing-heading" className="text-base/6 font-semibold tracking-tight">{heading}</h2>
          <p className="text-[13px]/5 text-muted tabular-nums">
            {filtered ? `${shown.length} of ` : ""}{items.length} {items.length === 1 ? "title" : "titles"}
          </p>
        </div>
        {items.length > 0 && (
          <div className="flex flex-wrap items-center gap-2.5 max-md:relative max-md:[&_input]:pr-28 max-md:[&_input:placeholder-shown]:pr-14 max-md:[&_button[aria-label^=Clear]]:right-14 max-md:grid max-md:w-full max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-2">
            <ContentTypeToggle value={type} onChange={setType} className="max-md:hidden" />
            <div role="search" aria-label={heading} className="w-60 max-w-full max-md:col-span-2 max-md:order-first max-md:min-w-0 max-md:w-full">
              <MediaSearchField
                inputRef={search}
                label={`Search ${heading.toLowerCase()} titles`}
                placeholder={`Search ${heading.toLowerCase()}`}
                value={query}
                onChange={setQuery}
                onClear={clearSearch}
              />
            </div>
            <FilterMenu
              icon={<ArrowUpDownIcon className="size-3.5" />}
              label="Sort"
              className="max-md:hidden"
              triggerClassName="max-md:[&>span:last-of-type]:hidden"
              value={VIEWING_SORTS[sort]}
              active
              align="right"
              panelClassName="w-50"
            >
              {(Object.keys(VIEWING_SORTS) as WatchlistSort[]).map((option) => (
                <MenuOption key={option} selected={sort === option} onSelect={() => setSort(option)}>
                  {VIEWING_SORTS[option]}
                </MenuOption>
              ))}
            </FilterMenu>
            <MobileCollectionFilters
              title={`Refine ${heading.toLowerCase()}`}
              type={type}
              sort={sort}
              defaultSort="recent"
              sorts={VIEWING_SORTS}
              onApply={(next) => {
                setType(next.type);
                setSort(next.sort);
              }}
            />
          </div>
        )}
      </div>
      <p role="status" className="sr-only">{shown.length} matching titles</p>
      {items.length === 0 ? (
        <div className="py-10 text-center">
          <EmptyIcon className="mx-auto size-6 text-accent" />
          <h3 className="mt-3 text-lg font-semibold tracking-tight">
            {collection === "watching" ? "Nothing in progress yet." : "Nothing completed yet."}
          </h3>
          <p className="mt-2 mb-5 text-sm text-muted">
            {collection === "watching"
              ? "Movies and shows you start watching will appear here."
              : "Your completed movies and shows will appear here."}
          </p>
          <ButtonLink href="/browse">Explore titles</ButtonLink>
        </div>
      ) : shown.length === 0 ? (
        <div className="py-10 text-center">
          <h3 className="text-lg font-semibold tracking-tight">No titles match your filters.</h3>
          <button
            type="button"
            className="mt-2 rounded-sm text-sm text-accent hover:underline"
            onClick={() => {
              setType("all");
              clearSearch();
            }}
          >
            Clear filters
          </button>
        </div>
      ) : (
        <ul className={RESULTS_GRID_CLASS_NAME}>
          {shown.map((item) => {
            const showPlaybackAction =
              collection === "watching" &&
              (item.playback.action === "resume" ||
                item.playback.action === "next" ||
                item.playback.action === "watch");
            return (
              <li key={item.entryId} className="min-w-0">
                <ViewingLibraryCard
                  item={item}
                  showPlaybackAction={showPlaybackAction}
                  titleAction={<ViewingStatusControl item={item} status={item.status} compact />}
                />
                {item.unavailable && (
                  <p className="mt-2 text-xs text-muted">Metadata unavailable. You can still clear this status.</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
