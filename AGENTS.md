<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# 画像加工ツールの開発と確認

画像と動画の読み込み、変換、ZIPの作成はブラウザ内で完結する。検証には合成データを使い、個人の画像を送信しない。

## クラウドでの確認

Node.js 22 と pnpm 10 を使い、リポジトリ直下で次の順に実行する。テスト用の JavaScript は Git 管理外の `.next/cloud-tests/` に出力する。ソースを変更したら再度コンパイルする。

```sh
pnpm install --frozen-lockfile
pnpm exec tsc --noEmit --incremental false
pnpm exec tsc lib/imageProcessor.ts lib/zip.ts lib/videoPlan.ts --target es2022 --module commonjs --skipLibCheck --outDir .next/cloud-tests
node --test tests/cloud-check.test.mjs
NEXT_TELEMETRY_DISABLED=1 pnpm build
```

- `lib/imageProcessor.ts` の寸法と圧縮の判定は描画処理を模擬して検査する。`lib/zip.ts` では同名ファイルの扱いと展開後の内容を確認する。
- `lib/videoPlan.ts` の出力寸法とビットレートの計算も検査する。動画の実際の変換（`lib/videoProcessor.ts`）はブラウザの WebCodecs を使うため、単体テストの対象外。
- `next.config.ts` は静的書き出しを指定している。ビルド後は `out/index.html` と、そこから参照する `out/_next/static/` 内の CSS と JavaScript が存在することを確認する。開発サーバーや本番への配備は不要。

## ブラウザでの確認

画面や画像処理を変更したときは、確認用画像を複数選び、画像ごとの切り抜き範囲、出力寸法、画質、ZIPのダウンロード、日英の切り替えを確認する。実際のエンコードや見た目は単体テストでは確認できないため、操作した範囲を分けて報告する。

動画の処理を変更したときは、`ffmpeg` で作った合成動画（音声あり・縦向き・HDR など）を使い、出力を `ffprobe` で調べて、寸法、長さ、音声、目標サイズ、処理の中止を確認する。クラウドの Chromium は HEVC の読み込みと AAC の作成に対応していないため、iPhone の動画は Mac の Chrome か Safari で確認する。
