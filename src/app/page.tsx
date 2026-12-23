import FormMessage from "@/components/forms/FormMessage";
import CinematicHero from "@/components/home/CinematicHero";
import { getHeroSlides, getMobileHeroSlides } from "@/lib/home/hero";
import { getWatchlistAccess } from "@/lib/watchlist/access";

export default async function Home({ searchParams }: PageProps<"/">) {
  const [{ accountDeleted }, access, slides, mobileSlides] = await Promise.all([
    searchParams,
    getWatchlistAccess(),
    getHeroSlides(),
    getMobileHeroSlides(),
  ]);
  const echoPlus = access.status === "member";
  const deleted = accountDeleted === "1";

  return (
    <div data-layout="wide" className="flex min-h-0 flex-1 flex-col">
      {deleted && (
        <div className="mb-6">
          <FormMessage state={{ status: "success", message: "Your account has been deleted." }} />
        </div>
      )}

      <CinematicHero slides={slides} mobileSlides={mobileSlides} echoPlus={echoPlus} />
    </div>
  );
}
