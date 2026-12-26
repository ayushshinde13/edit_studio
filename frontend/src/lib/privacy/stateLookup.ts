import iso3166 from "iso-3166-2";

const INDIA_ALIASES: Record<string, string> = {
  CG: "CT",
  UK: "UT",
  UA: "UT",
  TS: "TG",
  OD: "OR",
};

function cleanText(val?: string | null): string {
  if (!val) return "";
  try {
    return decodeURIComponent(String(val)).trim();
  } catch {
    return String(val).trim();
  }
}

export interface ResolvedStateInfo {
  stateName: string;
  stateCode: string;
  isoCode: string;
}

export function resolveStateInfo(
  countryCode?: string | null,
  rawRegion?: string | null
): ResolvedStateInfo {
  const cc = cleanText(countryCode).toUpperCase();
  const raw = cleanText(rawRegion);
  if (!raw) {
    return { stateName: "", stateCode: "", isoCode: "" };
  }

  const asciiRaw = raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const candidates = [raw, asciiRaw];

  const upperRaw = asciiRaw.toUpperCase();
  if (cc === "IN" && INDIA_ALIASES[upperRaw]) {
    candidates.unshift(INDIA_ALIASES[upperRaw]);
  }
  if (upperRaw.includes("-")) {
    const direct = iso3166.subdivision(upperRaw);
    if (direct?.name) {
      return {
        stateName: direct.name,
        stateCode: direct.regionCode || "",
        isoCode: direct.code || "",
      };
    }
  }

  if (cc && cc !== "UNKNOWN") {
    for (const candidate of candidates) {
      const sub = iso3166.subdivision(cc, candidate);
      if (sub?.name) {
        return {
          stateName: sub.name,
          stateCode: sub.regionCode || "",
          isoCode: sub.code || "",
        };
      }
    }
  }

  return {
    stateName: raw,
    stateCode: /^[A-Za-z0-9]{1,3}$/.test(raw) ? raw.toUpperCase() : "",
    isoCode: cc && /^[A-Za-z0-9]{1,3}$/.test(raw) ? `${cc}-${raw.toUpperCase()}` : "",
  };
}
