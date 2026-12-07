import { exportBackup, importBackup, shareOrDownload } from '../backup.ts';
import { getSetting, setSetting } from '../db.ts';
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
    await setSetting(HOTPEPPER_KEY, String(new FormData(e.target as HTMLFormElement).get('key') ?? '').trim());
    toast('保存しました');
  });
}
