// Now-playing / last-played via Last.fm (free). Last.fm scrobbles from Spotify,
// so no Spotify Premium or OAuth is needed. Needs LASTFM_API_KEY and LASTFM_USER.
const API_KEY = process.env.LASTFM_API_KEY;
const USER = process.env.LASTFM_USER;

const ENDPOINT = 'https://ws.audioscrobbler.com/2.0/';
// Last.fm serves this hash when a track has no real artwork.
const PLACEHOLDER = '2a96cbd8b46e442fc41c2b86b821562f';

const json = (statusCode: number, body: unknown) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=30' },
  body: JSON.stringify(body),
});

export const handler = async () => {
  if (!API_KEY || !USER) {
    console.error('Missing LASTFM_API_KEY or LASTFM_USER');
    return json(503, { error: 'Last.fm not configured' });
  }

  try {
    const url = `${ENDPOINT}?method=user.getrecenttracks&user=${encodeURIComponent(USER)}&api_key=${API_KEY}&format=json&limit=1`;
    const res = await fetch(url);
    const data = await res.json();

    if (!res.ok || data.error) {
      console.error('Last.fm error:', data.error, data.message);
      return json(502, { error: 'Last.fm request failed' });
    }

    const raw = data.recenttracks?.track;
    const track = Array.isArray(raw) ? raw[0] : raw;
    if (!track) return json(204, {});

    const images: { size: string; '#text': string }[] = track.image ?? [];
    const art = [...images].reverse().find((i) => i['#text'] && !i['#text'].includes(PLACEHOLDER));

    return json(200, {
      isPlaying: track['@attr']?.nowplaying === 'true',
      title: track.name,
      artist: track.artist?.['#text'] ?? '',
      albumImageUrl: art?.['#text'] ?? '',
      songUrl: track.url,
    });
  } catch (error) {
    console.error('Last.fm API Error:', error);
    return json(500, { error: 'Failed to fetch listening data' });
  }
};
