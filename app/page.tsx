"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MediaDropzone } from "@/components/MediaDropzone";
import { ThumbnailStrip } from "@/components/ThumbnailStrip";
import { ModeTabs } from "@/components/ModeTabs";
import { ResizeControls } from "@/components/ResizeControls";
import { CropControls } from "@/components/CropControls";
import { OutputControls } from "@/components/OutputControls";
import { TargetSizeInput } from "@/components/TargetSizeInput";
import { VideoControls } from "@/components/VideoControls";
import { ResultsPanel } from "@/components/ResultsPanel";
import { LanguageToggle } from "@/components/LanguageToggle";
import { useI18n } from "@/components/LanguageProvider";
import { disposeSource, loadImage, processImage } from "@/lib/imageProcessor";
import { loadVideo, processVideo } from "@/lib/videoProcessor";
import { isVideoFile } from "@/lib/fileTypes";
import type {
  ImageItem,
  MediaItem,
  Mode,
  OutputFormat,
  VideoOptions,
} from "@/lib/types";

function disposeItem(item: MediaItem): void {
  if (item.kind === "video") URL.revokeObjectURL(item.source.url);
  else disposeSource(item.source);
}

async function loadItem(file: File): Promise<MediaItem> {
  const base = {
    id: crypto.randomUUID(),
    status: "idle",
    result: null,
    error: null,
  } as const;
  if (isVideoFile(file)) {
    return { ...base, kind: "video", source: await loadVideo(file) };
  }
  const source = await loadImage(file);
  const size = { width: source.naturalWidth, height: source.naturalHeight };
  return {
    ...base,
    kind: "image",
    source,
    resize: size,
    percentCrop: null,
    cropArea: { x: 0, y: 0, ...size },
  };
}

export default function Home() {
  const { t } = useI18n();
  const [items, setItems] = useState<MediaItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("resize");
  const [format, setFormat] = useState<OutputFormat>("image/jpeg");
  const [quality, setQuality] = useState(0.82);
  const [targetSizeKB, setTargetSizeKB] = useState<number | null>(null);
  const [videoOptions, setVideoOptions] = useState<VideoOptions>({
    quality: "balanced",
    maxShortSide: null,
    targetSizeMB: null,
  });
  const abortRef = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [progress, setProgress] = useState<{
    current: number;
    total: number;
    /** 動画の処理中のみ。0〜1 */
    ratio?: number;
  } | null>(null);
  const [failedFiles, setFailedFiles] = useState<File[] | null>(null);
  // 処理完了のたびに増やし、結果セクションへの自動スクロールを起動するカウンタ
  const [completedRuns, setCompletedRuns] = useState(0);
  const resultsRef = useRef<HTMLDivElement>(null);

  // 最新の items を参照するための ref（アンマウント時の解放と順次処理で使用）
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  });
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      itemsRef.current.forEach(disposeItem);
    };
  }, []);

  // 処理後の結果セクションは画面外にあって気づけないため、完了時にそこまでスクロールする。
  // itemsRef 更新の effect より後に宣言し、同一コミット内で最新の items を参照する
  useEffect(() => {
    if (completedRuns === 0) return;
    const hasResults = itemsRef.current.some(
      (i) => i.status === "done" || i.status === "error",
    );
    if (!hasResults) return;
    // 各結果行はプレビューURLを effect で作ってから描画されるため、この時点では
    // パネルの高さが未確定。次フレームまで待ってからスクロール先を確定させる
    const raf = requestAnimationFrame(() => {
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return () => cancelAnimationFrame(raf);
  }, [completedRuns]);

  const selected = items.find((i) => i.id === selectedId) ?? null;

  const images = items.filter((i) => i.kind === "image");
  const hasVideos = images.length < items.length;

  const updateItem = useCallback(
    (id: string, patch: Partial<Pick<MediaItem, "status" | "result" | "error">>) => {
      setItems((prev) =>
        prev.map((i) => (i.id === id ? { ...i, ...patch } : i)),
      );
    },
    [],
  );

  const updateImage = useCallback(
    (
      id: string,
      patch: Partial<Pick<ImageItem, "resize" | "cropArea" | "percentCrop">>,
    ) => {
      setItems((prev) =>
        prev.map((i) =>
          i.id === id && i.kind === "image" ? { ...i, ...patch } : i,
        ),
      );
    },
    [],
  );

  const handleAddFiles = useCallback(async (files: File[]) => {
    if (busyRef.current) return;
    setFailedFiles(null);
    const loaded: MediaItem[] = [];
    const failed: File[] = [];
    for (const file of files) {
      try {
        loaded.push(await loadItem(file));
      } catch {
        failed.push(file);
      }
    }
    if (failed.length > 0) {
      setFailedFiles(failed);
    }
    if (loaded.length > 0) {
      setItems((prev) => [...prev, ...loaded]);
      setSelectedId((prev) => prev ?? loaded[0].id);
    }
  }, []);

  const handleRemove = useCallback((id: string) => {
    if (busyRef.current) return;
    const prev = itemsRef.current;
    const idx = prev.findIndex((i) => i.id === id);
    if (idx === -1) return;
    disposeItem(prev[idx]);
    const next = prev.filter((i) => i.id !== id);
    setItems(next);
    setSelectedId((sel) =>
      sel === id ? (next[Math.min(idx, next.length - 1)]?.id ?? null) : sel,
    );
  }, []);

  const handleClearAll = useCallback(() => {
    if (busyRef.current) return;
    itemsRef.current.forEach(disposeItem);
    setItems([]);
    setSelectedId(null);
    setFailedFiles(null);
    setProgress(null);
  }, []);

  const canProcess = useMemo(() => {
    if (items.length === 0) return false;
    if (mode === "resize")
      return items.every(
        (i) =>
          i.kind === "video" || (i.resize.width > 0 && i.resize.height > 0),
      );
    if (mode === "crop")
      return items.every(
        (i) =>
          i.kind === "video" ||
          (i.cropArea !== null &&
            i.cropArea.width > 0 &&
            i.cropArea.height > 0),
      );
    return true; // compress
  }, [items, mode]);

  const handleProcessAll = useCallback(async () => {
    if (!canProcess || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    const abort = new AbortController();
    abortRef.current = abort;
    const targets = itemsRef.current;
    setItems((prev) =>
      prev.map((i) => ({
        ...i,
        status: "idle" as const,
        result: null,
        error: null,
      })),
    );
    try {
      for (let i = 0; i < targets.length; i++) {
        if (abort.signal.aborted) break;
        const item = targets[i];
        const position = { current: i + 1, total: targets.length };
        setProgress(position);
        updateItem(item.id, { status: "processing" });
        try {
          if (item.kind === "video") {
            let shown = -1;
            const result = await processVideo(
              item.source,
              videoOptions,
              abort.signal,
              (ratio) => {
                // 進捗はフレームごとに届くため、表示が変わるときだけ更新する
                const percent = Math.floor(ratio * 100);
                if (percent === shown) return;
                shown = percent;
                setProgress({ ...position, ratio });
              },
            );
            updateItem(item.id, { status: "done", result });
            continue;
          }
          const result = await processImage(item.source, {
            mode,
            resize: mode === "resize" ? item.resize : undefined,
            crop: mode === "crop" ? (item.cropArea ?? undefined) : undefined,
            output: {
              format,
              quality,
              targetSizeKB:
                mode === "compress" &&
                format !== "image/png" &&
                targetSizeKB !== null
                  ? targetSizeKB
                  : undefined,
            },
          });
          updateItem(item.id, { status: "done", result });
        } catch (e) {
          if (abort.signal.aborted) {
            updateItem(item.id, { status: "idle" });
            break;
          }
          // 言語切替に追随できるよう、表示用の汎用文言は表示側で補う
          updateItem(item.id, {
            status: "error",
            error: e instanceof Error && e.message ? e.message : null,
          });
        }
      }
    } finally {
      setProgress(null);
      setBusy(false);
      busyRef.current = false;
      abortRef.current = null;
      setCompletedRuns((n) => n + 1);
    }
  }, [
    canProcess,
    mode,
    format,
    quality,
    targetSizeKB,
    videoOptions,
    updateItem,
  ]);

  const loadError = failedFiles && (
    <div className="rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-900 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">
      {t.app.loadFailed(failedFiles.map((f) => f.name).join(", "))}
      {failedFiles.some(isVideoFile) && (
        <p className="mt-1">{t.app.videoLoadHint}</p>
      )}
    </div>
  );

  return (
    <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <header className="mb-8 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            {t.app.title}
          </h1>
          <p className="text-sm text-neutral-500 mt-1">{t.app.tagline}</p>
        </div>
        <div className="flex items-center gap-3">
          {items.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              disabled={busy}
              className="shrink-0 whitespace-nowrap text-sm text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 disabled:opacity-50"
            >
              {t.app.clearAll}
            </button>
          )}
          <LanguageToggle />
        </div>
      </header>

      {items.length === 0 ? (
        <div className="space-y-4">
          <MediaDropzone onFiles={handleAddFiles} />
          {loadError}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6">
          <section className="space-y-4">
            <ThumbnailStrip
              items={items}
              selectedId={selectedId}
              onSelect={(id) => {
                if (!busy) setSelectedId(id);
              }}
              onRemove={(id) => {
                if (!busy) handleRemove(id);
              }}
              onAddFiles={(files) => {
                if (!busy) handleAddFiles(files);
              }}
            />
            {selected?.kind === "video" ? (
              <div className="rounded-2xl bg-neutral-100 dark:bg-neutral-900 p-4 flex items-center justify-center">
                <video
                  key={selected.id}
                  src={selected.source.url}
                  aria-label={t.app.preview}
                  controls
                  playsInline
                  className="max-h-[60vh] max-w-full rounded-lg"
                />
              </div>
            ) : selected && mode === "crop" ? (
              <CropControls
                key={selected.id}
                imageUrl={selected.source.url}
                naturalWidth={selected.source.naturalWidth}
                naturalHeight={selected.source.naturalHeight}
                initialCrop={selected.percentCrop}
                onCropChange={(area, percentCrop) =>
                  updateImage(selected.id, { cropArea: area, percentCrop })
                }
              />
            ) : selected ? (
              <div className="rounded-2xl bg-neutral-100 dark:bg-neutral-900 p-4 flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={selected.source.url}
                  alt={t.app.preview}
                  className="max-h-[60vh] w-auto object-contain rounded-lg"
                />
              </div>
            ) : null}
            {loadError}
            <div ref={resultsRef} className="scroll-mt-6">
              <ResultsPanel items={items} format={format} />
            </div>
          </section>

          <aside className="space-y-6">
            {images.length > 0 && (
              <>
                <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 space-y-5 bg-white dark:bg-neutral-950">
                  {hasVideos && (
                    <h2 className="text-sm font-semibold">
                      {t.app.imageSettings}
                    </h2>
                  )}
                  <ModeTabs mode={mode} onChange={setMode} />
                  {mode === "resize" && selected?.kind === "image" ? (
                    <ResizeControls
                      key={selected.id}
                      naturalWidth={selected.source.naturalWidth}
                      naturalHeight={selected.source.naturalHeight}
                      width={selected.resize.width}
                      height={selected.resize.height}
                      onChange={(size) => updateImage(selected.id, { resize: size })}
                    />
                  ) : mode !== "compress" && selected?.kind === "video" ? (
                    <p className="text-xs text-neutral-500">
                      {t.app.selectImage}
                    </p>
                  ) : mode === "crop" ? (
                    <p className="text-xs text-neutral-500">{t.app.cropHint}</p>
                  ) : (
                    <p className="text-xs text-neutral-500">{t.app.compressHint}</p>
                  )}
                </div>

                <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 bg-white dark:bg-neutral-950 space-y-4">
                  <OutputControls
                    format={format}
                    quality={quality}
                    onFormatChange={setFormat}
                    onQualityChange={setQuality}
                  />
                  {mode === "compress" && (
                    <TargetSizeInput
                      targetSizeKB={targetSizeKB}
                      format={format}
                      onChange={setTargetSizeKB}
                    />
                  )}
                </div>
              </>
            )}

            {hasVideos && (
              <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 bg-white dark:bg-neutral-950">
                <VideoControls
                  options={videoOptions}
                  onChange={setVideoOptions}
                />
              </div>
            )}

            <button
              type="button"
              onClick={handleProcessAll}
              disabled={!canProcess || busy}
              className={[
                "w-full rounded-xl py-3 text-sm font-semibold transition-colors",
                canProcess && !busy
                  ? "bg-indigo-500 hover:bg-indigo-600 text-white"
                  : "bg-neutral-200 dark:bg-neutral-800 text-neutral-400 cursor-not-allowed",
              ].join(" ")}
            >
              {busy && progress
                ? `${t.app.processing(progress.current, progress.total)}${
                    progress.ratio !== undefined
                      ? ` ${Math.floor(progress.ratio * 100)}%`
                      : ""
                  }`
                : items.length > 1
                  ? t.app.processAll(items.length)
                  : t.app.processOne}
            </button>
            {busy && hasVideos && (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="w-full rounded-xl border border-neutral-300 dark:border-neutral-700 py-2.5 text-sm font-medium hover:bg-neutral-100 dark:hover:bg-neutral-900"
              >
                {t.app.cancel}
              </button>
            )}
          </aside>
        </div>
      )}
    </main>
  );
}
