import { countryName, flag } from '../countries.ts';
import { get, getAll, newId, put, remove } from '../db.ts';
import { candidateCountries, MAX_CANDIDATE_COUNTRIES, type Candidate } from '../types.ts';
import { takePrefill } from '../prefill.ts';
import { esc, toast } from '../util.ts';
import { readShopFields, shopFieldsHtml } from './shopFields.ts';

export async function renderCandidateList(root: HTMLElement): Promise<void> {
  const list = (await getAll<Candidate>('candidates')).sort((a, b) => a.createdAt - b.createdAt);
  // 国ごとにまとめる（最初に登録した順）
  const groups = new Map<string, Candidate[]>();
  for (const c of list) groups.set(c.country, [...(groups.get(c.country) ?? []), c]);
  const full = groups.size >= MAX_CANDIDATE_COUNTRIES;
  root.innerHTML = `
    <header class="bar"><h1>候補の店</h1><a class="btn" href="#/candidate/new">＋ 候補</a></header>
    <p class="summary">${groups.size} / ${MAX_CANDIDATE_COUNTRIES} か国・${list.length} 店舗${full ? '（国はいっぱいです。登録済みの国の店は追加できます）' : ''}</p>
    ${list.length === 0 ? `<p class="empty">行ってみたいお店を${MAX_CANDIDATE_COUNTRIES}か国まで登録できます。1か国に何店舗でも登録できます。</p>` : ''}
    ${[...groups.entries()]
      .map(
        ([code, cs]) => `
      <h2 class="group">${flag(code)} ${esc(countryName(code))} <span class="sub">${cs.length}店舗</span></h2>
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
  root.querySelector<HTMLFormElement>('#f')!.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    const c: Candidate = {
      ...readShopFields(form, base),
      id: existing?.id ?? newId(),
      memo: String(new FormData(form).get('memo') ?? '').trim(),
      createdAt: existing?.createdAt ?? Date.now(),
    };
    const countries = candidateCountries(await getAll<Candidate>('candidates'), c.id);
    if (!countries.has(c.country) && countries.size >= MAX_CANDIDATE_COUNTRIES) {
      toast(`候補は${MAX_CANDIDATE_COUNTRIES}か国までです。別の国の候補を外すか、登録済みの国を選んでください`);
      return;
    }
    await put('candidates', c);
    toast('保存しました');
    location.hash = '#/candidates';
  });
}
