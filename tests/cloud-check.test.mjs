import assert from "node:assert/strict";
import test from "node:test";
import { unzipSync } from "fflate";
import { processImage } from "../.next/cloud-tests/imageProcessor.js";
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
