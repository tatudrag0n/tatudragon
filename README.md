# tatudragon

https://tatudragon.mct-official.com/ のソース。**ここが正本です。**
officialsites リポジトリ側にあった旧ページは使っていません。

assets-only Cloudflare Worker `tatudragon` として配信しています。
Custom Domain（tatudragon.mct-official.com）は Cloudflare ダッシュボード側で
付け替え済みなので、`wrangler.jsonc` に routes は書きません
（書くと付け替えを上書きする恐れがあります）。

## ページの構成

ページは1画面だけです。TEXROOT製モニターの画面内にメニューのカルーセル、
手前にデンモク（カラオケの選曲用タッチパネル端末）が置かれた一点透視のシーンで、スクロールはありません。

- 開いた直後は電源OFF（モニター消灯＋デンモク、電源ボタンの真上の「power on ↓」の誘導と
  電源ボタンの脈動）です。電源ボタンを押すとPCの起動ムービー
  （電源ON→POST画面→OSローディング、約5秒）が流れ、終わると
  メニューシーンが現れます。クリック / キー / タップでスキップできます。
  もう一度電源を押すと画面が消え、再度押すと起動ムービーが再生されます
- パネルは常時ゆっくり浮遊し、影も高さに同期して大きさ・濃さ・
  ぼけが変わります。モーションは常時有効です
  （`prefers-reduced-motion` では止めません。本人のPCで動きが
  見えなかったため、判定自体を外しています）
- メニュー項目は7つ: YouTube（歌ってみた）/ Instagram / X / Github /
  Mifron / Crewmate / マシュマロ。約51.4°刻みの真円リングに並び、中央が選択中、
  左右は前後の項目が傾いて見えます。後ろ側に回ったパネルは
  背面（暗い筐体＋放熱スリット＋ネジ）として隙間から見えます
- パネル表示はアイコン＋項目名のみ（Mifron / Crewmate は実ロゴ画像、
  マシュマロはオリジナル描画、他はインラインSVG）
- 操作はデンモクで行います: 画面の一覧（曲名風の項目名＋アーティスト名
  tatudragon）をタップで選択、◀▶で前後移動、「予約」ボタンで選択中の
  リンクを新しいタブで開きます。キーボードの数字1〜7・矢印・Enterでも
  操作できます。実在機種のロゴ・画面は使わないオリジナルの選曲画面です
- 音はWebAudio合成（外部ファイルなし）: 起動ビープ・POSTのクリック音・
  ローディング音・メニュー表示音と、選択移動/決定/電源ON・OFFの操作音。
  電源ボタンの押下がユーザー操作になるため、起動音も頭から鳴ります
- 背景の壁と床の境目はモニターの下ベゼルで、左にTEXROOTロゴ、
  右に電源LEDがあります。デンモクはベゼルの手前（画面外側）です

## ファイル構成

```
public/
  index.html        ページ本体（1枚だけ。パネル・デンモク・起動画面のDOM）
  _headers          CSP 等のセキュリティヘッダ（HTML・アセットとも再検証必須）
  assets/
    styles.css      シーン全体の描画（一点透視・質感・起動ムービーのアニメーション）
    main.js         カルーセルとデンモク操作
    mifron-logo.webp    Mifron実ロゴ
    crewmate-logo.webp  Crewmate実ロゴ（ワードマーク）
    favicon.webp
    og.jpg          共有プレビュー画像（1200×630、実シーンのスクリーンショット由来）
wrangler.jsonc
deploy.py           デプロイ用（下記）
```

生成画像・ストック写真は使いません。ロゴは実物、og.jpg は本番シーンの
スクリーンショットを加工したものです。

## デプロイ方法

Muse 環境（custom.cloudflare 経由）:

```bash
python3 deploy.py
```

`deploy.py` は dynamic_credentials の surrogate を `CLOUDFLARE_API_TOKEN` として
wrangler に渡すだけです。トークンをファイルやログに書きません。

手元でやる場合:

```bash
npx wrangler deploy
```

注意: アセットは再検証必須にしたが、念のためアセット（CSS / JS / ロゴ）を
変えたら `public/index.html` 内のバージョンクエリ（`?v=...`）を必ず上げてから
デプロイすること。上げ忘れると古いCSS/JSが新しいHTMLと組み合わさります。

デプロイ後の確認:

- https://tatudragon.mct-official.com/ が 200 で、初期状態が電源OFF
  （消灯＋「power on ↓」）で、電源ボタンを押すと起動ムービー→
  メニュー表示になるか
- デンモクの一覧タップ・◀▶・キーボードで選択が回るか、「予約」で遷移するか
- レスポンスヘッダに `Content-Security-Policy` があるか

壊したら Cloudflare ダッシュボードの Worker `tatudragon` → バージョン履歴から
旧バージョンへロールバックできます。

## メニュー項目を変更する手順

1. `public/index.html` の `.ring` 内の `<a class="panel">` をコピーして、
   リンク先・アイコン・項目名を書き換える（項目数はデンモクの一覧と
   対応するので（`index.html` の `.dm-list` の行も増減する）、増減したら `main.js` の選択ロジックも合わせる）
2. ロゴ画像を使う場合は `public/assets/<名前>-logo.webp` に置き、
   バージョンクエリ付きで参照する
3. バージョンクエリを上げて `python3 deploy.py` でデプロイし、上の確認をする

リンクは確認済みのURLだけ書くこと。URLが分からないものはリンクなしで名前だけ書く。
