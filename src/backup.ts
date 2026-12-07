import { clear, getAll, put } from './db.ts';
import type { Candidate, Visit } from './types.ts';

const FORMAT = 'sekai-gourmet-backup';
const VERSION = 1;

interface BackupFile {
  format: typeof FORMAT;
  version: number;
  exportedAt: string;
  visits: (Omit<Visit, 'photos'> & { photos: { id: string; dataUrl: string }[] })[];
  candidates: Candidate[];
}

function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });
}

async function dataUrlToBlob(u: string): Promise<Blob> {
  return (await fetch(u)).blob();
}

/** 記録・写真・候補店をまとめて1つのJSONファイルにする */
export async function exportBackup(): Promise<File> {
  const visits = await getAll<Visit>('visits');
  const candidates = await getAll<Candidate>('candidates');
  const data: BackupFile = {
    format: FORMAT,
    version: VERSION,
    exportedAt: new Date().toISOString(),
    visits: await Promise.all(
      visits.map(async (v) => ({
        ...v,
        photos: await Promise.all(v.photos.map(async (p) => ({ id: p.id, dataUrl: await blobToDataUrl(p.blob) }))),
      })),
    ),
    candidates,
  };
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return new File([JSON.stringify(data)], `sekai-gourmet-${stamp}.json`, { type: 'application/json' });
}

/** iPhoneでは共有シートから「ファイルに保存」でiCloud Driveに置ける。共有できない環境ではダウンロード */
export async function shareOrDownload(file: File): Promise<void> {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: file.name });
      return;
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

/** バックアップから復元する（今あるデータは置き換え） */
export async function importBackup(file: File): Promise<{ visits: number; candidates: number }> {
  const data = JSON.parse(await file.text()) as BackupFile;
  if (data.format !== FORMAT) throw new Error('このアプリのバックアップファイルではありません');
  const visits: Visit[] = await Promise.all(
    data.visits.map(async (v) => ({
      ...v,
      photos: await Promise.all(v.photos.map(async (p) => ({ id: p.id, blob: await dataUrlToBlob(p.dataUrl) }))),
    })),
  );
  await clear('visits');
  await clear('candidates');
  for (const v of visits) await put('visits', v);
  for (const c of data.candidates) await put('candidates', c);
  return { visits: visits.length, candidates: data.candidates.length };
}
