import type { InputAudioTrack, VideoSample } from "mediabunny";
import type {
  ProcessResult,
  VideoErrorCode,
  VideoOptions,
  VideoSource,
} from "./types";
import {
  audioBitrateForTarget,
  bitrateForQuality,
  dimensionsForBitrate,
  outputDimensions,
  retryBitrate,
  videoBitrateForTarget,
} from "./videoPlan";

const MAX_TARGET_ATTEMPTS = 4;
/** 目標サイズの指定がなくても、これを超える音声は再圧縮する */
const AUDIO_COPY_LIMIT = 200_000;
const AUDIO_BITRATE = 128_000;
/** MP4に入れたとき主要な再生環境で鳴る音声形式 */
const COPYABLE_AUDIO = ["aac", "mp3"];

/** 表示側で翻訳できるよう、message にはエラーコードを入れる */
export class VideoError extends Error {
  constructor(readonly code: VideoErrorCode) {
    super(code);
  }
}

// 画像だけを扱う利用者に読み込ませないよう、動画を使うときに初めて取得する
const loadLibrary = () => import("mediabunny");

async function openInput(file: File) {
  const mb = await loadLibrary();
  const input = new mb.Input({
    formats: mb.ALL_FORMATS,
    source: new mb.BlobSource(file),
  });
  return { mb, input };
}

export async function loadVideo(file: File): Promise<VideoSource> {
  const { input } = await openInput(file);
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) {
      throw new VideoError("undecodable");
    }
    const duration = await input.computeDuration();
    if (!Number.isFinite(duration) || duration <= 0) {
      throw new VideoError("undecodable");
    }
    return {
      file,
      url: URL.createObjectURL(file),
      naturalWidth: await track.getDisplayWidth(),
      naturalHeight: await track.getDisplayHeight(),
      duration,
    };
  } finally {
    input.dispose();
  }
}

/** 先頭が未対応形式のこともある（iPhoneの空間オーディオなど）ため、読める音声を優先する */
async function pickAudioTrack(
  tracks: InputAudioTrack[],
): Promise<InputAudioTrack | null> {
  for (const track of tracks) {
    const codec = await track.getCodec();
    if (codec && (COPYABLE_AUDIO.includes(codec) || (await track.canDecode()))) {
      return track;
    }
  }
  return null;
}

/** 動画をMP4（H.264）に再エンコードして容量を減らす。中止時は signal.reason で reject する */
export async function processVideo(
  source: VideoSource,
  opts: VideoOptions,
  signal: AbortSignal,
  onProgress: (ratio: number) => void,
): Promise<ProcessResult> {
  const { mb, input } = await openInput(source.file);
  try {
    const videoTrack = await input.getPrimaryVideoTrack();
    if (!videoTrack) throw new VideoError("undecodable");
    const audioTracks = await input.getAudioTracks();
    const audioTrack = await pickAudioTrack(audioTracks);

    const { duration } = source;
    const { width, height } = outputDimensions(
      source.naturalWidth,
      source.naturalHeight,
      opts.maxShortSide,
    );
    const targetBytes =
      opts.targetSizeMB !== null ? opts.targetSizeMB * 1024 * 1024 : null;

    // 音声: 十分小さいAAC/MP3はそのまま写し、それ以外は再圧縮する
    let audioBitrate = 0;
    let audioOptions: { codec?: "aac" | "opus"; bitrate?: number } = {};
    if (audioTrack) {
      const sourceBitrate = (await audioTrack.computePacketStats(200))
        .averageBitrate;
      const codec = await audioTrack.getCodec();
      const copyable = codec !== null && COPYABLE_AUDIO.includes(codec);
      const wanted =
        targetBytes !== null
          ? audioBitrateForTarget(targetBytes, duration)
          : AUDIO_BITRATE;
      const copyLimit = targetBytes !== null ? wanted * 1.1 : AUDIO_COPY_LIMIT;
      const canEncodeAac = await mb.canEncodeAudio("aac", {
        quality: new mb.Quality({ bitrate: wanted }),
      });
      // AACを作れないブラウザでは、再生できる形式のまま写すほうを優先する
      if (copyable && (sourceBitrate <= copyLimit || !canEncodeAac)) {
        audioBitrate = sourceBitrate;
      } else {
        audioBitrate = wanted;
        audioOptions = {
          codec: canEncodeAac ? "aac" : "opus",
          bitrate: wanted,
        };
      }
    }

    const { averagePacketRate } = await videoTrack.computePacketStats(120);
    const frameRate =
      Number.isFinite(averagePacketRate) && averagePacketRate > 0
        ? averagePacketRate
        : 30;
    const byQuality = bitrateForQuality({
      width,
      height,
      frameRate,
      sourceVideoBitrate: Math.max(
        0,
        (source.file.size * 8) / duration - audioBitrate,
      ),
      quality: opts.quality,
    });
    let videoBitrate =
      targetBytes !== null
        ? videoBitrateForTarget(targetBytes, duration, audioBitrate)
        : byQuality;
    if (targetBytes !== null) {
      // 目標に余裕があっても、元動画より大きなビットレートは容量の無駄になる
      videoBitrate = Math.min(
        videoBitrate,
        bitrateForQuality({
          width,
          height,
          frameRate,
          sourceVideoBitrate: (source.file.size * 8) / duration,
          quality: "high",
        }),
      );
    }

    const isHdr = await videoTrack.hasHighDynamicRange();

    const encode = async (bitrate: number) => {
      signal.throwIfAborted();
      const size =
        targetBytes !== null
          ? dimensionsForBitrate(width, height, frameRate, bitrate)
          : { width, height };
      const target = new mb.BufferTarget();
      const output = new mb.Output({
        format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }),
        target,
      });

      // HDRのままH.264（8bit）に入れると色が崩れるため、sRGBのキャンバスを経由させる
      let process: ((sample: VideoSample) => OffscreenCanvas) | undefined;
      if (isHdr) {
        const canvas = new OffscreenCanvas(size.width, size.height);
        const ctx = canvas.getContext("2d", { alpha: false });
        if (!ctx) throw new Error("2D context unavailable");
        process = (sample) => {
          sample.draw(ctx, 0, 0, size.width, size.height);
          return canvas;
        };
      }

      const conversion = await mb.Conversion.init({
        input,
        output,
        video: (track) =>
          track.id === videoTrack.id
            ? {
                codec: "avc",
                quality: new mb.Quality({ bitrate }),
                ...size,
                fit: "fill",
                forceTranscode: true,
                process,
                processedWidth: process && size.width,
                processedHeight: process && size.height,
              }
            : { discard: true },
        audio: (track) =>
          track.id === audioTrack?.id
            ? {
                codec: audioOptions.codec,
                quality: audioOptions.bitrate
                  ? new mb.Quality({ bitrate: audioOptions.bitrate })
                  : undefined,
              }
            : { discard: true },
        // 画像の処理と同じく、撮影場所などの付帯情報は引き継がない
        tags: {},
        showWarnings: false,
      });

      const used = new Set(conversion.utilizedTracks.map((t) => t.id));
      if (!conversion.isValid || !used.has(videoTrack.id)) {
        const reason = conversion.discardedTracks.find(
          (d) => d.track.id === videoTrack.id,
        )?.reason;
        throw new VideoError(
          reason === "no_encodable_target_codec" ? "unencodable" : "undecodable",
        );
      }

      conversion.onProgress = onProgress;
      const cancel = () => void conversion.cancel().catch(() => {});
      signal.throwIfAborted();
      signal.addEventListener("abort", cancel, { once: true });
      try {
        await conversion.execute();
      } catch (e) {
        signal.throwIfAborted();
        throw e;
      } finally {
        signal.removeEventListener("abort", cancel);
      }
      if (!target.buffer) throw new Error("empty output");
      return {
        ...size,
        blob: new Blob([target.buffer], { type: "video/mp4" }),
        audioDropped:
          audioTracks.length > 0 && !(audioTrack && used.has(audioTrack.id)),
      };
    };

    let best = await encode(videoBitrate);
    if (targetBytes !== null) {
      for (
        let attempt = 1;
        attempt < MAX_TARGET_ATTEMPTS && best.blob.size > targetBytes;
        attempt++
      ) {
        const next = retryBitrate({
          previous: videoBitrate,
          actualBytes: best.blob.size,
          targetBytes,
          duration,
          audioBitrate,
        });
        if (next === null) break;
        videoBitrate = next;
        const retried = await encode(videoBitrate);
        if (retried.blob.size < best.blob.size) best = retried;
      }
    }

    return {
      ...best,
      metTargetSize:
        targetBytes !== null ? best.blob.size <= targetBytes : undefined,
    };
  } finally {
    input.dispose();
  }
}

export function formatDuration(seconds: number): string {
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(mm).padStart(2, "0")}:${ss}` : `${mm}:${ss}`;
}
