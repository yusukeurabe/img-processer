export type Lang = "en" | "ja";

export const DEFAULT_LANG: Lang = "en";
export const LANG_STORAGE_KEY = "lang";

const en = {
  meta: {
    title: "Image Crop & Compress",
    description:
      "Resize, crop, and compress images and compress videos entirely in your browser — nothing is uploaded.",
  },
  app: {
    title: "Image Crop & Compress",
    tagline: "Runs entirely in your browser. Your images and videos are never uploaded.",
    clearAll: "Clear all",
    loadFailed: (names: string) => `Could not load: ${names}`,
    videoLoadHint:
      "This browser may not support the video's format. Try the latest Chrome, Edge, or Safari.",
    preview: "Preview",
    processing: (current: number, total: number) =>
      `Processing… (${current}/${total})`,
    processAll: (count: number) => `Process all (${count} files)`,
    processOne: "Process file",
    cancel: "Cancel",
    imageSettings: "Image settings",
    selectImage: "Select an image thumbnail to edit its settings.",
    cropHint:
      "Drag the corners or edges of the frame to select an area. Each image keeps its own selection when you switch thumbnails.",
    compressHint:
      "Keeps the pixel dimensions and reduces the file size via output format and quality.",
    processFailed: "Processing failed",
  },
  dropzone: {
    onlyMedia: "Please select image or video files",
    title: "Click to choose images or videos, or drag & drop (multiple allowed)",
    subtitle: "Images such as JPEG / PNG / WebP, videos such as MP4 / MOV / WebM",
  },
  thumbnails: {
    remove: (name: string) => `Remove ${name}`,
    add: "Add files",
  },
  modes: {
    resize: { label: "Resize", description: "Scale to exact dimensions" },
    crop: { label: "Crop", description: "Cut out a selected area" },
    compress: { label: "Compress", description: "Reduce file size only" },
  },
  resize: {
    originalSize: (w: number, h: number) => `Original size: ${w} × ${h} px`,
    width: "Width (px)",
    height: "Height (px)",
    locked: "Aspect ratio locked",
    unlocked: "Free",
    presets: "Presets",
  },
  crop: {
    target: "Image to crop",
    aspectRatio: "Aspect ratio",
    free: "Free",
    hintFree: "Drag the corners or edges to resize the selection freely.",
    hintFixed:
      "Drag the corners or edges to resize while keeping the aspect ratio.",
  },
  output: {
    format: "Output format",
    quality: "Quality",
    qualityDisabledNote: "(not used for PNG — lossless)",
    smallerFile: "Smaller file",
    betterQuality: "Better quality",
  },
  targetSize: {
    label: "Target file size (optional)",
    placeholder: "e.g. 500",
    unit: "KB or less",
    noteDisabled: "Not available for PNG (lossless). Choose JPEG or WebP.",
    note: "Quality is adjusted automatically to stay under the target. Leave blank to use the quality slider.",
  },
  results: {
    title: "Results",
    download: "Download",
    zipAll: "Download all as ZIP",
    zipping: "Creating ZIP…",
    zipFailed: "Failed to create the ZIP. Try again with fewer files, or download them individually.",
    missedTarget: "Could not reach the target size",
    missedVideoTarget:
      "Could not reach the target size. Try a larger target.",
    notSmaller:
      "The original is already well compressed, so this did not make it smaller. Lower the resolution to reduce it further.",
    audioDropped: "The audio could not be included in the output.",
  },
  video: {
    title: "Video settings",
    hint: "Compresses to MP4 (H.264). Long or high-resolution videos can take several minutes. Keep this tab open.",
    resolution: "Maximum resolution (short side)",
    original: "Original",
    quality: "Quality",
    qualities: { high: "High", balanced: "Balanced", small: "Smallest" },
    targetPlaceholder: "e.g. 25",
    targetUnit: "MB or less",
    targetNote:
      "Leave blank to use the quality setting. The resolution is lowered automatically when needed to reach the target.",
    errors: {
      undecodable: "This browser cannot read the video's format.",
      unencodable:
        "This browser cannot create MP4 (H.264) at this size. Lower the resolution or try the latest Chrome, Edge, or Safari.",
    },
  },
};

export type Dict = typeof en;

const ja: Dict = {
  meta: {
    title: "画像トリミング・圧縮",
    description:
      "ブラウザだけで画像のリサイズ・切り抜き・圧縮と、動画の圧縮ができるツール",
  },
  app: {
    title: "画像トリミング・圧縮",
    tagline: "ブラウザだけで動きます。画像や動画はサーバーに送信されません。",
    clearAll: "すべてクリア",
    loadFailed: (names) => `読み込めなかったファイル: ${names}`,
    videoLoadHint:
      "動画の形式がこのブラウザに対応していない可能性があります。最新のChrome・Edge・Safariでお試しください。",
    preview: "プレビュー",
    processing: (current, total) => `処理中… (${current}/${total})`,
    processAll: (count) => `すべて処理する（${count}件）`,
    processOne: "処理する",
    cancel: "中止",
    imageSettings: "画像の設定",
    selectImage: "画像のサムネイルを選ぶと、個別に設定できます。",
    cropHint:
      "左の画像の枠の角や辺をドラッグして範囲を指定してください。サムネイルで画像を切り替えると、それぞれの範囲が保存されます。",
    compressHint:
      "サイズ（ピクセル数）はそのまま、出力形式と品質でファイル容量を軽くします。",
    processFailed: "処理に失敗しました",
  },
  dropzone: {
    onlyMedia: "画像または動画のファイルを選択してください",
    title: "クリックして画像・動画を選択 または ドラッグ&ドロップ（複数可）",
    subtitle: "JPEG / PNG / WebP などの画像、MP4 / MOV / WebM などの動画",
  },
  thumbnails: {
    remove: (name) => `${name} を削除`,
    add: "ファイルを追加",
  },
  modes: {
    resize: { label: "リサイズ", description: "縦横ピクセル数に縮小/拡大" },
    crop: { label: "切り抜き", description: "範囲を指定して切り抜き" },
    compress: { label: "圧縮のみ", description: "サイズはそのまま軽量化" },
  },
  resize: {
    originalSize: (w, h) => `元のサイズ: ${w} × ${h} px`,
    width: "幅 (px)",
    height: "高さ (px)",
    locked: "アスペクト比固定中",
    unlocked: "自由",
    presets: "プリセット",
  },
  crop: {
    target: "切り抜き対象",
    aspectRatio: "アスペクト比",
    free: "自由",
    hintFree: "枠の角・辺をドラッグして自由にサイズ変更できます。",
    hintFixed:
      "枠の角・辺をドラッグするとアスペクト比を保ったままサイズ変更できます。",
  },
  output: {
    format: "出力形式",
    quality: "品質",
    qualityDisabledNote: "（PNGは可逆圧縮のため無効）",
    smallerFile: "圧縮優先",
    betterQuality: "画質優先",
  },
  targetSize: {
    label: "目標ファイルサイズ（任意）",
    placeholder: "例: 500",
    unit: "KB 以下",
    noteDisabled:
      "PNGは可逆圧縮のため目標サイズ指定は使えません。JPEG/WebPを選択してください。",
    note: "指定すると品質を自動調整して目標以下に収めます。空欄なら品質スライダーの値を使います。",
  },
  results: {
    title: "処理結果",
    download: "ダウンロード",
    zipAll: "ZIPでまとめてダウンロード",
    zipping: "ZIP作成中…",
    zipFailed: "ZIPの作成に失敗しました。件数を減らすか、個別にダウンロードしてください。",
    missedTarget: "目標サイズに届きませんでした",
    missedVideoTarget:
      "目標サイズに届きませんでした。目標を大きくしてください。",
    notSmaller: "元の動画が十分に圧縮されているため、小さくなりませんでした。さらに減らすには解像度を下げてください。",
    audioDropped: "音声を出力に含められませんでした。",
  },
  video: {
    title: "動画の設定",
    hint: "MP4（H.264）に圧縮します。長い動画や高解像度の動画は数分以上かかることがあります。タブは開いたままにしてください。",
    resolution: "解像度の上限（短い辺）",
    original: "元のまま",
    quality: "画質",
    qualities: { high: "高画質", balanced: "標準", small: "容量優先" },
    targetPlaceholder: "例: 25",
    targetUnit: "MB 以下",
    targetNote:
      "空欄なら画質の設定を使います。目標に収めるため、必要に応じて解像度も自動で下げます。",
    errors: {
      undecodable: "この動画の形式は、このブラウザでは読み込めません。",
      unencodable:
        "このブラウザでは、この大きさのMP4（H.264）を作成できません。解像度を下げるか、最新のChrome・Edge・Safariでお試しください。",
    },
  },
};

export const dictionaries: Record<Lang, Dict> = { en, ja };
