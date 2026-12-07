/**
 * ホットペッパーグルメサーチAPI。
 * APIはブラウザからの直接呼び出し（CORS）を許可しておらず、JSONP（format=jsonp）にも
 * 対応していない（XMLが返る）ため、Cloudflare Workers の中継（relay/worker.js）を通して呼ぶ。
 */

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

/** 中継URLとAPIキー */
export interface HpConfig {
  relay: string;
  key: string;
}

interface HpResults {
  error?: { code: number; message: string }[];
  results_available?: number;
  shop?: HpShop[];
  genre?: HpGenre[];
}

async function call(cfg: HpConfig, api: 'gourmet' | 'genre', q: URLSearchParams): Promise<HpResults> {
  q.set('key', cfg.key);
  let res: Response;
  try {
    res = await fetch(`${cfg.relay.replace(/\/+$/, '')}/${api}?${q}`, { signal: AbortSignal.timeout(15_000) });
  } catch (e) {
    if (!navigator.onLine) throw new Error('インターネットにつながっていません');
    if ((e as DOMException).name === 'TimeoutError') throw new Error('通信がタイムアウトしました');
    throw new Error('中継サーバーに接続できませんでした。設定画面の中継URLを確認してください');
  }
  if (!res.ok) throw new Error(`中継サーバーでエラーが起きました（${res.status}）。中継URLを確認してください`);
  const data = (await res.json()) as { results: HpResults };
  const err = data.results.error?.[0];
  if (err) throw new Error(err.code === 2000 ? 'APIキーが正しくありません。設定画面で確認してください' : err.message);
  return data.results;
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

export async function searchShops(cfg: HpConfig, p: SearchParams): Promise<{ shops: HpShop[]; available: number }> {
  const q = new URLSearchParams({ count: '30', start: String(p.start ?? 1) });
  if (p.keyword) q.set('keyword', p.keyword);
  if (p.genre) q.set('genre', p.genre);
  if (p.lat !== undefined && p.lng !== undefined) {
    q.set('lat', String(p.lat));
    q.set('lng', String(p.lng));
    q.set('range', String(p.range ?? 5));
  }
  const r = await call(cfg, 'gourmet', q);
  return { shops: r.shop ?? [], available: Number(r.results_available ?? 0) };
}

let genreCache: HpGenre[] | null = null;
/** ジャンル一覧（アジア・エスニック、各国料理など）をAPIから取得する */
export async function fetchGenres(cfg: HpConfig): Promise<HpGenre[]> {
  if (genreCache) return genreCache;
  genreCache = (await call(cfg, 'genre', new URLSearchParams())).genre ?? [];
  return genreCache;
}

/** 中継URLとAPIキーで検索できるか確かめる。問題があれば理由を返す */
export async function verifyConfig(cfg: HpConfig): Promise<string | null> {
  try {
    genreCache = null;
    await fetchGenres(cfg);
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}
