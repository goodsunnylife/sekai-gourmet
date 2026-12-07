import { COUNTRIES } from '../countries.ts';
import type { ShopInfo } from '../types.ts';
import { esc } from '../util.ts';

/** 店名・住所・国の入力欄（訪問記録と候補店で共通） */
export function shopFieldsHtml(s: Partial<ShopInfo>): string {
  const options = COUNTRIES.map(
    (c) => `<option value="${c.code}" ${c.code === s.country ? 'selected' : ''}>${esc(c.name)}</option>`,
  ).join('');
  return `
    <label>店名<input name="shopName" required value="${esc(s.shopName)}"></label>
    <label>料理の国
      <select name="country" required>
        <option value="" ${s.country ? '' : 'selected'} disabled>選んでください</option>${options}
      </select>
    </label>
    <label>住所<input name="address" value="${esc(s.address)}"></label>`;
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
