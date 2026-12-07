/**
 * ホットペッパーグルメサーチAPI。
 * APIはブラウザからの直接呼び出し（CORS）に対応していないため、JSONP形式で呼ぶ。
 * 注意：APIキーが正しくない等のエラー時は format=jsonp でもXMLが返るため、
 * ブラウザが読み込みを止め、コールバックが呼ばれない。その場合はキーの誤りとして扱う。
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
const NO_RESPONSE_MSG = 'ホットペッパーから結果を受け取れませんでした。設定画面の「キーを確認」で、APIキーが正しいか確かめてください';

function jsonp<T>(url: string, timeoutMs = 10_000): Promise<T> {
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
      reject(new Error(navigator.onLine ? NO_RESPONSE_MSG : 'インターネットにつながっていません'));
    }, timeoutMs);
    w[cb] = (data: T) => {
      cleanup();
      resolve(data);
    };
    // 読み込めた（onload）のにコールバックが呼ばれない／ブラウザに止められた（onerror）＝エラー応答（XML）
    const fail = () => {
      if (!(cb in w)) return; // すでに結果を受け取っている
      cleanup();
      reject(new Error(navigator.onLine ? NO_RESPONSE_MSG : 'インターネットにつながっていません'));
    };
    script.onerror = fail;
    script.onload = () => setTimeout(fail, 300);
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

/** APIキーが使えるか確かめる（ジャンル一覧を1回取得してみる） */
export async function verifyKey(key: string): Promise<boolean> {
  try {
    genreCache = null;
    return (await fetchGenres(key)).length > 0;
  } catch {
    return false;
  }
}
