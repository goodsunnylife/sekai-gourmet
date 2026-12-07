import { distanceKm, formatDistance } from '../area.ts';
import { COUNTRIES, normalizeForSearch } from '../countries.ts';
import { getAll } from '../db.ts';
import { fetchGenres, searchShops, type HpShop, type SearchParams } from '../hotpepper.ts';
import { setPrefill } from '../prefill.ts';
import { type Candidate, type ShopInfo } from '../types.ts';
import { esc, toast } from '../util.ts';
import { getHpConfig } from './settings.ts';

/** 各国料理に関係するジャンル名（APIのジャンル一覧からこの名前を含むものを選択肢にする） */
const GENRE_HINTS = ['アジア', 'エスニック', '各国', '韓国', '中華', 'イタリアン', 'フレンチ'];

/** 前回の検索条件と結果（画面を行き来しても残す） */
let last: { params: SearchParams; shops: HpShop[]; available: number; range: number } | null = null;

/** ホットペッパーの検索範囲コード */
const RANGES = [
  { code: 2, label: '現在地から500m以内' },
  { code: 3, label: '現在地から1km以内' },
  { code: 4, label: '現在地から2km以内' },
  { code: 5, label: '現在地から3km以内' },
];

/** キーワードやジャンル名から料理の国を推測する（登録画面で修正できる） */
function guessCountry(text: string): string {
  const t = normalizeForSearch(text);
  // 英字の名前は誤判定しやすいので、日本語の名前・別名だけで判定する（長い名前を優先）
  const hit = COUNTRIES.flatMap((c) => c.search.filter((s) => s.length >= 2 && /[^a-z]/.test(s) && t.includes(s)).map((s) => ({ c, len: s.length })))
    .sort((a, b) => b.len - a.len)[0];
  if (hit) return hit.c.code;
  if (text.includes('中華')) return 'CN';
  if (text.includes('イタリア')) return 'IT';
  if (text.includes('フレンチ') || text.includes('フランス')) return 'FR';
  return '';
}

/**
 * 0件だったときに試す言い換え。ホットペッパーのAPIは単語のAND検索で、
 * 店名の記号（&・'など）や全角/半角の違い、「by」のような短い単語で一致しないことがある。
 */
export function keywordVariants(keyword: string): string[] {
  const words = keyword.normalize('NFKC').split(/\s+/).filter(Boolean);
  const toFull = (w: string) => w.replace(/[!-~]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0));
  const hasSymbol = (w: string) => /[^\p{L}\p{N}]/u.test(w);
  const variants = [
    words.join(' '), // 全角→半角に揃える
    words.map(toFull).join(' '), // 半角→全角
    words.filter((w) => !hasSymbol(w)).join(' '), // 記号を含む単語を外す
    words.filter((w) => !hasSymbol(w) && !/^[a-z]{1,2}$/i.test(w)).join(' '), // さらに短い英単語（by, deなど）も外す
    words.map((w) => w.replace(/[^\p{L}\p{N}]/gu, ' ')).join(' ').replace(/\s+/g, ' ').trim(), // 記号を空白に
  ];
  return [...new Set(variants)].filter((v) => v && v !== keyword);
}

function toShopInfo(s: HpShop, keyword: string): Partial<ShopInfo> {
  return {
    shopName: s.name,
    address: s.address,
    lat: Number(s.lat),
    lng: Number(s.lng),
    // 店のジャンル説明を優先し、分からなければ検索キーワードから推測
    country: guessCountry(`${s.genre?.catch ?? ''} ${s.catch ?? ''} ${s.name}`) || guessCountry(keyword),
    source: 'hotpepper',
    sourceId: s.id,
    url: s.urls?.pc,
  };
}

function getPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: false, timeout: 15_000, maximumAge: 300_000 }),
  );
}

export async function renderSearch(root: HTMLElement): Promise<void> {
  const key = await getHpConfig();
  if (!key) {
    root.innerHTML = `
      <header class="bar"><h1>店を検索</h1></header>
      <p class="empty">店の検索の設定（APIキーと中継URL）がまだです。<br><a href="#/settings">設定画面</a>で入力してください。</p>`;
    return;
  }

  root.innerHTML = `
    <header class="bar"><h1>店を検索</h1></header>
    <form id="sf">
      <label>キーワード<input name="keyword" type="search" placeholder="例：ペルー 渋谷、ジョージア料理" value="${esc(last?.params.keyword)}"></label>
      <label>ジャンル<select name="genre"><option value="">指定なし</option></select></label>
      <label>場所<select name="range"><option value="0">指定なし（キーワードの地名で探す）</option>${RANGES.map(
        (r) => `<option value="${r.code}" ${r.code === last?.range ? 'selected' : ''}>${r.label}</option>`,
      ).join('')}</select></label>
      <button class="btn wide" type="submit">検索</button>
    </form>
    <p class="summary" id="count"></p>
    <ul class="cards" id="results"></ul>
    <div id="more"></div>
    <p class="credit"><a href="http://webservice.recruit.co.jp/" target="_blank" rel="noopener">Powered by ホットペッパーグルメ Webサービス</a></p>`;

  const form = root.querySelector<HTMLFormElement>('#sf')!;
  const genreSel = form.querySelector<HTMLSelectElement>('select[name=genre]')!;
  const results = root.querySelector<HTMLUListElement>('#results')!;
  const count = root.querySelector<HTMLParagraphElement>('#count')!;
  const more = root.querySelector<HTMLDivElement>('#more')!;

  fetchGenres(key)
    .then((genres) => {
      genres
        .filter((g) => GENRE_HINTS.some((h) => g.name.includes(h)))
        .forEach((g) => genreSel.add(new Option(g.name, g.code, false, g.code === last?.params.genre)));
    })
    .catch(() => {
      /* ジャンルが取れなくてもキーワード検索はできる */
    });

  const draw = () => {
    if (!last) return;
    const { lat, lng } = last.params;
    const here = lat !== undefined && lng !== undefined ? { lat, lng } : null;
    count.textContent = `${last.available} 件見つかりました${last.available > last.shops.length ? `（${last.shops.length} 件表示）` : ''}`;
    results.innerHTML = last.shops
      .map(
        (s, i) => `
      <li class="card">
        ${s.photo?.mobile?.l ? `<img class="thumb" src="${esc(s.photo.mobile.l)}" alt="" loading="lazy">` : '<div class="thumb noimg">🍽️</div>'}
        <div class="grow">
          <div class="title">${esc(s.name)}</div>
          <div class="sub">${esc(s.genre?.name)}${s.genre?.catch ? `・${esc(s.genre.catch)}` : ''}</div>
          ${here ? `<div class="dist">📍 約${formatDistance(distanceKm(here, { lat: Number(s.lat), lng: Number(s.lng) }))}</div>` : ''}
          <div class="sub">${esc(s.access)}</div>
          ${s.budget?.average ? `<div class="sub">予算：${esc(s.budget.average)}</div>` : ''}
          <div class="actions">
            <button class="btn small" data-cand="${i}">候補に追加</button>
            <button class="btn small secondary" data-visit="${i}">食べた！</button>
            ${s.urls?.pc ? `<a class="btn small secondary" href="${esc(s.urls.pc)}" target="_blank" rel="noopener">詳細</a>` : ''}
          </div>
        </div>
      </li>`,
      )
      .join('');
    more.innerHTML = last.available > last.shops.length ? '<button class="btn wide secondary" id="moreBtn">もっと見る</button>' : '';
  };

  const run = async (append: boolean) => {
    const f = new FormData(form);
    const range = append && last ? last.range : Number(f.get('range') ?? 0);
    const useGeo = range > 0;
    const params: SearchParams = append && last ? { ...last.params, start: last.shops.length + 1 } : {
      keyword: String(f.get('keyword') ?? '').trim() || undefined,
      genre: String(f.get('genre') ?? '') || undefined,
    };
    if (!append && !params.keyword && !params.genre && !useGeo) {
      toast('キーワード・ジャンル・現在地のどれかを指定してください');
      return;
    }
    count.textContent = '検索中…';
    try {
      if (!append && useGeo) {
        const pos = await getPosition();
        params.lat = pos.coords.latitude;
        params.lng = pos.coords.longitude;
        params.range = range;
      }
      let r = await searchShops(key, params);
      let note = '';
      // 0件のときは、ホットペッパー側の表記ゆれ（記号・全角）を考えて言い換えて探し直す
      if (!append && r.available === 0 && params.keyword) {
        for (const alt of keywordVariants(params.keyword)) {
          const r2 = await searchShops(key, { ...params, keyword: alt });
          if (r2.available > 0) {
            r = r2;
            note = `「${params.keyword}」では見つからなかったため、「${alt}」で探しました`;
            params.keyword = alt;
            break;
          }
        }
      }
      last = { params, range, available: r.available, shops: append && last ? [...last.shops, ...r.shops] : r.shops };
      draw();
      if (note) count.textContent = `${count.textContent}（${note}）`;
    } catch (e) {
      count.textContent = '';
      const msg = (e as GeolocationPositionError).code ? '現在地を取得できませんでした（位置情報の許可を確認してください）' : (e as Error).message;
      toast(msg);
    }
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    run(false);
  });
  more.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).id === 'moreBtn') run(true);
  });
  results.addEventListener('click', async (e) => {
    const el = e.target as HTMLElement;
    const i = el.dataset.cand ?? el.dataset.visit;
    if (i === undefined || !last) return;
    const shop = toShopInfo(last.shops[Number(i)], last.params.keyword ?? '');
    if (el.dataset.cand !== undefined) {
      const cands = await getAll<Candidate>('candidates');
      if (cands.some((c) => c.sourceId === shop.sourceId)) return toast('すでに候補に入っています');
      setPrefill(shop);
      location.hash = '#/candidate/new?prefill=1';
    } else {
      setPrefill(shop);
      location.hash = '#/visit/new?prefill=1';
    }
  });

  draw();
}
