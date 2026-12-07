import countries from 'i18n-iso-countries';
import ja from 'i18n-iso-countries/langs/ja.json';

countries.registerLocale(ja);

export interface Country {
  code: string; // alpha-2
  numeric: string; // 地図データの国IDに使う
  name: string;
}

/** 日本語名の五十音順に並べた国の一覧 */
export const COUNTRIES: Country[] = Object.keys(countries.getAlpha2Codes())
  .map((code) => ({
    code,
    numeric: countries.alpha2ToNumeric(code) ?? '',
    name: countries.getName(code, 'ja') ?? code,
  }))
  .sort((a, b) => a.name.localeCompare(b.name, 'ja'));

export function countryName(code: string): string {
  return countries.getName(code, 'ja') ?? code;
}

/** 国旗の絵文字（例: "PE" → 🇵🇪） */
export function flag(code: string): string {
  if (!/^[A-Z]{2}$/.test(code)) return '🏳️';
  return String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}
