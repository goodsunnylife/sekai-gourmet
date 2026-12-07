import { distanceKm, formatDistance, getCurrentPosition, parseArea } from '../area.ts';
import { countryName, flag } from '../countries.ts';
import { get, getAll, newId, put, remove } from '../db.ts';
import { countCandidatesIn, MAX_CANDIDATES_PER_COUNTRY, type Candidate } from '../types.ts';
import { takePrefill } from '../prefill.ts';
import { esc, googleMapsUrl, toast } from '../util.ts';
import { readShopFields, setupCountryPicker, shopFieldsHtml } from './shopFields.ts';

/** 候補画面の絞り込み・並べ替えの状態（画面を行き来しても残す） */
const view = {
  pref: '',
  city: '',
  near: false,
  pos: null as { lat: number; lng: number } | null,
};

function cardHtml(c: Candidate, distance?: number, showCountry = false): string {
  return `
    <li class="card">
      <div class="grow">
        <div class="title">${showCountry ? `${flag(c.country)} ` : ''}${esc(c.shopName)}</div>
        ${
          distance !== undefined
            ? `<div class="dist">📍 約${formatDistance(distance)}${showCountry ? `・${esc(countryName(c.country))}` : ''}</div>`
            : showCountry ? `<div class="sub">${esc(countryName(c.country))}・位置情報なし</div>` : ''
        }
        ${c.address ? `<div class="sub">${esc(c.address)}</div>` : ''}
        ${c.memo ? `<div class="sub">${esc(c.memo)}</div>` : ''}
        <div class="actions">
          <a class="btn small" href="#/visit/new?from=${c.id}">訪問した</a>
          <a class="btn small secondary" href="${esc(googleMapsUrl(c))}" target="_blank" rel="noopener">📍 地図</a>
          <a class="btn small secondary" href="#/candidate/${c.id}/edit">編集</a>
          <button class="btn small danger" data-del="${c.id}">削除</button>
        </div>
      </div>
    </li>`;
}

export async function renderCandidateList(root: HTMLElement): Promise<void> {
  const all = (await getAll<Candidate>('candidates')).sort((a, b) => a.createdAt - b.createdAt);
  const areas = new Map(all.map((c) => [c.id, parseArea(c.address)]));

  // 絞り込みの選択肢（登録済みの店の住所から作る）
  const prefs = [...new Set(all.map((c) => areas.get(c.id)!.pref).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ja'));
  if (view.pref && !prefs.includes(view.pref)) view.pref = '';
  const cities = [...new Set(all.filter((c) => areas.get(c.id)!.pref === view.pref).map((c) => areas.get(c.id)!.city).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'ja'),
  );
  if (view.city && !cities.includes(view.city)) view.city = '';

  const list = all.filter((c) => {
    const a = areas.get(c.id)!;
    return (!view.pref || a.pref === view.pref) && (!view.city || a.city === view.city);
  });
  const countries = new Set(all.map((c) => c.country)).size;

  let body: string;
  if (view.near && view.pos) {
    // 近い順：位置情報のある店を距離順に、ない店（手入力）は最後に
    const withDist = list.map((c) => ({ c, d: c.lat !== undefined && c.lng !== undefined ? distanceKm(view.pos!, { lat: c.lat, lng: c.lng }) : undefined }));
    withDist.sort((a, b) => (a.d ?? Infinity) - (b.d ?? Infinity));
    body = `<ul class="cards">${withDist.map(({ c, d }) => cardHtml(c, d, true)).join('')}</ul>`;
  } else {
    const groups = new Map<string, Candidate[]>();
    for (const c of list) groups.set(c.country, [...(groups.get(c.country) ?? []), c]);
    body = [...groups.entries()]
      .map(
        ([code, cs]) => `
      <h2 class="group">${flag(code)} ${esc(countryName(code))} <span class="sub">${countCandidatesIn(all, code)} / ${MAX_CANDIDATES_PER_COUNTRY} 店舗</span></h2>
      <ul class="cards">${cs.map((c) => cardHtml(c)).join('')}</ul>`,
      )
      .join('');
  }

  root.innerHTML = `
    <header class="bar"><h1>候補の店</h1><a class="btn" href="#/candidate/new">＋ 候補</a></header>
    <p class="summary">${countries} か国・${all.length} 店舗（1か国につき${MAX_CANDIDATES_PER_COUNTRY}店舗まで）</p>
    <p class="sub"><a href="#/settings">📥 おすすめの候補リストを取り込む</a></p>
    ${
      all.length === 0
        ? `<p class="empty">行ってみたいお店を、1か国につき${MAX_CANDIDATES_PER_COUNTRY}店舗まで登録できます。</p>`
        : `
    <div class="filters">
      <select id="fPref" aria-label="都道府県"><option value="">都道府県：すべて</option>${prefs
        .map((p) => `<option ${p === view.pref ? 'selected' : ''}>${esc(p)}</option>`)
        .join('')}</select>
      <select id="fCity" aria-label="市区町村" ${view.pref ? '' : 'disabled'}><option value="">市区町村：すべて</option>${cities
        .map((c) => `<option ${c === view.city ? 'selected' : ''}>${esc(c)}</option>`)
        .join('')}</select>
    </div>
    <div class="seg">
      <button data-mode="country" class="${view.near ? '' : 'on'}">国別</button>
      <button data-mode="near" class="${view.near ? 'on' : ''}">📍 現在地から近い順</button>
    </div>
    ${view.pref || view.city ? `<p class="sub">${list.length} 店舗を表示中</p>` : ''}
    ${list.length === 0 ? '<p class="empty">条件に合う候補がありません。</p>' : body}`
    }`;

  root.querySelector<HTMLSelectElement>('#fPref')?.addEventListener('change', (e) => {
    view.pref = (e.target as HTMLSelectElement).value;
    view.city = '';
    renderCandidateList(root);
  });
  root.querySelector<HTMLSelectElement>('#fCity')?.addEventListener('change', (e) => {
    view.city = (e.target as HTMLSelectElement).value;
    renderCandidateList(root);
  });
  root.querySelectorAll<HTMLButtonElement>('.seg button').forEach((b) =>
    b.addEventListener('click', async () => {
      if (b.dataset.mode === 'country') {
        view.near = false;
        return renderCandidateList(root);
      }
      b.textContent = '現在地を取得中…';
      try {
        view.pos = await getCurrentPosition(); // 押すたびに取り直す（外出先で移動するため）
        view.near = true;
      } catch {
        toast('現在地を取得できませんでした（位置情報の許可を確認してください）');
      }
      renderCandidateList(root);
    }),
  );
  root.querySelectorAll<HTMLButtonElement>('[data-del]').forEach((b) =>
    b.addEventListener('click', async () => {
      const c = all.find((x) => x.id === b.dataset.del)!;
      if (!confirm(`「${c.shopName}」を候補から外しますか？`)) return;
      await remove('candidates', c.id);
      renderCandidateList(root);
    }),
  );
}

/** 候補店の登録・編集。prefill は検索結果からの登録（ステップ4）で使う */
export async function renderCandidateForm(root: HTMLElement, id?: string, usePrefill = false): Promise<void> {
  const prefill: Partial<Candidate> | undefined = usePrefill ? takePrefill() : undefined;
  const existing = id ? await get<Candidate>('candidates', id) : undefined;
  const base: Partial<Candidate> = existing ?? prefill ?? {};
  root.innerHTML = `
    <header class="bar"><a href="#/candidates">‹ やめる</a></header>
    <h1>${existing ? '候補を編集' : '候補の店を登録'}</h1>
    <form id="f">
      ${shopFieldsHtml(base)}
      <label>メモ<textarea name="memo" rows="3" placeholder="例：ランチ営業あり、友人のおすすめ">${esc(base.memo)}</textarea></label>
      <button type="submit" class="btn wide">保存</button>
    </form>`;
  setupCountryPicker(root.querySelector<HTMLFormElement>('#f')!);
  root.querySelector<HTMLFormElement>('#f')!.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    const c: Candidate = {
      ...readShopFields(form, base),
      id: existing?.id ?? newId(),
      memo: String(new FormData(form).get('memo') ?? '').trim(),
      createdAt: existing?.createdAt ?? Date.now(),
    };
    if (countCandidatesIn(await getAll<Candidate>('candidates'), c.country, c.id) >= MAX_CANDIDATES_PER_COUNTRY) {
      toast(`この国の候補はすでに${MAX_CANDIDATES_PER_COUNTRY}店舗あります。候補画面で入れ替えてください`);
      return;
    }
    await put('candidates', c);
    toast('保存しました');
    location.hash = '#/candidates';
  });
}
