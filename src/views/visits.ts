import { countryName, flag } from '../countries.ts';
import { get, getAll, newId, put, remove } from '../db.ts';
import { resizeImage } from '../image.ts';
import type { Candidate, Photo, Visit } from '../types.ts';
import { takePrefill } from '../prefill.ts';
import { blobUrl, esc, googleMapsUrl, stars, toast, today } from '../util.ts';
import { readShopFields, setupCountryPicker, shopFieldsHtml } from './shopFields.ts';

/** 訪問記録の一覧（新しい順） */
export async function renderVisitList(root: HTMLElement): Promise<void> {
  const visits = (await getAll<Visit>('visits')).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  const countryCount = new Set(visits.map((v) => v.country)).size;
  root.innerHTML = `
    <header class="bar"><h1>訪問記録</h1><a class="btn" href="#/visit/new">＋ 記録</a></header>
    <p class="summary">${visits.length} 店舗・${countryCount} か国</p>
    ${visits.length === 0 ? '<p class="empty">まだ記録がありません。「＋ 記録」から最初のお店を登録しましょう。</p>' : ''}
    <ul class="cards">
      ${visits
        .map(
          (v) => `
        <li><a class="card" href="#/visit/${v.id}">
          ${v.photos[0] ? `<img class="thumb" src="${blobUrl(v.photos[0].blob)}" alt="">` : `<div class="thumb noimg">${flag(v.country)}</div>`}
          <div>
            <div class="title">${esc(v.shopName)}</div>
            <div class="sub">${flag(v.country)} ${esc(countryName(v.country))}・${esc(v.date)}</div>
            <div class="sub">${stars(v.rating)} ${esc(v.dishes)}</div>
          </div>
        </a></li>`,
        )
        .join('')}
    </ul>`;
}

/** 訪問記録の詳細 */
export async function renderVisitDetail(root: HTMLElement, id: string): Promise<void> {
  const v = await get<Visit>('visits', id);
  if (!v) {
    location.hash = '#/visits';
    return;
  }
  root.innerHTML = `
    <header class="bar"><a href="#/visits">‹ 戻る</a><a class="btn" href="#/visit/${v.id}/edit">編集</a></header>
    <h1>${esc(v.shopName)}</h1>
    <p class="sub">${flag(v.country)} ${esc(countryName(v.country))}・${esc(v.date)}</p>
    <p class="rating">${stars(v.rating)}</p>
    <div class="photos">${v.photos.map((p) => `<img src="${blobUrl(p.blob)}" alt="料理の写真">`).join('')}</div>
    ${v.dishes ? `<h2>食べた料理</h2><p>${esc(v.dishes)}</p>` : ''}
    ${v.memo ? `<h2>感想</h2><p class="pre">${esc(v.memo)}</p>` : ''}
    ${v.address ? `<h2>住所</h2><p>${esc(v.address)}</p>` : ''}
    <p class="actions">
      <a class="btn small secondary" href="${esc(googleMapsUrl(v))}" target="_blank" rel="noopener">📍 Googleマップ</a>
      ${v.url ? `<a class="btn small secondary" href="${esc(v.url)}" target="_blank" rel="noopener">お店のページ</a>` : ''}
    </p>
    <button class="danger" id="del">この記録を削除</button>`;
  root.querySelector('#del')!.addEventListener('click', async () => {
    if (!confirm(`「${v.shopName}」の記録を削除しますか？`)) return;
    await remove('visits', v.id);
    toast('削除しました');
    location.hash = '#/visits';
  });
}

/**
 * 訪問記録の登録・編集フォーム。
 * id があれば編集、fromCandidate があれば候補店の内容を引き継いで新規登録。
 */
export async function renderVisitForm(root: HTMLElement, id?: string, fromCandidate?: string, usePrefill = false): Promise<void> {
  const existing = id ? await get<Visit>('visits', id) : undefined;
  const cand = fromCandidate ? await get<Candidate>('candidates', fromCandidate) : undefined;
  const prefill = usePrefill ? takePrefill() : undefined;
  const base: Partial<Visit> = existing ?? (cand ? { ...cand, memo: '' } : (prefill ?? {}));
  const photos: Photo[] = [...(existing?.photos ?? [])];

  root.innerHTML = `
    <header class="bar"><a href="${existing ? `#/visit/${existing.id}` : '#/visits'}">‹ やめる</a></header>
    <h1>${existing ? '記録を編集' : '食べた店を記録'}</h1>
    <form id="f">
      ${shopFieldsHtml(base)}
      <label>訪問日<input type="date" name="date" required value="${esc(base.date ?? today())}"></label>
      <label>食べた料理<input name="dishes" placeholder="例：セビーチェ、ロモサルタード" value="${esc(base.dishes)}"></label>
      <fieldset class="stars"><legend>評価</legend>
        ${[1, 2, 3, 4, 5]
          .map((n) => `<label><input type="radio" name="rating" value="${n}" ${n === (base.rating ?? 3) ? 'checked' : ''}>${n}</label>`)
          .join('')}
      </fieldset>
      <label>感想<textarea name="memo" rows="4">${esc(base.memo)}</textarea></label>
      <div class="field">料理の写真
        <div class="photos edit" id="photos"></div>
        <label class="btn secondary">写真を追加<input type="file" accept="image/*" multiple hidden id="file"></label>
      </div>
      <button type="submit" class="btn wide">保存</button>
    </form>`;

  const photosEl = root.querySelector<HTMLDivElement>('#photos')!;
  const drawPhotos = () => {
    photosEl.innerHTML = photos
      .map((p, i) => `<div class="ph"><img src="${blobUrl(p.blob)}" alt=""><button type="button" data-i="${i}" aria-label="写真を削除">×</button></div>`)
      .join('');
  };
  drawPhotos();
  photosEl.addEventListener('click', (e) => {
    const i = (e.target as HTMLElement).dataset.i;
    if (i === undefined) return;
    photos.splice(Number(i), 1);
    drawPhotos();
  });
  root.querySelector<HTMLInputElement>('#file')!.addEventListener('change', async (e) => {
    const input = e.target as HTMLInputElement;
    for (const file of Array.from(input.files ?? [])) {
      try {
        photos.push({ id: newId(), blob: await resizeImage(file) });
      } catch {
        toast('読み込めない写真がありました');
      }
    }
    input.value = '';
    drawPhotos();
  });

  setupCountryPicker(root.querySelector<HTMLFormElement>('#f')!);
  root.querySelector<HTMLFormElement>('#f')!.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    const f = new FormData(form);
    const visit: Visit = {
      ...readShopFields(form, base),
      id: existing?.id ?? newId(),
      date: String(f.get('date')),
      dishes: String(f.get('dishes') ?? '').trim(),
      rating: Number(f.get('rating') ?? 3),
      memo: String(f.get('memo') ?? '').trim(),
      photos,
      createdAt: existing?.createdAt ?? Date.now(),
    };
    await put('visits', visit);
    if (cand) await remove('candidates', cand.id); // 候補から訪問済みへ移す
    toast('保存しました');
    location.hash = `#/visit/${visit.id}`;
  });
}
