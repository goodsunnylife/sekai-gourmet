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

/** 候補店（登録できる国は最大5か国。1か国に何店舗でも登録できる） */
export interface Candidate extends ShopInfo {
  id: string;
  memo: string;
  createdAt: number;
}

export const MAX_CANDIDATE_COUNTRIES = 5;

/** 候補に含まれる国の一覧（exceptId の候補は除いて数える＝編集中の自分自身） */
export function candidateCountries(list: Candidate[], exceptId?: string): Set<string> {
  return new Set(list.filter((c) => c.id !== exceptId).map((c) => c.country));
}
