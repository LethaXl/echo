import Image from "next/image";
import { APP_NAME } from "@/lib/brand";

export default function Footer() {
  return (
    <footer className="border-t border-line text-center text-xs text-muted">
      <div className="mx-auto flex max-w-6xl items-center justify-center gap-2 px-8 py-3 max-md:px-4">
        <Image
          src="/echo-logo.png"
          alt={APP_NAME}
          width={447}
          height={160}
          className="h-6 w-auto"
        />
        <span>Powered by</span>
        <a
          href="https://www.themoviedb.org/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex rounded-sm"
        >
          <Image
            src="/tmdb-logo.svg"
            alt="TMDB"
            width={273}
            height={36}
            className="h-3.5 w-auto"
          />
        </a>
      </div>
    </footer>
  );
}
