import { useEffect, useState } from "react";
import { ArrowUpRight, SpotifyLogo } from "@/components/Icons";

const Brand = () => (
  <span className="flex items-center gap-2.5 text-[#1ed760]">
    <SpotifyLogo className="h-7 w-7" />
    <span className="text-[1.05rem] tracking-tight">Spotify</span>
  </span>
);

interface SpotifyData {
  title: string;
  artist: string;
  albumImageUrl: string;
  songUrl: string;
}

/** Fetches the current pick from my playlist (rotates every ~4.5h server-side). */
const NowPlaying = () => {
  const [data, setData] = useState<SpotifyData | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");

  useEffect(() => {
    const c = new AbortController();
    (async () => {
      try {
        const res = await fetch("/.netlify/functions/spotify", { signal: c.signal });
        if (!res.ok) throw new Error(String(res.status));
        const json = await res.json();
        if (json?.title) {
          setData(json);
          setState("ok");
        } else setState("error");
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
        setState("error");
      }
    })();
    return () => c.abort();
  }, []);

  if (state !== "ok" || !data) {
    return (
      <div className="flex flex-col justify-between gap-8 bg-ink px-6 py-7">
        <Brand />
        <span className="text-[1.05rem] text-bone/60">
          {state === "loading" ? "Picking a song…" : "Couldn't load a song right now."}
        </span>
      </div>
    );
  }

  return (
    <a
      href={data.songUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex min-w-0 flex-col justify-between gap-8 bg-ink px-6 py-7"
    >
      <span className="flex items-center justify-between gap-4">
        <Brand />
        <ArrowUpRight className="h-5 w-5 shrink-0 text-bone/50 transition-colors duration-300 group-hover:text-bone" />
      </span>
      <span className="flex min-w-0 items-center gap-6">
        <span className="vinyl h-[clamp(8rem,11vw,10.5rem)] w-[clamp(8rem,11vw,10.5rem)] shrink-0 motion-reduce:animate-none">
          {data.albumImageUrl && (
            <img src={data.albumImageUrl} alt="" className="h-full w-full rounded-full object-cover" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="display line-clamp-3 block text-balance break-words text-[clamp(1.4rem,2.1vw,2rem)] leading-[1.08] transition-colors duration-300 group-hover:text-blood-hi">
            {data.title}
          </span>
          <span className="mt-2 block text-[0.92rem] text-bone/60">{data.artist} · On repeat</span>
        </span>
      </span>
    </a>
  );
};

export default NowPlaying;
