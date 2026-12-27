"use client";

import { useRef } from "react";
import { useI18n } from "@/components/LanguageProvider";
import { ACCEPT_MEDIA, isMediaFile } from "@/lib/fileTypes";
import type { MediaItem } from "@/lib/types";
import { formatDuration } from "@/lib/videoProcessor";

type Props = {
  items: MediaItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  onAddFiles: (files: File[]) => void;
};

export function ThumbnailStrip({
  items,
  selectedId,
  onSelect,
  onRemove,
  onAddFiles,
}: Props) {
  const { t } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="flex gap-2 overflow-x-auto pb-1">
      {items.map((item) => {
        const active = item.id === selectedId;
        return (
          <div key={item.id} className="relative shrink-0">
            <button
              type="button"
              onClick={() => onSelect(item.id)}
              title={item.source.file.name}
              className={[
                "block h-16 w-16 rounded-lg overflow-hidden border-2 transition-colors",
                active
                  ? "border-indigo-500"
                  : "border-transparent hover:border-neutral-300 dark:hover:border-neutral-600",
              ].join(" ")}
            >
              {item.kind === "video" ? (
                <>
                  <video
                    // Safari は時刻を指定しないと先頭フレームを描画しない
                    src={`${item.source.url}#t=0.1`}
                    aria-label={item.source.file.name}
                    preload="metadata"
                    muted
                    playsInline
                    className="h-full w-full object-cover bg-neutral-300 dark:bg-neutral-700"
                  />
                  <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1 text-[10px] leading-4 text-white tabular-nums">
                    {formatDuration(item.source.duration)}
                  </span>
                </>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.source.url}
                  alt={item.source.file.name}
                  className="h-full w-full object-cover"
                />
              )}
            </button>
            <button
              type="button"
              onClick={() => onRemove(item.id)}
              aria-label={t.thumbnails.remove(item.source.file.name)}
              className="absolute -top-1.5 -right-1.5 z-10 h-5 w-5 rounded-full bg-neutral-700 text-white text-xs leading-none hover:bg-red-600"
            >
              ×
            </button>
            {item.status !== "idle" && (
              <span
                className={[
                  "absolute bottom-0.5 right-0.5 h-4 w-4 rounded-full text-[10px] leading-4 text-center text-white",
                  item.status === "done"
                    ? "bg-emerald-500"
                    : item.status === "error"
                      ? "bg-red-500"
                      : "bg-indigo-500 animate-pulse",
                ].join(" ")}
              >
                {item.status === "done" ? "✓" : item.status === "error" ? "!" : "…"}
              </span>
            )}
          </div>
        );
      })}
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        aria-label={t.thumbnails.add}
        className="shrink-0 h-16 w-16 rounded-lg border-2 border-dashed border-neutral-300 dark:border-neutral-700 text-neutral-400 hover:border-indigo-400 hover:text-indigo-500 text-2xl"
      >
        ＋
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT_MEDIA}
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []).filter(isMediaFile);
          if (files.length > 0) onAddFiles(files);
          e.target.value = "";
        }}
      />
    </div>
  );
}
