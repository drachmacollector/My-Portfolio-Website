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
      className="group flex flex-col justify-between gap-8 bg-ink px-6 py-7"
    >
      <span className="flex items-center justify-between gap-4">
        <Brand />
        <ArrowUpRight className="h-5 w-5 shrink-0 text-bone/50 transition-colors duration-300 group-hover:text-bone" />
      </span>
      <span className="flex min-w-0 items-end gap-5">
        {data.albumImageUrl ? (
          <img
            src={data.albumImageUrl}
            alt=""
            className={`h-20 w-20 shrink-0 animate-[spin_9s_linear_infinite] rounded-full object-cover motion-reduce:animate-none`}
          />
        ) : (
          <span
            aria-hidden="true"
            className="h-20 w-20 shrink-0 animate-[spin_9s_linear_infinite] rounded-full border border-bone/20 bg-[radial-gradient(circle,#0a0a0a_18%,#1c1c1c_20%,#111_60%)] motion-reduce:animate-none"
          />
        )}
        <span className="min-w-0">
          <span className="display block truncate text-[clamp(1.5rem,2.6vw,2.2rem)] transition-colors duration-300 group-hover:text-blood-hi">
            {data.title}
          </span>
          <span className="mt-1 flex items-center gap-2 truncate text-[0.92rem] text-bone/60">
            {data.artist} · On repeat
          </span>
        </span>
      </span>
    </a>
  );
};

export default NowPlaying;
