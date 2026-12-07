/**
 * 各国料理制覇：ホットペッパーAPIの中継（Cloudflare Workers 用）
 *
 * ホットペッパーAPIはブラウザからの直接呼び出し（CORS）を許可しておらず、
 * JSONP形式にも対応していないため、この中継を通して呼び出す。
 * APIキーはアプリから受け取ってそのまま転送する（ここには保存しない）。
 *
 * 使い方：Cloudflare Workers で新しい Worker を作り、このファイルの内容を貼り付けて Deploy。
 * 表示された URL（https://〜.workers.dev）をアプリの「設定」→「中継URL」に入れる。
 */

// このアプリからの呼び出しだけを受け付ける
const ALLOWED_ORIGINS = ['https://goodsunnylife.github.io', 'http://localhost:5173', 'http://localhost:4173'];
// 中継してよいAPI
const ALLOWED_PATHS = { '/gourmet': 'gourmet/v1/', '/genre': 'genre/v1/' };

export default {
  async fetch(request) {
    const origin = request.headers.get('Origin') ?? '';
    const cors = {
      'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      Vary: 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'GET') return new Response('Method Not Allowed', { status: 405, headers: cors });
    if (!ALLOWED_ORIGINS.includes(origin)) return new Response('Forbidden', { status: 403, headers: cors });

    const url = new URL(request.url);
    const api = ALLOWED_PATHS[url.pathname];
    if (!api) return new Response('Not Found', { status: 404, headers: cors });

    const target = new URL(`https://webservice.recruit.co.jp/hotpepper/${api}`);
    for (const [k, v] of url.searchParams) target.searchParams.set(k, v);
    target.searchParams.set('format', 'json');

    const res = await fetch(target, { headers: { 'User-Agent': 'sekai-gourmet-relay' } });
    return new Response(res.body, {
      status: res.status,
      headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  },
};
