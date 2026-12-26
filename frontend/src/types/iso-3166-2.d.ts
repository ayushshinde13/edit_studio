declare module "iso-3166-2" {
  export interface SubdivisionInfo {
    type: string;
    name: string;
    countryName: string;
    countryCode: string;
    code: string;
    regionCode: string;
  }

  export interface CountryInfo {
    name: string;
    sub: Record<string, { type: string; name: string }>;
  }

  export function subdivision(countryOrFullCode: string, regionOrName?: string): SubdivisionInfo | null;
  export function country(countryCodeOrName: string): CountryInfo | null;
  export const data: Record<string, CountryInfo>;
  export const codes: Record<string, string>;
}
