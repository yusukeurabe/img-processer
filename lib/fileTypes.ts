// 一部環境のドラッグ&ドロップではMIMEタイプが空になるため、拡張子でも判定する
const IMAGE_EXTS = /\.(jpe?g|png|webp|gif|avif|bmp|tiff?|svg)$/i;
const VIDEO_EXTS = /\.(mp4|m4v|mov|webm|mkv)$/i;

export const ACCEPT_MEDIA = "image/*,video/*,.mkv";

export function isVideoFile(file: File): boolean {
  return file.type.startsWith("video/") || VIDEO_EXTS.test(file.name);
}

export function isMediaFile(file: File): boolean {
  return (
    file.type.startsWith("image/") ||
    IMAGE_EXTS.test(file.name) ||
    isVideoFile(file)
  );
}
