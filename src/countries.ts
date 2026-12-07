import countries from 'i18n-iso-countries';
import en from 'i18n-iso-countries/langs/en.json';
import ja from 'i18n-iso-countries/langs/ja.json';

countries.registerLocale(ja);
countries.registerLocale(en);

/** 正式名称が長い国は、ふだん使う呼び方で表示する */
const DISPLAY_NAMES: Record<string, string> = {
  KR: '韓国',
  KP: '北朝鮮',
  US: 'アメリカ',
  CN: '中国',
  RU: 'ロシア',
  LA: 'ラオス',
  IR: 'イラン',
  SY: 'シリア',
  BO: 'ボリビア',
  VE: 'ベネズエラ',
  TZ: 'タンザニア',
  MD: 'モルドバ',
  VA: 'バチカン',
  BN: 'ブルネイ',
};

/** 検索で見つけやすくするための別名 */
const ALIASES: Record<string, string[]> = {
  GB: ['英国', 'イングランド', 'スコットランド'],
  US: ['米国', 'アメリカ合衆国'],
  NL: ['オランダ'],
  GE: ['グルジア'],
  MM: ['ビルマ'],
  LK: ['セイロン'],
  CZ: ['チェコ共和国'],
  TR: ['トルコ', 'トゥルキエ'],
  CI: ['象牙海岸'],
  AE: ['ドバイ', 'UAE'],
  HK: ['香港'],
  MO: ['マカオ'],
  TW: ['台湾'],
};

export interface Country {
  code: string; // alpha-2
  numeric: string; // 地図データの国IDに使う
  name: string;
  /** 検索用に正規化した文字列（日本語名・正式名・英語名・別名） */
  search: string[];
}

/** ひらがな→カタカナ、全角→半角、小文字化、記号・空白除去、「料理」を除く */
export function normalizeForSearch(s: string): string {
  return s
    .normalize('NFKC')
    .replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60))
    .toLowerCase()
    .replace(/料理|[\s・･.,'’()（）-]/g, '');
}

export function countryName(code: string): string {
  return DISPLAY_NAMES[code] ?? countries.getName(code, 'ja') ?? code;
}

/** 日本語名の五十音順に並べた国の一覧 */
export const COUNTRIES: Country[] = Object.keys(countries.getAlpha2Codes())
  .map((code) => {
    const names = [
      countryName(code),
      countries.getName(code, 'ja') ?? '',
      ...(countries.getNames('en', { select: 'all' })[code] ?? []),
      ...(ALIASES[code] ?? []),
    ];
    return {
      code,
      numeric: countries.alpha2ToNumeric(code) ?? '',
      name: countryName(code),
      search: [...new Set(names.filter(Boolean).map(normalizeForSearch))],
    };
  })
  .sort((a, b) => a.name.localeCompare(b.name, 'ja'));

/**
 * 入力した文字で国を探す。名前の先頭が一致する国を先に並べる。
 * 例：「ぺるー」「ペルー料理」「peru」→ ペルー
 */
export function searchCountries(query: string): Country[] {
  const q = normalizeForSearch(query);
  if (!q) return COUNTRIES;
  const starts: Country[] = [];
  const contains: Country[] = [];
  for (const c of COUNTRIES) {
    if (c.search.some((s) => s.startsWith(q))) starts.push(c);
    else if (c.search.some((s) => s.includes(q))) contains.push(c);
  }
  return [...starts, ...contains];
}

/** 国旗の絵文字（例: "PE" → 🇵🇪） */
export function flag(code: string): string {
  if (!/^[A-Z]{2}$/.test(code)) return '🏳️';
  return String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}
