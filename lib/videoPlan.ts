import type { VideoQuality } from "./types";

/** 1画素・1フレームあたりのビット数（H.264、30fps基準）と、元動画のビットレートに対する上限 */
const QUALITY_PARAMS: Record<
  VideoQuality,
  { bitsPerPixel: number; sourceRatio: number }
> = {
  high: { bitsPerPixel: 0.12, sourceRatio: 0.9 },
  balanced: { bitsPerPixel: 0.07, sourceRatio: 0.7 },
  small: { bitsPerPixel: 0.04, sourceRatio: 0.5 },
};

export const MIN_VIDEO_BITRATE = 50_000;
/** コンテナの管理情報とエンコーダーの誤差のため、目標より少し小さく狙う */
const TARGET_SAFETY = 0.94;

const toEven = (n: number) => Math.max(2, Math.round(n / 2) * 2);

/** フレームレートが高いほどフレーム間の差は小さくなるため、比例より緩やかに増やす */
const effectiveFps = (frameRate: number) => 30 * Math.sqrt(frameRate / 30);

/** 短辺を上限に収めた出力寸法。拡大はせず、H.264の制約に合わせて偶数にする */
export function outputDimensions(
  width: number,
  height: number,
  maxShortSide: number | null,
): { width: number; height: number } {
  const shortSide = Math.min(width, height);
  const scale =
    maxShortSide === null ? 1 : Math.min(1, maxShortSide / shortSide);
  return { width: toEven(width * scale), height: toEven(height * scale) };
}

/** 画質設定から映像ビットレートを決める。元より大きくならないよう元動画の値でも制限する */
export function bitrateForQuality(opts: {
  width: number;
  height: number;
  frameRate: number;
  sourceVideoBitrate: number;
  quality: VideoQuality;
}): number {
  const { bitsPerPixel, sourceRatio } = QUALITY_PARAMS[opts.quality];
  const ideal =
    opts.width * opts.height * effectiveFps(opts.frameRate) * bitsPerPixel;
  return Math.max(
    MIN_VIDEO_BITRATE,
    Math.round(Math.min(ideal, opts.sourceVideoBitrate * sourceRatio)),
  );
}

/** 目標サイズに収めるときの音声ビットレートの上限。全体が小さいほど音声も抑える */
export function audioBitrateForTarget(
  targetBytes: number,
  duration: number,
): number {
  const total = (targetBytes * 8) / duration;
  return Math.round(Math.min(128_000, Math.max(48_000, total * 0.15)));
}

/** 目標サイズから映像に割り当てられるビットレートを逆算する */
export function videoBitrateForTarget(
  targetBytes: number,
  duration: number,
  audioBitrate: number,
): number {
  const total = (targetBytes * 8 * TARGET_SAFETY) / duration;
  return Math.max(MIN_VIDEO_BITRATE, Math.round(total - audioBitrate));
}

/** 目標を超えた結果をもとに、次の試行のビットレートを決める。下げようがなければ null */
export function retryBitrate(opts: {
  previous: number;
  actualBytes: number;
  targetBytes: number;
  duration: number;
  audioBitrate: number;
}): number | null {
  if (opts.previous <= MIN_VIDEO_BITRATE) return null;
  const audioBytes = (opts.audioBitrate * opts.duration) / 8;
  const actualVideo = Math.max(1, opts.actualBytes - audioBytes);
  const allowedVideo = opts.targetBytes * TARGET_SAFETY - audioBytes;
  const ratio = Math.min(0.9, Math.max(0, allowedVideo / actualVideo));
  return Math.max(MIN_VIDEO_BITRATE, Math.round(opts.previous * ratio));
}

/** これを下回ると画質が大きく崩れ、エンコーダーもビットレートの指定を守れなくなる */
const MIN_BITS_PER_PIXEL = 0.025;
const FALLBACK_SHORT_SIDES = [1080, 720, 480, 360, 240];

/** 目標サイズ指定時、ビットレートに見合う解像度まで段階的に下げる */
export function dimensionsForBitrate(
  width: number,
  height: number,
  frameRate: number,
  bitrate: number,
): { width: number; height: number } {
  let size = { width, height };
  for (const shortSide of FALLBACK_SHORT_SIDES) {
    const pixelsPerSecond = size.width * size.height * effectiveFps(frameRate);
    if (bitrate / pixelsPerSecond >= MIN_BITS_PER_PIXEL) break;
    size = outputDimensions(width, height, shortSide);
  }
  return size;
}
