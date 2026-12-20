import { NextRequest, NextResponse } from "next/server";
import {
  cleanSongQuery,
  buildCandidateQueries,
  buildResultFromLrcItems,
  buildResultFromText,
  type LrcLibItem,
  type SongLyricsResult,
} from "@/lib/audio/lyrics";

async function fetchJson<T>(url: string, timeoutMs = 6000): Promise<T | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: "application/json, text/plain, */*",
      },
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function resolveFromLrcAndOvh(
  track: string,
  artist: string
): Promise<SongLyricsResult | null> {
  const queries = [
    artist ? `${track} ${artist}` : track,
    track,
  ].filter(Boolean);

  for (const q of queries) {
    const data = await fetchJson<LrcLibItem[]>(
      `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`
    );
    if (Array.isArray(data) && data.length > 0) {
      const parsed = buildResultFromLrcItems(data, track);
      if (parsed) return parsed;
    }
  }

  if (artist) {
    const strict = await fetchJson<LrcLibItem[]>(
      `https://lrclib.net/api/search?track_name=${encodeURIComponent(track)}&artist_name=${encodeURIComponent(artist)}`
    );
    if (Array.isArray(strict) && strict.length > 0) {
      const parsed = buildResultFromLrcItems(strict, track);
      if (parsed) return parsed;
    }

    const ovh = await fetchJson<{ lyrics?: string }>(
      `https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(track)}`,
      5000
    );
    if (ovh?.lyrics && ovh.lyrics.trim()) {
      const parsed = buildResultFromText(track, artist, ovh.lyrics, "");
      if (parsed) return parsed;
    }
  }

  return null;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const rawQ = searchParams.get("q") || "";
  const title = searchParams.get("title") || undefined;
  const artist = searchParams.get("artist") || undefined;

  const candidates = buildCandidateQueries(rawQ, { title, artist });
  if (candidates.length === 0) {
    return NextResponse.json({ lyrics: null });
  }

  // Stage 1: Direct LRCLIB across normalized & progressive candidate queries
  for (const q of candidates.slice(0, 4)) {
    const data = await fetchJson<LrcLibItem[]>(
      `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`
    );
    if (Array.isArray(data) && data.length > 0) {
      const parsed = buildResultFromLrcItems(data, q);
      if (parsed) {
        return NextResponse.json(
          { lyrics: parsed },
          { headers: { "Cache-Control": "public, max-age=3600" } }
        );
      }
    }
  }

  // Stage 2: Resolve lyric-line filenames (e.g. "Kal the mile" -> "Tere Hoke Rehengay") via JioSaavn
  for (const q of candidates.slice(0, 2)) {
    const saavn = await fetchJson<{
      songs?: {
        data?: Array<{
          title?: string;
          description?: string;
          more_info?: { primary_artists?: string; singers?: string };
        }>;
      };
    }>(
      `https://www.jiosaavn.com/api.php?__call=autocomplete.get&query=${encodeURIComponent(q)}&_format=json&_marker=0`,
      5000
    );

    const songs = saavn?.songs?.data || [];
    for (const song of songs.slice(0, 3)) {
      const sTitle = cleanSongQuery(song.title || "");
      if (!sTitle) continue;
      const descArtist = song.description?.includes("·")
        ? song.description.split("·").pop()?.trim() || ""
        : "";
      const sArtist = cleanSongQuery(
        song.more_info?.primary_artists || song.more_info?.singers || descArtist
      );

      const resolved = await resolveFromLrcAndOvh(sTitle, sArtist);
      if (resolved) {
        return NextResponse.json(
          { lyrics: resolved },
          { headers: { "Cache-Control": "public, max-age=3600" } }
        );
      }
    }
  }

  // Stage 3: iTunes fuzzy resolution fallback
  for (const q of candidates.slice(0, 2)) {
    const itunes = await fetchJson<{
      results?: Array<{ trackName?: string; artistName?: string }>;
    }>(
      `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=song&limit=3`,
      5000
    );
    const items = itunes?.results || [];
    for (const item of items.slice(0, 2)) {
      const iTrack = cleanSongQuery(item.trackName || "");
      const iArtist = cleanSongQuery(item.artistName || "");
      if (!iTrack) continue;
      const resolved = await resolveFromLrcAndOvh(iTrack, iArtist);
      if (resolved) {
        return NextResponse.json(
          { lyrics: resolved },
          { headers: { "Cache-Control": "public, max-age=3600" } }
        );
      }
    }
  }

  return NextResponse.json({ lyrics: null });
}
