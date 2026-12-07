import { exportBackup, importBackup, shareOrDownload } from '../backup.ts';
import { describeResult, importCandidateList, parseCandidateList, PRESET_LISTS } from '../candidateImport.ts';
import { getSetting, setSetting } from '../db.ts';
import { verifyConfig, type HpConfig } from '../hotpepper.ts';
import { MAX_CANDIDATES_PER_COUNTRY } from '../types.ts';
import { esc, toast } from '../util.ts';

export const HOTPEPPER_KEY = 'hotpepperApiKey';
export const RELAY_URL = 'hotpepperRelayUrl';

/** 貼り付け時に紛れ込みやすい空白・改行・全角文字を取り除く */
export function clean(s: string): string {
  return s.normalize('NFKC').replace(/\s+/g, '');
}

/** 検索に必要な設定（どちらか欠けていれば undefined） */
export async function getHpConfig(): Promise<HpConfig | undefined> {
  const key = clean((await getSetting<string>(HOTPEPPER_KEY)) ?? '');
  const relay = clean((await getSetting<string>(RELAY_URL)) ?? '');
  return key && relay ? { key, relay } : undefined;
}

export async function renderSettings(root: HTMLElement): Promise<void> {
  const key = (await getSetting<string>(HOTPEPPER_KEY)) ?? '';
  const relay = (await getSetting<string>(RELAY_URL)) ?? '';
  const persisted = (await navigator.storage?.persisted?.()) ?? false;
  root.innerHTML = `
    <header class="bar"><h1>設定</h1></header>
    <section>
      <h2>バックアップ</h2>
      <p class="sub">記録・写真・候補店を1つのファイルに書き出します。共有メニューの「"ファイル"に保存」でiCloud Driveに保存してください。月に1回、記録したついでに書き出すのがおすすめです。</p>
      <button class="btn wide" id="export">バックアップを書き出す</button>
      <label class="btn wide secondary">バックアップから復元<input type="file" accept="application/json,.json" hidden id="import"></label>
      <p class="sub">保存状態：${persisted ? '永続保存（自動削除されにくい状態）' : '通常（ホーム画面から開くと永続保存になりやすくなります）'}</p>
    </section>
    <section id="lists">
      <h2>候補リストの取り込み</h2>
      <p class="sub">まとめて調べたお店を候補に追加します。今ある記録・候補は消えません。すでに候補にある店と、1か国${MAX_CANDIDATES_PER_COUNTRY}店舗を超える分は追加しません。</p>
      ${PRESET_LISTS.map((l, i) => `<button class="btn wide" data-preset="${i}">「${esc(l.label)}」を取り込む</button>`).join('')}
      <label class="btn wide secondary">候補リストのファイルから取り込む<input type="file" accept="application/json,.json" hidden id="importList"></label>
      <p class="sub" id="listResult"></p>
    </section>
    <section>
      <h2>店の検索（ホットペッパー）</h2>
      <p class="sub">APIキーと中継URLは、このiPhoneの中にだけ保存されます。</p>
      <form id="keyform">
        <label>APIキー<input name="key" autocomplete="off" value="${esc(key)}" placeholder="APIキーを貼り付け"></label>
        <label>中継URL<input name="relay" type="url" autocomplete="off" value="${esc(relay)}" placeholder="https://〜.workers.dev"></label>
        <button class="btn wide" type="submit">保存</button>
      </form>
      <button class="btn wide secondary" id="verify">検索できるか確認</button>
      <p class="sub" id="verifyResult"></p>
    </section>`;

  root.querySelector('#export')!.addEventListener('click', async () => {
    await shareOrDownload(await exportBackup());
  });
  root.querySelector<HTMLInputElement>('#import')!.addEventListener('change', async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    if (!confirm('今あるデータをバックアップの内容で置き換えます。よろしいですか？')) return;
    try {
      const r = await importBackup(file);
      toast(`復元しました（記録${r.visits}件・候補${r.candidates}件）`);
    } catch (err) {
      toast(`復元できませんでした：${(err as Error).message}`);
    }
  });
  const listResult = root.querySelector<HTMLParagraphElement>('#listResult')!;
  const runImport = async (getText: () => Promise<string>) => {
    listResult.textContent = '取り込み中…';
    try {
      const list = parseCandidateList(await getText());
      if (!confirm(`「${list.title}」の${list.candidates.length}店舗を候補に追加します。よろしいですか？`)) {
        listResult.textContent = '';
        return;
      }
      listResult.textContent = describeResult(await importCandidateList(list));
    } catch (err) {
      listResult.textContent = `取り込めませんでした：${(err as Error).message}`;
    }
  };
  root.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((b) =>
    b.addEventListener('click', () =>
      runImport(async () => {
        const res = await fetch(PRESET_LISTS[Number(b.dataset.preset)].file, { cache: 'no-store' });
        if (!res.ok) throw new Error('リストを読み込めませんでした（通信状態を確認してください）');
        return res.text();
      }),
    ),
  );
  root.querySelector<HTMLInputElement>('#importList')!.addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // 同じファイルをもう一度選べるように
    if (file) runImport(() => file.text());
  });
  const form = root.querySelector<HTMLFormElement>('#keyform')!;
  const readForm = (): HpConfig => {
    const f = new FormData(form);
    return { key: clean(String(f.get('key') ?? '')), relay: clean(String(f.get('relay') ?? '')) };
  };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const cfg = readForm();
    await setSetting(HOTPEPPER_KEY, cfg.key);
    await setSetting(RELAY_URL, cfg.relay);
    toast('保存しました');
  });
  root.querySelector('#verify')!.addEventListener('click', async () => {
    const out = root.querySelector<HTMLParagraphElement>('#verifyResult')!;
    const cfg = readForm();
    if (!cfg.key || !cfg.relay) {
      out.textContent = 'APIキーと中継URLの両方を入力してください';
      return;
    }
    out.textContent = '確認中…';
    const err = await verifyConfig(cfg);
    out.textContent = err ? `❌ ${err}` : '✅ 検索できます（まだなら「保存」を押してください）';
  });
}
