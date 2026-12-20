export interface SyncedLyricLine {
  time: number;
  text: string;
}

export interface AudioId3Metadata {
  title?: string;
  artist?: string;
  embeddedLyrics?: string;
}

export interface SongLyricsResult {
  trackName: string;
  artistName: string;
  plainLyrics: string;
  syncedLyrics: string;
  lines: SyncedLyricLine[];
  // Dual-script options (Hinglish & Hindi)
  hasHindiOption: boolean;
  hinglishPlainLyrics?: string;
  hinglishSyncedLyrics?: string;
  hinglishLines?: SyncedLyricLine[];
  hindiPlainLyrics?: string;
  hindiSyncedLyrics?: string;
  hindiLines?: SyncedLyricLine[];
}

export interface LrcLibItem {
  trackName?: string;
  name?: string;
  artistName?: string;
  instrumental?: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
}

/**
 * Parses LRC format strings like "[00:15.20] Hello world" into timestamped lines.
 */
export function parseLrc(lrc: string): SyncedLyricLine[] {
  if (!lrc) return [];
  const lines: SyncedLyricLine[] = [];
  const rawLines = lrc.split("\n");

  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const timeRegex = /\[(\d{1,2}):(\d{2}(?:\.\d{1,3})?)\]/g;
    let match: RegExpExecArray | null;
    let lastIndex = 0;
    const timestamps: number[] = [];

    while ((match = timeRegex.exec(trimmed)) !== null) {
      const minutes = parseInt(match[1], 10);
      const seconds = parseFloat(match[2]);
      timestamps.push(minutes * 60 + seconds);
      lastIndex = timeRegex.lastIndex;
    }

    const text = trimmed.slice(lastIndex).trim();
    if (timestamps.length > 0 && text) {
      for (const t of timestamps) {
        lines.push({ time: t, text });
      }
    }
  }

  return lines.sort((a, b) => a.time - b.time);
}

/**
 * Checks if a string contains any Devanagari characters.
 */
export function containsDevanagari(text: string): boolean {
  return /[\u0900-\u097F]/.test(text || "");
}

const INDEPENDENT_VOWELS: Record<string, string> = {
  "\u0905": "a", "\u0906": "aa", "\u0907": "i", "\u0908": "ee", "\u0909": "u", "\u090A": "oo",
  "\u090B": "ri", "\u090F": "e", "\u0910": "ai", "\u0913": "o", "\u0914": "au",
};

const MATRAS: Record<string, string> = {
  "\u093E": "aa", "\u093F": "i", "\u0940": "ee", "\u0941": "u", "\u0942": "oo",
  "\u0943": "ri", "\u0947": "e", "\u0948": "ai", "\u094B": "o", "\u094C": "au",
};

const CONSONANTS: Record<string, string> = {
  "\u0915": "k", "\u0916": "kh", "\u0917": "g", "\u0918": "gh", "\u0919": "ng",
  "\u091A": "ch", "\u091B": "chh", "\u091C": "j", "\u091D": "jh", "\u091E": "ny",
  "\u091F": "t", "\u0920": "th", "\u0921": "d", "\u0922": "dh", "\u0923": "n",
  "\u0924": "t", "\u0925": "th", "\u0926": "d", "\u0927": "dh", "\u0928": "n",
  "\u092A": "p", "\u092B": "ph", "\u092C": "b", "\u092D": "bh", "\u092E": "m",
  "\u092F": "y", "\u0930": "r", "\u0932": "l", "\u0935": "v",
  "\u0936": "sh", "\u0937": "sh", "\u0938": "s", "\u0939": "h",
  "क़": "q", "ख़": "kh", "ग़": "g", "ज़": "z", "ड़": "r", "ढ़": "rh", "फ़": "f",
};

/**
 * Transliterates Devanagari Hindi text to clean, natural Hinglish (Roman script).
 * Preserves timestamps in LRC format if present.
 */
export function devanagariToHinglish(text: string): string {
  if (!text || !containsDevanagari(text)) return text;

  const s = text
    .replace(/\u0915\u093C/g, "क़")
    .replace(/\u0916\u093C/g, "ख़")
    .replace(/\u0917\u093C/g, "ग़")
    .replace(/\u091C\u093C/g, "ज़")
    .replace(/\u0921\u093C/g, "ड़")
    .replace(/\u0922\u093C/g, "ढ़")
    .replace(/\u092B\u093C/g, "फ़")
    .replace(/।/g, ".")
    .replace(/॥/g, ".");

  let result = "";
  const len = s.length;

  for (let i = 0; i < len; i++) {
    const ch = s[i];
    const next = s[i + 1] || "";

    if (INDEPENDENT_VOWELS[ch]) {
      result += INDEPENDENT_VOWELS[ch];
    } else if (CONSONANTS[ch]) {
      const base = CONSONANTS[ch];
      if (next === "\u094D") {
        result += base;
        i++;
      } else if (MATRAS[next]) {
        result += base + MATRAS[next];
        i++;
      } else if (next === "\u0902" || next === "\u0901") {
        result += base + "an";
        i++;
      } else {
        const isEndOfWord = !next || /[\s\.,\-!?'"()\[\]{}:;\/]/.test(next);
        result += isEndOfWord ? base : base + "a";
      }
    } else if (MATRAS[ch]) {
      result += MATRAS[ch];
    } else if (ch === "\u0902" || ch === "\u0901") {
      result += "n";
    } else if (ch === "\u0903") {
      result += "h";
    } else if (ch === "\u094D") {
      // skip lone halant
    } else {
      result += ch;
    }
  }

  return result
    .replace(/aee/g, "aayi")
    .replace(/aaye/g, "aaye")
    .replace(/\bphir\b/gi, "phir")
    .replace(/\bhum\b/gi, "hum");
}

function decodeId3TextBytes(encodingByte: number, payload: Uint8Array): string {
  if (payload.length === 0) return "";
  try {
    if (encodingByte === 3) {
      return new TextDecoder("utf-8").decode(payload).replace(/\0+$/, "").trim();
    }
    if (encodingByte === 1 || encodingByte === 2) {
      let start = 0;
      let label = "utf-16be";
      if (payload.length >= 2 && payload[0] === 0xff && payload[1] === 0xfe) {
        label = "utf-16le";
        start = 2;
      } else if (payload.length >= 2 && payload[0] === 0xfe && payload[1] === 0xff) {
        label = "utf-16be";
        start = 2;
      }
      return new TextDecoder(label).decode(payload.subarray(start)).replace(/\0+$/, "").trim();
    }
    return new TextDecoder("iso-8859-1").decode(payload).replace(/\0+$/, "").trim();
  } catch {
    return "";
  }
}

/**
 * Reads ID3v2 tags (Title, Artist, and embedded USLT lyrics) directly from MP3 headers.
 */
export async function extractId3Tags(file: File): Promise<AudioId3Metadata> {
  try {
    if (!file || file.size < 16) return {};
    const buf = await file.slice(0, Math.min(file.size, 262144)).arrayBuffer();
    const bytes = new Uint8Array(buf);

    // Check "ID3" magic
    if (bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) {
      return {};
    }

    const version = bytes[3];
    if (version < 3 || version > 4) return {};

    const tagSize =
      ((bytes[6] & 0x7f) << 21) |
      ((bytes[7] & 0x7f) << 14) |
      ((bytes[8] & 0x7f) << 7) |
      (bytes[9] & 0x7f);
    const limit = Math.min(bytes.length, 10 + tagSize);

    let offset = 10;
    // Skip extended header if flag bit 6 is set
    if ((bytes[5] & 0x40) !== 0 && offset + 4 <= limit) {
      const extSize =
        version === 4
          ? ((bytes[offset] & 0x7f) << 21) |
            ((bytes[offset + 1] & 0x7f) << 14) |
            ((bytes[offset + 2] & 0x7f) << 7) |
            (bytes[offset + 3] & 0x7f)
          : ((bytes[offset] << 24) |
              (bytes[offset + 1] << 16) |
              (bytes[offset + 2] << 8) |
              bytes[offset + 3]) >>> 0;
      offset += version === 4 ? extSize : extSize + 4;
    }

    const meta: AudioId3Metadata = {};
    while (offset + 10 <= limit) {
      if (bytes[offset] === 0) break;
      const frameId = String.fromCharCode(
        bytes[offset],
        bytes[offset + 1],
        bytes[offset + 2],
        bytes[offset + 3]
      );
      if (!/^[A-Z0-9]{4}$/.test(frameId)) break;

      const frameSize =
        version === 4
          ? ((bytes[offset + 4] & 0x7f) << 21) |
            ((bytes[offset + 5] & 0x7f) << 14) |
            ((bytes[offset + 6] & 0x7f) << 7) |
            (bytes[offset + 7] & 0x7f)
          : ((bytes[offset + 4] << 24) |
              (bytes[offset + 5] << 16) |
              (bytes[offset + 6] << 8) |
              bytes[offset + 7]) >>> 0;

      offset += 10;
      if (frameSize <= 0 || offset + frameSize > limit) break;

      const payload = bytes.subarray(offset, offset + frameSize);
      offset += frameSize;

      if (frameId === "TIT2" && payload.length > 1) {
        const text = decodeId3TextBytes(payload[0], payload.subarray(1));
        if (text) meta.title = text;
      } else if (frameId === "TPE1" && payload.length > 1) {
        const text = decodeId3TextBytes(payload[0], payload.subarray(1));
        if (text) meta.artist = text;
      } else if (frameId === "USLT" && payload.length > 5) {
        // USLT: 1 byte encoding, 3 bytes language, null-terminated content descriptor, then lyrics
        const enc = payload[0];
        let pos = 4;
        if (enc === 1 || enc === 2) {
          while (pos + 1 < payload.length && !(payload[pos] === 0 && payload[pos + 1] === 0)) {
            pos += 2;
          }
          pos += 2;
        } else {
          while (pos < payload.length && payload[pos] !== 0) {
            pos += 1;
          }
          pos += 1;
        }
        if (pos < payload.length) {
          const text = decodeId3TextBytes(enc, payload.subarray(pos));
          if (text && text.length > 10) meta.embeddedLyrics = text;
        }
      }
    }

    return meta;
  } catch {
    return {};
  }
}

/**
 * Cleans audio filename to extract likely song and artist name.
 */
export function cleanSongQuery(raw: string): string {
  return raw
    .replace(/\.(mp3|wav|ogg|m4a|aac|flac|webm|mp4|opus)$/i, "")
    .replace(/^\d+[\s\.\-_]+/, "")
    .replace(/[\(\[\{].*?[\)\]\}]/g, "")
    .replace(
      /(official\s*(music\s*)?video|official\s*audio|lyrics?|remaster(ed)?|hd|4k|ft\..*|feat\..*|\b\d+kbps\b|pagalworld|naasongs|djmaza|pendujatt|songs\.pk|mr-jatt)/gi,
      ""
    )
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeHinglishQuery(text: string): string {
  return text
    .replace(/([a-zA-Z])\1{2,}/gi, (m) => m[0] + m[1].toLowerCase())
    .replace(/\bAA([a-z])/g, "Aa$1")
    .replace(/\bme\b/gi, "mein")
    .replace(/\bh\b/gi, "hai")
    .replace(/\brehti\b/gi, "rahti")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildCandidateQueries(rawQuery: string, id3Meta?: AudioId3Metadata): string[] {
  const seen = new Set<string>();
  const add = (val?: string | null) => {
    const cleaned = (val || "").trim();
    if (cleaned.length >= 2 && !seen.has(cleaned.toLowerCase())) {
      seen.add(cleaned.toLowerCase());
    }
  };

  if (id3Meta?.title) {
    const cleanTitle = cleanSongQuery(id3Meta.title);
    const cleanArtist = id3Meta.artist ? cleanSongQuery(id3Meta.artist) : "";
    if (cleanTitle && cleanArtist) add(`${cleanTitle} ${cleanArtist}`);
    add(cleanTitle);
  }

  const base = cleanSongQuery(rawQuery);
  const normalized = normalizeHinglishQuery(base);
  const normWords = normalized.split(/\s+/).filter(Boolean);
  const baseWords = base.split(/\s+/).filter(Boolean);

  add(base);
  add(normalized);
  if (normWords.length > 3) add(normWords.slice(0, 3).join(" "));
  if (normWords.length > 4) add(normWords.slice(0, 4).join(" "));
  if (baseWords.length > 3) add(baseWords.slice(0, 3).join(" "));

  return Array.from(seen);
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 6500): Promise<T | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function buildResultFromText(
  trackName: string,
  artistName: string,
  rawPlain: string,
  rawSynced: string
): SongLyricsResult | null {
  const parsedLines = parseLrc(rawSynced || rawPlain);
  const cleanPlain =
    (rawPlain || "").trim() || parsedLines.map((l) => l.text).join("\n");

  if (!cleanPlain && parsedLines.length === 0) return null;

  const isDevanagari = containsDevanagari(cleanPlain);
  const hinglishPlain = isDevanagari ? devanagariToHinglish(cleanPlain) : cleanPlain;
  const hinglishSynced = isDevanagari ? devanagariToHinglish(rawSynced) : rawSynced;
  const hinglishLines = isDevanagari ? parseLrc(hinglishSynced) : parsedLines;

  return {
    trackName,
    artistName,
    plainLyrics: hinglishPlain || cleanPlain,
    syncedLyrics: hinglishSynced || rawSynced,
    lines: hinglishLines.length > 0 ? hinglishLines : parsedLines,
    hasHindiOption: isDevanagari,
    hinglishPlainLyrics: hinglishPlain,
    hinglishSyncedLyrics: hinglishSynced,
    hinglishLines,
    hindiPlainLyrics: isDevanagari ? cleanPlain : "",
    hindiSyncedLyrics: isDevanagari ? rawSynced : "",
    hindiLines: isDevanagari ? parsedLines : [],
  };
}

export function buildResultFromLrcItems(
  data: LrcLibItem[],
  fallbackQuery: string
): SongLyricsResult | null {
  const usable = data.filter(
    (item) =>
      !item.instrumental &&
      ((item.plainLyrics && item.plainLyrics.trim().length > 0) ||
        (item.syncedLyrics && item.syncedLyrics.trim().length > 0))
  );
  if (usable.length === 0) return null;

  const isRomanized = (item: LrcLibItem) => {
    const sample = (item.plainLyrics || item.syncedLyrics || "").slice(0, 400);
    return !containsDevanagari(sample);
  };

  const romanizedMatch =
    usable.find((item) => item.syncedLyrics && item.plainLyrics && isRomanized(item)) ||
    usable.find((item) => item.syncedLyrics && isRomanized(item)) ||
    usable.find((item) => item.plainLyrics && isRomanized(item));

  const hindiMatch =
    usable.find((item) => item.syncedLyrics && item.plainLyrics && !isRomanized(item)) ||
    usable.find((item) => item.syncedLyrics && !isRomanized(item)) ||
    usable.find((item) => item.plainLyrics && !isRomanized(item));

  let hinglishPlain = "";
  let hinglishSynced = "";
  let hinglishLines: SyncedLyricLine[] = [];

  if (romanizedMatch) {
    hinglishSynced = (romanizedMatch.syncedLyrics || "").trim();
    hinglishLines = parseLrc(hinglishSynced);
    hinglishPlain =
      (romanizedMatch.plainLyrics || "").trim() ||
      hinglishLines.map((l) => l.text).join("\n");
  } else if (hindiMatch) {
    const rawSynced = (hindiMatch.syncedLyrics || "").trim();
    const rawPlain = (hindiMatch.plainLyrics || "").trim();
    hinglishSynced = devanagariToHinglish(rawSynced);
    hinglishLines = parseLrc(hinglishSynced);
    hinglishPlain =
      devanagariToHinglish(rawPlain) ||
      hinglishLines.map((l) => l.text).join("\n");
  }

  let hindiPlain = "";
  let hindiSynced = "";
  let hindiLines: SyncedLyricLine[] = [];

  if (hindiMatch) {
    hindiSynced = (hindiMatch.syncedLyrics || "").trim();
    hindiLines = parseLrc(hindiSynced);
    hindiPlain =
      (hindiMatch.plainLyrics || "").trim() ||
      hindiLines.map((l) => l.text).join("\n");
  }

  const activePlain = hinglishPlain || hindiPlain;
  const activeSynced = hinglishSynced || hindiSynced;
  const activeLines = hinglishLines.length > 0 ? hinglishLines : hindiLines;

  // Never treat an empty/instrumental hit as valid lyrics
  if (!activePlain && activeLines.length === 0) return null;

  const hasHindiOption =
    Boolean(hindiMatch) || (Boolean(romanizedMatch) && containsDevanagari(fallbackQuery));

  return {
    trackName: romanizedMatch?.trackName || hindiMatch?.trackName || fallbackQuery,
    artistName: romanizedMatch?.artistName || hindiMatch?.artistName || "",
    plainLyrics: activePlain,
    syncedLyrics: activeSynced,
    lines: activeLines,
    hasHindiOption,
    hinglishPlainLyrics: hinglishPlain,
    hinglishSyncedLyrics: hinglishSynced,
    hinglishLines,
    hindiPlainLyrics: hindiPlain,
    hindiSyncedLyrics: hindiSynced,
    hindiLines,
  };
}

/**
 * Searches and fetches real lyrics across ID3 embedded USLT tags, lrclib.net
 * (with progressive Hinglish & shortened fallback queries), iTunes fuzzy title
 * resolution, and api.lyrics.ovh fallback. Returns null when no actual lyrics exist.
 */
export async function fetchSongLyrics(
  query: string,
  id3Meta?: AudioId3Metadata
): Promise<SongLyricsResult | null> {
  // 1. Offline instant win: embedded ID3 USLT lyrics
  if (id3Meta?.embeddedLyrics) {
    const embedded = buildResultFromText(
      id3Meta.title || cleanSongQuery(query) || "Track",
      id3Meta.artist || "",
      id3Meta.embeddedLyrics,
      ""
    );
    if (embedded) return embedded;
  }

  const candidates = buildCandidateQueries(query, id3Meta);
  if (candidates.length === 0) return null;

  let metadataHint: { track: string; artist: string } | null = null;

  try {
    // 2. Server-assisted multi-provider lookup (resolves lyric-line filenames via JioSaavn + LRCLIB + Lyrics.ovh)
    if (typeof window !== "undefined") {
      const apiParams = new URLSearchParams({ q: query });
      if (id3Meta?.title) apiParams.set("title", id3Meta.title);
      if (id3Meta?.artist) apiParams.set("artist", id3Meta.artist);
      const serverRes = await fetchJsonWithTimeout<{ lyrics?: SongLyricsResult | null }>(
        `/api/v1/lyrics?${apiParams.toString()}`,
        8000
      );
      if (
        serverRes?.lyrics &&
        (serverRes.lyrics.plainLyrics?.trim() || serverRes.lyrics.lines?.length > 0)
      ) {
        return serverRes.lyrics;
      }
    }

    // 3. Direct browser fallback: try lrclib.net across candidate queries
    for (const q of candidates.slice(0, 5)) {
      const data = await fetchJsonWithTimeout<LrcLibItem[]>(
        `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`
      );
      if (!Array.isArray(data) || data.length === 0) continue;

      const parsed = buildResultFromLrcItems(data, q);
      if (parsed) return parsed;

      // Keep metadata hint even if lrclib only had instrumental: true
      if (!metadataHint) {
        const first = data.find((d) => (d.trackName || d.name) && d.artistName);
        if (first) {
          metadataHint = {
            track: cleanSongQuery(first.trackName || first.name || ""),
            artist: cleanSongQuery(first.artistName || ""),
          };
        }
      }
    }

    // 3. Fuzzy track/artist resolution via iTunes search -> retry lrclib + lyrics.ovh
    if (!metadataHint) {
      for (const q of candidates.slice(0, 2)) {
        const itunes = await fetchJsonWithTimeout<{
          results?: Array<{ trackName?: string; artistName?: string }>;
        }>(
          `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=song&limit=3`,
          5000
        );
        const match = itunes?.results?.find((r) => r.trackName && r.artistName);
        if (match?.trackName && match?.artistName) {
          metadataHint = {
            track: cleanSongQuery(match.trackName),
            artist: cleanSongQuery(match.artistName),
          };
          break;
        }
      }
    }

    if (metadataHint?.track && metadataHint?.artist) {
      const refined = await fetchJsonWithTimeout<LrcLibItem[]>(
        `https://lrclib.net/api/search?track_name=${encodeURIComponent(metadataHint.track)}&artist_name=${encodeURIComponent(metadataHint.artist)}`
      );
      if (Array.isArray(refined) && refined.length > 0) {
        const parsed = buildResultFromLrcItems(refined, metadataHint.track);
        if (parsed) return parsed;
      }

      // 4. Plain lyrics fallback via api.lyrics.ovh
      const ovh = await fetchJsonWithTimeout<{ lyrics?: string }>(
        `https://api.lyrics.ovh/v1/${encodeURIComponent(metadataHint.artist)}/${encodeURIComponent(metadataHint.track)}`,
        5000
      );
      if (ovh?.lyrics && ovh.lyrics.trim()) {
        const parsed = buildResultFromText(
          metadataHint.track,
          metadataHint.artist,
          ovh.lyrics,
          ""
        );
        if (parsed) return parsed;
      }
    }

    return null;
  } catch (err) {
    console.warn("Song lyrics lookup exception:", err);
    return null;
  }
}
