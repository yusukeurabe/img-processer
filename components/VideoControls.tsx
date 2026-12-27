"use client";

import { useState } from "react";
import { useI18n } from "@/components/LanguageProvider";
import type { VideoOptions, VideoQuality, VideoResolution } from "@/lib/types";

type Props = {
  options: VideoOptions;
  onChange: (options: VideoOptions) => void;
};

const QUALITIES: VideoQuality[] = ["high", "balanced", "small"];
const RESOLUTIONS: VideoResolution[] = [null, 1080, 720, 480];

function choiceClass(active: boolean): string {
  return [
    "rounded-lg px-2 py-2 text-sm font-medium transition-colors",
    active
      ? "bg-indigo-500 text-white"
      : "bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700",
  ].join(" ");
}

export function VideoControls({ options, onChange }: Props) {
  const { t } = useI18n();
  // 「0.5」の入力途中の「0」が消えないよう、入力中の文字列は別に保持する
  const [targetText, setTargetText] = useState(
    options.targetSizeMB?.toString() ?? "",
  );
  const hasTarget = options.targetSizeMB !== null;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-sm font-semibold">{t.video.title}</h2>
        <p className="text-xs text-neutral-500 mt-1">{t.video.hint}</p>
      </div>
      <div>
        <div className="text-xs text-neutral-500 mb-2">
          {t.video.resolution}
        </div>
        <div className="grid grid-cols-4 gap-2">
          {RESOLUTIONS.map((r) => (
            <button
              type="button"
              key={r ?? "original"}
              aria-pressed={options.maxShortSide === r}
              onClick={() => onChange({ ...options, maxShortSide: r })}
              className={choiceClass(options.maxShortSide === r)}
            >
              {r === null ? t.video.original : `${r}p`}
            </button>
          ))}
        </div>
      </div>
      <div className={hasTarget ? "opacity-40" : ""}>
        <div className="text-xs text-neutral-500 mb-2">{t.video.quality}</div>
        <div className="grid grid-cols-3 gap-2">
          {QUALITIES.map((q) => (
            <button
              type="button"
              key={q}
              disabled={hasTarget}
              aria-pressed={options.quality === q}
              onClick={() => onChange({ ...options, quality: q })}
              className={choiceClass(options.quality === q)}
            >
              {t.video.qualities[q]}
            </button>
          ))}
        </div>
      </div>
      <div>
        <label className="block">
          <div className="text-xs text-neutral-500 mb-1">
            {t.targetSize.label}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={0.1}
              step="any"
              placeholder={t.video.targetPlaceholder}
              value={targetText}
              onChange={(e) => {
                setTargetText(e.target.value);
                const n = Number(e.target.value);
                onChange({
                  ...options,
                  targetSizeMB: Number.isFinite(n) && n > 0 ? n : null,
                });
              }}
              className="w-28 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-sm tabular-nums"
            />
            <span className="text-sm text-neutral-500">
              {t.video.targetUnit}
            </span>
          </div>
        </label>
        <p className="text-xs text-neutral-500 mt-1">{t.video.targetNote}</p>
      </div>
    </div>
  );
}
