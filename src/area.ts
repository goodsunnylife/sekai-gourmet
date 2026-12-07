/** 住所から都道府県と市区町村を取り出す（例：「東京都渋谷区道玄坂1-2」→ 東京都 / 渋谷区） */
export interface Area {
  pref: string;
  city: string;
}

const PREF_RE = /^(北海道|東京都|京都府|大阪府|.{2,3}?県)/;
// 「市」を名前に含む市は、先に丸ごと照合する
const SPECIAL_CITY_RE = /^(四日市市|廿日市市|市川市|市原市|野々市市|町田市|大町市|十日町市|市貝町|市川三郷町)/;
// 政令指定都市の区（横浜市中区）→ 郡の町村 → 市 → 東京23区 → 町村 の順に試す
const CITY_RE = /^(.{1,6}?市[^\d０-９丁番号\-ー−]{1,4}?区|.{1,5}?郡.{1,5}?[町村]|.{1,6}?市|.{1,4}?区|.{1,6}?[町村])/;

export function parseArea(address: string | undefined): Area {
  const a = (address ?? '').normalize('NFKC').replace(/^〒?\d{3}-?\d{4}\s*/, '').trim();
  const pref = a.match(PREF_RE)?.[1] ?? '';
  const rest = a.slice(pref.length);
  const city = rest.match(SPECIAL_CITY_RE)?.[1] ?? rest.match(CITY_RE)?.[1] ?? '';
  return { pref, city };
}

/** 2点間の距離（km） */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function formatDistance(km: number): string {
  return km < 1 ? `${Math.round(km * 1000 / 10) * 10}m` : `${km.toFixed(1)}km`;
}

export function getCurrentPosition(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      reject,
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    ),
  );
}
