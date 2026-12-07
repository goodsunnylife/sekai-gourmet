/** HTMLに埋め込む文字列のエスケープ */
export function esc(s: string | undefined | null): string {
  return (s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export function stars(n: number): string {
  return '★'.repeat(n) + '☆'.repeat(5 - n);
}

export function today(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function toast(msg: string): void {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  document.body.append(el);
  setTimeout(() => el.remove(), 2500);
}

/** Blob URL の後始末をまとめて行う */
const urls: string[] = [];
export function blobUrl(b: Blob): string {
  const u = URL.createObjectURL(b);
  urls.push(u);
  return u;
}
export function revokeBlobUrls(): void {
  while (urls.length) URL.revokeObjectURL(urls.pop()!);
}

/**
 * Googleマップで店を開くURL（iPhoneでGoogleマップアプリが入っていればアプリで開く）。
 * 店名＋住所で検索するので、地図上の店のページ（口コミ・営業時間）が出やすい。
 */
export function googleMapsUrl(s: { shopName: string; address?: string; lat?: number; lng?: number }): string {
  const query = [s.shopName, s.address].filter(Boolean).join(' ') || (s.lat !== undefined && s.lng !== undefined ? `${s.lat},${s.lng}` : '');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
