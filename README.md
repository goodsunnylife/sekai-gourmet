# 各国料理制覇

日本で食べられる世界各国の料理店の訪問記録をつけるiPhone向けWebアプリ（PWA）。

## 開発

```bash
npm install
npm run dev      # 開発サーバー
npm run build    # dist/ に本番用ファイルを出力
```

## 構成

- `src/types.ts` データの型（訪問記録・候補店）
- `src/db.ts` iPhone本体への保存（IndexedDB）
- `src/backup.ts` バックアップの書き出し・復元
- `src/views/` 各画面（記録・候補・設定）
- `src/views/map.ts` 世界地図（d3-geo、world-atlas 50m）
- `src/views/search.ts` 店の検索（`src/hotpepper.ts` から中継経由でAPIを呼び出し）
- `relay/worker.js` ホットペッパーAPIの中継（Cloudflare Workers）。APIがCORS・JSONPに対応していないため必要
- `public/sw.js` オフライン用のService Worker
- `src/countries.ts` 国の一覧（日本語名、地図用の国番号）

## 進み具合

- [x] ステップ2：訪問記録・写真・候補店（1か国5店舗まで）・バックアップ
- [x] ステップ3：世界地図の色塗り
- [x] ステップ4：ホットペッパーで店検索、GitHub Pagesに公開

## 公開

`main` に push すると GitHub Actions がビルドして GitHub Pages に公開します。

## iPhoneに入れる

1. iPhoneのSafariで公開URLを開く
2. 共有ボタン →「ホーム画面に追加」
3. ホーム画面のアイコンから起動し、「設定」でホットペッパーのAPIキーと中継URLを入力

店の検索は [ホットペッパーグルメ Webサービス](http://webservice.recruit.co.jp/) を利用しています。

## 中継（Cloudflare Workers）の準備

1. Cloudflareに登録し、Workers で「Hello World」から新しいWorkerを作成
2. コード編集画面で中身を `relay/worker.js` の内容に置き換えて Deploy
3. 表示されたURL（`https://〜.workers.dev`）をアプリの「設定」→「中継URL」に入力
