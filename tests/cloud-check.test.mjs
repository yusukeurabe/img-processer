import assert from "node:assert/strict";
import test from "node:test";
import { unzipSync } from "fflate";
import { processImage } from "../.next/cloud-tests/imageProcessor.js";
import {
  bitrateForQuality,
  dimensionsForBitrate,
  outputDimensions,
  retryBitrate,
  videoBitrateForTarget,
} from "../.next/cloud-tests/videoPlan.js";
import { buildZip, uniqueNames } from "../.next/cloud-tests/zip.js";

const source = { bitmap: { width: 120, height: 80 } };
const output = { format: "image/jpeg", quality: 0.8 };

// 描画引数を記録し、品質に比例するサイズの仮データを返す。
function mockCanvas(t) {
  const calls = [];
  const previous = Object.getOwnPropertyDescriptor(globalThis, "OffscreenCanvas");
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "OffscreenCanvas", previous);
    else delete globalThis.OffscreenCanvas;
  });
  globalThis.OffscreenCanvas = class {
    getContext() {
      return { drawImage: (bitmap, ...area) => calls.push(area) };
    }
    convertToBlob({ type, quality }) {
      return new Blob([new Uint8Array(Math.round(2048 * quality))], { type });
    }
  };
  return calls;
}

test("切り抜き範囲が画像の右端と下端を超えない", async (t) => {
  const calls = mockCanvas(t);
  const result = await processImage(source, {
    mode: "crop", crop: { x: 90, y: 60, width: 70, height: 50 }, output,
  });
  assert.deepEqual([result.width, result.height], [30, 20]);
  assert.deepEqual(calls, [[90, 60, 30, 20, 0, 0, 30, 20]]);
});

test("リサイズでは端数を丸め、幅と高さを1以上にする", async (t) => {
  const calls = mockCanvas(t);
  const result = await processImage(source, {
    mode: "resize", resize: { width: 25.6, height: 0.1 }, output,
  });
  assert.deepEqual([result.width, result.height], [26, 1]);
  assert.deepEqual(calls, [[0, 0, 120, 80, 0, 0, 26, 1]]);
});

test("JPEG圧縮では寸法を保ち、目標サイズに収まる高い品質を選ぶ", async (t) => {
  mockCanvas(t);
  const result = await processImage(source, {
    mode: "compress", output: { ...output, targetSizeKB: 1 },
  });
  assert.deepEqual([result.width, result.height], [120, 80]);
  assert.equal(result.metTargetSize, true);
  assert.ok(result.blob.size <= 1024 && result.blob.size > 1000);
});

test("PNGでは目標サイズによる品質の再調整を行わない", async (t) => {
  const calls = mockCanvas(t);
  const result = await processImage(source, {
    mode: "compress", output: { ...output, format: "image/png", targetSizeKB: 1 },
  });
  assert.equal(calls.length, 1);
  assert.equal(result.blob.type, "image/png");
  assert.equal(result.metTargetSize, undefined);
});

test("同名ファイルの連番は使用済みの番号を飛ばす", () => {
  assert.deepEqual(
    uniqueNames(["a.b.jpg", "a.b_2.jpg", "a.b.jpg", "x", "x"]),
    ["a.b.jpg", "a.b_2.jpg", "a.b_3.jpg", "x", "x_2"],
  );
});

test("同名の日本語ファイルをZIPにまとめても両方の内容が残る", async () => {
  const data = [Uint8Array.of(0, 1, 255), Uint8Array.of(2, 3)];
  const zip = await buildZip(data.map(bytes => ({ name: "画像.png", blob: new Blob([bytes]) })));
  assert.equal(zip.type, "application/zip");
  const entries = unzipSync(new Uint8Array(await zip.arrayBuffer()));
  assert.deepEqual(Object.keys(entries).sort(), ["画像.png", "画像_2.png"]);
  assert.deepEqual(entries["画像.png"], data[0]);
  assert.deepEqual(entries["画像_2.png"], data[1]);
});

test("動画の解像度は短辺で制限し、拡大せず偶数にする", () => {
  assert.deepEqual(outputDimensions(3840, 2160, 1080), { width: 1920, height: 1080 });
  assert.deepEqual(outputDimensions(1080, 1920, 720), { width: 720, height: 1280 });
  assert.deepEqual(outputDimensions(640, 360, 1080), { width: 640, height: 360 });
  assert.deepEqual(outputDimensions(853, 481, null), { width: 854, height: 482 });
});

test("動画のビットレートは画質順に下がり、元動画を超えない", () => {
  const base = { width: 1920, height: 1080, frameRate: 30 };
  for (const sourceVideoBitrate of [50_000_000, 1_000_000]) {
    const [high, balanced, small] = ["high", "balanced", "small"].map(
      quality => bitrateForQuality({ ...base, sourceVideoBitrate, quality }),
    );
    assert.ok(sourceVideoBitrate > high && high > balanced && balanced > small);
  }
});

test("目標サイズから逆算したビットレートは音声込みで目標に収まる", () => {
  const targetBytes = 25 * 1024 * 1024;
  const video = videoBitrateForTarget(targetBytes, 60, 128_000);
  const total = ((video + 128_000) * 60) / 8;
  assert.ok(total < targetBytes && total > targetBytes * 0.9);
});

test("目標超過時は必ずビットレートを下げ、下限に達したら打ち切る", () => {
  const base = { targetBytes: 1_000_000, duration: 10, audioBitrate: 0 };
  assert.ok(retryBitrate({ ...base, previous: 800_000, actualBytes: 1_000_001 }) <= 720_000);
  assert.ok(retryBitrate({ ...base, previous: 800_000, actualBytes: 2_000_000 }) < 400_000);
  assert.equal(retryBitrate({ ...base, previous: 50_000, actualBytes: 2_000_000 }), null);
});

test("目標サイズに対してビットレートが不足するときだけ解像度を下げる", () => {
  assert.deepEqual(dimensionsForBitrate(1920, 1080, 30, 4_000_000), { width: 1920, height: 1080 });
  assert.deepEqual(dimensionsForBitrate(1920, 1080, 30, 1_000_000), { width: 1280, height: 720 });
  assert.deepEqual(dimensionsForBitrate(1080, 1920, 30, 400_000), { width: 480, height: 854 });
  assert.deepEqual(dimensionsForBitrate(320, 180, 30, 50_000), { width: 320, height: 180 });
});
