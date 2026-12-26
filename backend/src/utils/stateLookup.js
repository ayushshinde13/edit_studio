import { createRequire } from "module";

const require = createRequire(import.meta.url);
const iso3166 = require("iso-3166-2");

const INDIA_ALIASES = {
  CG: "CT",
  UK: "UT",
  UA: "UT",
  TS: "TG",
  OD: "OR",
};

function cleanText(val) {
  if (!val) return "";
  try {
    return decodeURIComponent(String(val)).trim();
  } catch {
    return String(val).trim();
  }
}

export function resolveStateInfo(countryCode, rawRegion) {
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
  if (upperRaw.includes("-") && iso3166.subdivision(upperRaw)) {
    const match = iso3166.subdivision(upperRaw);
    return {
      stateName: match.name || raw,
      stateCode: match.regionCode || "",
      isoCode: match.code || "",
    };
  }

  if (cc && cc !== "UNKNOWN") {
    for (const candidate of candidates) {
      const sub = iso3166.subdivision(cc, candidate);
      if (sub && sub.name) {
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
