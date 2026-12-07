import { exportBackup, importBackup, shareOrDownload } from '../backup.ts';
import { getSetting, setSetting } from '../db.ts';
import { verifyKey } from '../hotpepper.ts';
import { esc, toast } from '../util.ts';

export const HOTPEPPER_KEY = 'hotpepperApiKey';

export async function renderSettings(root: HTMLElement): Promise<void> {
  const key = (await getSetting<string>(HOTPEPPER_KEY)) ?? '';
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
    <section>
      <h2>ホットペッパーAPIキー</h2>
      <p class="sub">店の検索に使います。キーはこのiPhoneの中にだけ保存されます。</p>
      <form id="keyform">
        <input name="key" autocomplete="off" value="${esc(key)}" placeholder="APIキーを貼り付け">
        <button class="btn" type="submit">保存</button>
      </form>
      <button class="btn wide secondary" id="verify">キーを確認</button>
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
  root.querySelector<HTMLFormElement>('#keyform')!.addEventListener('submit', async (e) => {
    e.preventDefault();
    await setSetting(HOTPEPPER_KEY, cleanKey(String(new FormData(e.target as HTMLFormElement).get('key') ?? '')));
    toast('保存しました');
  });
  root.querySelector('#verify')!.addEventListener('click', async () => {
    const out = root.querySelector<HTMLParagraphElement>('#verifyResult')!;
    const k = cleanKey(root.querySelector<HTMLInputElement>('#keyform input')!.value);
    if (!k) {
      out.textContent = 'キーが入力されていません';
      return;
    }
    out.textContent = '確認中…';
    out.textContent = (await verifyKey(k))
      ? '✅ このキーで検索できます（まだなら「保存」を押してください）'
      : '❌ このキーは使えないようです。メールで届いたキーを、前後の空白を含めずにそのまま貼り付けてください';
  });
}

/** 貼り付け時に紛れ込みやすい空白・改行・全角文字を取り除く */
function cleanKey(s: string): string {
  return s.normalize('NFKC').replace(/\s+/g, '');
}
