# tatudragon

https://tatudragon.mct-official.com/ のソース。**ここが正本です。**
officialsites リポジトリ側にあった旧ページは使っていません。

assets-only Cloudflare Worker `tatudragon` として配信しています。
Custom Domain（tatudragon.mct-official.com）は Cloudflare ダッシュボード側で
付け替え済みなので、`wrangler.jsonc` に routes は書きません
（書くと付け替えを上書きする恐れがあります）。

## 構成

```
public/
  index.html        ページ本体（1枚だけ）
  _headers          CSP 等のセキュリティヘッダ
  assets/
    styles.css
    main.js         字幕を動画のカットに同期させるだけ
    hero.webm/mp4   作品モンタージュ（15秒・5カット・ミュート自動再生ループ）
    poster.jpg      動画ポスター（自動再生できない環境ではこれが通常表示）
    *.webp          各作品の実画像
wrangler.jsonc
deploy.py           デプロイ用（下記）
```

動画と画像は全部、自分の作品の実物（各作品の og 画像・告知画像・スタンプ実物）です。
生成画像・ストック写真は使いません。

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

デプロイ後の確認:

- https://tatudragon.mct-official.com/ が 200 で新しい見出しが出るか
- `assets/hero.webm` が配信されているか
- レスポンスヘッダに `Content-Security-Policy` があるか

壊したら Cloudflare ダッシュボードの Worker `tatudragon` → バージョン履歴から
旧バージョンへロールバックできます。

## 作品を追加する手順（1分以内）

1. 作品の実画像を `public/assets/<名前>.webp` に置く
   （og 画像等を `ffmpeg -i in.png -vf scale=1200:-1 -quality 82 out.webp` で変換）
2. `public/index.html` の「今すぐ遊べる・入れる・読めるもの」か
   「ほかに作っているもの」に、既存の `<article>` / `<li>` をコピーして
   名前・リンク・説明1〜2行・意見1行を書き換える
3. ヒーロー動画にも入れるなら、モンタージュを作り直して
   `public/index.html` の字幕 `<li data-start data-end>` をカット時刻に合わせる
4. `python3 deploy.py` でデプロイし、上の確認をする

リンクは確認済みのURLだけ書くこと。URLが分からない作品はリンクなしで名前だけ書く。
