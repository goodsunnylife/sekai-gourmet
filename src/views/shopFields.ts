import { COUNTRIES, flag, normalizeForSearch, searchCountries } from '../countries.ts';
import type { ShopInfo } from '../types.ts';
import { esc } from '../util.ts';

/** 店名・住所・国の入力欄（訪問記録と候補店で共通） */
export function shopFieldsHtml(s: Partial<ShopInfo>): string {
  return `
    <label>店名<input name="shopName" required value="${esc(s.shopName)}"></label>
    <div class="field">料理の国
      <input type="search" id="countryQuery" placeholder="国名を入力して絞り込み（例：ぺるー、タイ、peru）" autocomplete="off" enterkeyhint="done">
      <select name="country" required data-initial="${esc(s.country)}"></select>
    </div>
    <label>住所<input name="address" value="${esc(s.address)}"></label>`;
}

/** 国の絞り込み検索を動かす（フォームを表示した後に呼ぶ） */
export function setupCountryPicker(form: HTMLFormElement): void {
  const input = form.querySelector<HTMLInputElement>('#countryQuery')!;
  const select = form.querySelector<HTMLSelectElement>('select[name=country]')!;
  let current = select.dataset.initial ?? '';

  const draw = () => {
    const q = normalizeForSearch(input.value);
    const list = searchCountries(input.value);
    if (q) {
      // 名前がぴったり一致する国、または1件だけに絞れた国を自動で選ぶ。
      // 前に選んでいた国が絞り込みの結果にない場合は選択を外す
      const exact = list.find((c) => c.search.includes(q));
      if (exact) current = exact.code;
      else if (list.length === 1) current = list[0].code;
      else if (!list.some((c) => c.code === current)) current = '';
    }
    const opts = q ? list : COUNTRIES;
    select.innerHTML =
      (current ? '' : `<option value="" selected disabled>${opts.length ? `${opts.length}件から選んでください` : '見つかりません'}</option>`) +
      opts.map((c) => `<option value="${c.code}" ${c.code === current ? 'selected' : ''}>${flag(c.code)} ${esc(c.name)}</option>`).join('');
  };
  input.addEventListener('input', draw);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault(); // 入力中のEnterで保存されないように
      const first = searchCountries(input.value)[0];
      if (first) {
        current = first.code;
        draw();
      }
      input.blur();
    }
  });
  select.addEventListener('change', () => {
    current = select.value;
  });
  draw();
}

/** フォームから店情報を取り出す。検索由来の情報（座標・ID）は base から引き継ぐ */
export function readShopFields(form: HTMLFormElement, base: Partial<ShopInfo>): ShopInfo {
  const f = new FormData(form);
  return {
    shopName: String(f.get('shopName') ?? '').trim(),
    address: String(f.get('address') ?? '').trim(),
    country: String(f.get('country') ?? ''),
    lat: base.lat,
    lng: base.lng,
    source: base.source,
    sourceId: base.sourceId,
    url: base.url,
  };
}
