/**
 * ホットペッパーグルメサーチAPI。
 * APIはブラウザからの直接呼び出し（CORS）に対応していないため、JSONP形式で呼ぶ。
 * https://webservice.recruit.co.jp/doc/hotpepper/reference.html
 */
const BASE = 'https://webservice.recruit.co.jp/hotpepper';

export interface HpShop {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  genre: { name: string; catch: string };
  catch: string;
  access: string;
  budget?: { average: string };
  open?: string;
  photo?: { mobile?: { l?: string; s?: string } };
  urls?: { pc?: string };
}

export interface HpGenre {
  code: string;
  name: string;
}

interface HpResponse<T> {
  results: { error?: { message: string }[]; results_available?: number } & T;
}

let seq = 0;
function jsonp<T>(url: string, timeoutMs = 15_000): Promise<T> {
  return new Promise((resolve, reject) => {
    const cb = `__hp_cb_${Date.now()}_${seq++}`;
    const script = document.createElement('script');
    const w = window as unknown as Record<string, unknown>;
    const cleanup = () => {
      delete w[cb];
      script.remove();
      clearTimeout(timer);
    };
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('通信がタイムアウトしました'));
    }, timeoutMs);
    w[cb] = (data: T) => {
      cleanup();
      resolve(data);
    };
    script.onerror = () => {
      cleanup();
      reject(new Error('ホットペッパーに接続できませんでした'));
    };
    script.src = `${url}&format=jsonp&callback=${cb}`;
    document.head.append(script);
  });
}

function check<T>(res: HpResponse<T>): HpResponse<T>['results'] {
  const err = res.results.error?.[0]?.message;
  if (err) throw new Error(err.includes('APIキー') || err.includes('key') ? 'APIキーが正しくないようです。設定画面で確認してください' : err);
  return res.results;
}

export interface SearchParams {
  keyword?: string;
  genre?: string;
  lat?: number;
  lng?: number;
  /** 1:300m 2:500m 3:1km 4:2km 5:3km */
  range?: number;
  start?: number;
}

export async function searchShops(key: string, p: SearchParams): Promise<{ shops: HpShop[]; available: number }> {
  const q = new URLSearchParams({ key, count: '30', start: String(p.start ?? 1) });
  if (p.keyword) q.set('keyword', p.keyword);
  if (p.genre) q.set('genre', p.genre);
  if (p.lat !== undefined && p.lng !== undefined) {
    q.set('lat', String(p.lat));
    q.set('lng', String(p.lng));
    q.set('range', String(p.range ?? 5));
  }
  const r = check(await jsonp<HpResponse<{ shop?: HpShop[] }>>(`${BASE}/gourmet/v1/?${q}`));
  return { shops: r.shop ?? [], available: Number(r.results_available ?? 0) };
}

let genreCache: HpGenre[] | null = null;
/** ジャンル一覧（アジア・エスニック、各国料理など）をAPIから取得する */
export async function fetchGenres(key: string): Promise<HpGenre[]> {
  if (genreCache) return genreCache;
  const r = check(await jsonp<HpResponse<{ genre?: HpGenre[] }>>(`${BASE}/genre/v1/?key=${encodeURIComponent(key)}`));
  genreCache = r.genre ?? [];
  return genreCache;
}
