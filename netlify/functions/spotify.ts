// Picks a "song of the moment" from a public Spotify playlist. No API key, no
// OAuth, no Premium: track titles come from the playlist's public embed page and
// album art from Spotify's keyless oEmbed endpoint.
//
// The pick changes every ROTATE_HOURS and is the same for every visitor
// (deterministic from the current time slot), so no storage is needed.
const PLAYLIST_ID = '1lGJyexyKqRQhixP7g2tyD';
const ROTATE_HOURS = 4.5;

interface Track {
  uri: string;
  title: string;
  subtitle: string;
}

const json = (statusCode: number, body: unknown, maxAge = 300) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${maxAge}` },
  body: JSON.stringify(body),
});

/** mulberry32: small seeded PRNG so a given time slot always yields the same pick. */
const seeded = (seed: number) => {
  let a = seed >>> 0;
  a = (a + 0x6d2b79f5) >>> 0;
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

async function getTracks(): Promise<Track[]> {
  const res = await fetch(`https://open.spotify.com/embed/playlist/${PLAYLIST_ID}`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; portfolio-bot)' },
  });
  if (!res.ok) throw new Error(`embed ${res.status}`);
  const html = await res.text();
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s);
  if (!m) throw new Error('embed data not found');
  const list = JSON.parse(m[1])?.props?.pageProps?.state?.data?.entity?.trackList;
  if (!Array.isArray(list)) throw new Error('trackList missing');
  return list.filter((t: Track) => t.uri?.startsWith('spotify:track:') && t.title);
}

async function getArt(trackId: string): Promise<string> {
  try {
    const res = await fetch(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/track/${trackId}`)}`,
    );
    if (!res.ok) return '';
    return (await res.json()).thumbnail_url ?? '';
  } catch {
    return '';
  }
}

export const handler = async () => {
  try {
    const tracks = await getTracks();
    if (!tracks.length) return json(502, { error: 'Playlist is empty or private' }, 60);

    const slot = Math.floor(Date.now() / (ROTATE_HOURS * 3600 * 1000));
    const track = tracks[Math.floor(seeded(slot) * tracks.length)];
    const id = track.uri.split(':')[2];

    return json(200, {
      title: track.title,
      artist: track.subtitle,
      albumImageUrl: await getArt(id),
      songUrl: `https://open.spotify.com/track/${id}`,
    });
  } catch (error) {
    console.error('Spotify playlist error:', error);
    return json(500, { error: 'Failed to fetch playlist' }, 60);
  }
};
