/** 料理の写真（縮小済みJPEG） */
export interface Photo {
  id: string;
  blob: Blob;
}

/** 店の基本情報（検索結果・手入力どちらでも同じ形） */
export interface ShopInfo {
  shopName: string;
  address: string;
  lat?: number;
  lng?: number;
  /** 料理の国（ISO 3166-1 alpha-2。例: "PE"） */
  country: string;
  /** 検索元（"hotpepper" など）とそのID。手入力なら undefined */
  source?: string;
  sourceId?: string;
  url?: string;
}

/** 訪問記録 */
export interface Visit extends ShopInfo {
  id: string;
  date: string; // YYYY-MM-DD
  dishes: string;
  rating: number; // 1〜5
  memo: string;
  photos: Photo[];
  createdAt: number;
}

/** 候補店（1か国につき最大5店舗。国の数は無制限） */
export interface Candidate extends ShopInfo {
  id: string;
  memo: string;
  createdAt: number;
}

export const MAX_CANDIDATES_PER_COUNTRY = 5;

/** その国の候補の数（exceptId の候補は除いて数える＝編集中の自分自身） */
export function countCandidatesIn(list: Candidate[], country: string, exceptId?: string): number {
  return list.filter((c) => c.country === country && c.id !== exceptId).length;
}
