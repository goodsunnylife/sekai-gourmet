import { COUNTRIES } from './countries.ts';
import { getAll, newId, put } from './db.ts';
import { countCandidatesIn, MAX_CANDIDATES_PER_COUNTRY, type Candidate, type ShopInfo } from './types.ts';

/**
 * 候補リストファイル（候補店だけをまとめたJSON）。
 * バックアップと違い、今あるデータは消さずに「足すだけ」。
 */
export const LIST_FORMAT = 'sekai-gourmet-candidates';

export interface CandidateListItem extends Omit<ShopInfo, 'country'> {
  country: string; // ISO 3166-1 alpha-2
  memo?: string;
  prefecture?: string; // 表示・確認用（取り込みでは使わない。住所から求める）
  city?: string;
}

export interface CandidateListFile {
  format: typeof LIST_FORMAT;
  version: 1;
  title: string;
  createdAt: string;
  candidates: CandidateListItem[];
}

/** アプリに同梱しているおすすめリスト（public/lists/ に置いたファイル） */
export const PRESET_LISTS = [{ file: 'lists/kitakanto-chiba-2026-12.json', label: '北関東・千葉の各国料理店（2026年12月調べ）' }];

export interface ImportResult {
  added: number;
  duplicate: number; // すでに候補にある店
  full: string[]; // 5店舗埋まっていて入らなかった店
  invalid: number; // 国や店名が読めなかった行
}

const KNOWN = new Set(COUNTRIES.map((c) => c.code));

/** 同じ店かどうかの判定用（空白・記号・全角半角の違いを無視） */
function key(s: string | undefined): string {
  return (s ?? '').normalize('NFKC').replace(/[\s・,，、()（）\-ー−]/g, '').toLowerCase();
}

function isSameShop(a: ShopInfo, b: ShopInfo): boolean {
  if (a.source && a.sourceId && a.source === b.source && a.sourceId === b.sourceId) return true;
  if (a.url && a.url === b.url) return true;
  return key(a.shopName) === key(b.shopName) && (!a.address || !b.address || key(a.address) === key(b.address));
}

function num(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

export function parseCandidateList(text: string): CandidateListFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('ファイルを読めませんでした（JSONではありません）');
  }
  const d = data as Partial<CandidateListFile>;
  if (d?.format !== LIST_FORMAT || !Array.isArray(d.candidates)) throw new Error('候補リストのファイルではありません');
  return d as CandidateListFile;
}

/** 候補リストを今の候補に追加する（重複と、5店舗を超える分は飛ばす） */
export async function importCandidateList(list: CandidateListFile): Promise<ImportResult> {
  const existing = await getAll<Candidate>('candidates');
  const result: ImportResult = { added: 0, duplicate: 0, full: [], invalid: 0 };
  const now = Date.now();
  for (const [i, item] of list.candidates.entries()) {
    const country = String(item.country ?? '').toUpperCase();
    const shopName = String(item.shopName ?? '').trim();
    if (!KNOWN.has(country) || !shopName) {
      result.invalid++;
      continue;
    }
    const c: Candidate = {
      id: newId(),
      shopName,
      address: String(item.address ?? '').trim(),
      lat: num(item.lat),
      lng: num(item.lng),
      country,
      source: item.source || undefined,
      sourceId: item.sourceId || undefined,
      url: item.url || undefined,
      memo: String(item.memo ?? '').trim(),
      createdAt: now + i, // リストの順番を保つ
    };
    if (existing.some((e) => isSameShop(e, c))) {
      result.duplicate++;
      continue;
    }
    if (countCandidatesIn(existing, country) >= MAX_CANDIDATES_PER_COUNTRY) {
      result.full.push(shopName);
      continue;
    }
    await put('candidates', c);
    existing.push(c);
    result.added++;
  }
  return result;
}

export function describeResult(r: ImportResult): string {
  const parts = [`${r.added}店舗を追加しました`];
  if (r.duplicate) parts.push(`${r.duplicate}店舗はすでに候補にあります`);
  if (r.full.length) parts.push(`${r.full.length}店舗はその国の候補が${MAX_CANDIDATES_PER_COUNTRY}店舗埋まっているため入りませんでした（${r.full.join('、')}）`);
  if (r.invalid) parts.push(`${r.invalid}件は読み取れませんでした`);
  return parts.join('。') + '。';
}
