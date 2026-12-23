import scrollStyles from "@/components/media/MobileScroll.module.css";
import { UserIcon } from "@/components/icons";
import TmdbImage from "@/components/details/TmdbImage";
import type { CastMember } from "@/types/media";

function CastParen({ side }: { side: "left" | "right" }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 8 20"
      className="h-5 w-2 text-accent"
    >
      <path
        d={side === "left" ? "M6.25 2.25Q1.5 10 6.25 17.75" : "M1.75 2.25Q6.5 10 1.75 17.75"}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function CastList({ cast, headingId = "cast-heading" }: { cast: CastMember[]; headingId?: string }) {
  if (cast.length === 0) return null;

  return (
    <section aria-labelledby={headingId}>
      <div className="mb-5 flex items-center gap-1.5 max-md:mb-3">
        <CastParen side="left" />
        <h2 id={headingId} className="text-xl font-semibold tracking-tight">
          Cast
        </h2>
        <CastParen side="right" />
      </div>
      <ul className={`${scrollStyles.scroller} -mx-1 flex gap-6 overflow-x-auto px-1 pt-1 pb-2 [scrollbar-width:thin] max-md:gap-3 max-md:overscroll-x-contain`}>
        {cast.map((member) => (
          <li key={member.id} className="w-28 shrink-0 text-center max-md:w-[clamp(5rem,25vw,6rem)]">
            <TmdbImage
              path={member.profilePath}
              size="w185"
              sizes="(max-width: 767px) 96px, 7rem"
              shape="circle"
              className="mx-auto size-28 max-md:aspect-square max-md:h-auto max-md:w-full ring-1 ring-line"
              imageClassName="object-[center_20%]"
              fallback={<UserIcon className="size-8" />}
            />
            <p className="mt-3 max-md:mt-2 truncate text-sm max-md:text-xs font-medium" title={member.name}>
              {member.name}
            </p>
            {member.character && (
              <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-muted" title={member.character}>
                {member.character}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
