import type { ShopInfo } from './types.ts';

/** 検索結果から登録画面へ店情報を渡すための一時置き場 */
const KEY = 'sekai-gourmet-prefill';

export function setPrefill(s: Partial<ShopInfo>): void {
  sessionStorage.setItem(KEY, JSON.stringify(s));
}

export function takePrefill(): Partial<ShopInfo> | undefined {
  const v = sessionStorage.getItem(KEY);
  sessionStorage.removeItem(KEY);
  return v ? (JSON.parse(v) as Partial<ShopInfo>) : undefined;
}
