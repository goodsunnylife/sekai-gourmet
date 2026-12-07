import { countryName, flag } from '../countries.ts';
import { get, getAll, newId, put, remove } from '../db.ts';
import { countCandidatesIn, MAX_CANDIDATES_PER_COUNTRY, type Candidate } from '../types.ts';
import { takePrefill } from '../prefill.ts';
import { esc, googleMapsUrl, toast } from '../util.ts';
import { readShopFields, setupCountryPicker, shopFieldsHtml } from './shopFields.ts';

export async function renderCandidateList(root: HTMLElement): Promise<void> {
  const list = (await getAll<Candidate>('candidates')).sort((a, b) => a.createdAt - b.createdAt);
  // 国ごとにまとめる（最初に登録した順）
  const groups = new Map<string, Candidate[]>();
  for (const c of list) groups.set(c.country, [...(groups.get(c.country) ?? []), c]);
  root.innerHTML = `
    <header class="bar"><h1>候補の店</h1><a class="btn" href="#/candidate/new">＋ 候補</a></header>
    <p class="summary">${groups.size} か国・${list.length} 店舗（1か国につき${MAX_CANDIDATES_PER_COUNTRY}店舗まで）</p>
    ${list.length === 0 ? `<p class="empty">行ってみたいお店を、1か国につき${MAX_CANDIDATES_PER_COUNTRY}店舗まで登録できます。</p>` : ''}
    ${[...groups.entries()]
      .map(
        ([code, cs]) => `
      <h2 class="group">${flag(code)} ${esc(countryName(code))} <span class="sub">${cs.length} / ${MAX_CANDIDATES_PER_COUNTRY} 店舗</span></h2>
      <ul class="cards">
        ${cs
          .map(
            (c) => `
          <li class="card">
            <div class="grow">
              <div class="title">${esc(c.shopName)}</div>
              ${c.address ? `<div class="sub">${esc(c.address)}</div>` : ''}
              ${c.memo ? `<div class="sub">${esc(c.memo)}</div>` : ''}
              <div class="actions">
                <a class="btn small" href="#/visit/new?from=${c.id}">訪問した</a>
                <a class="btn small secondary" href="${esc(googleMapsUrl(c))}" target="_blank" rel="noopener">📍 地図</a>
                <a class="btn small secondary" href="#/candidate/${c.id}/edit">編集</a>
                <button class="btn small danger" data-del="${c.id}">削除</button>
              </div>
            </div>
          </li>`,
          )
          .join('')}
      </ul>`,
      )
      .join('')}`;
  root.querySelectorAll<HTMLButtonElement>('[data-del]').forEach((b) =>
    b.addEventListener('click', async () => {
      const c = list.find((x) => x.id === b.dataset.del)!;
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
