/**
 * Mobile-friendly image saver targeting iOS Photos (`Ảnh`) and Android Gallery.
 *
 * Platform-specific strategy:
 * - iOS (Safari / Chrome): `<a download>` saves into Files (`Tệp`), NOT Photos (`Ảnh`).
 *   Invoking Web Share Level 2 (`navigator.share({ files: [jpegFile] })`) synchronously with a
 *   pre-rendered JPEG File opens the native iOS sheet with "Lưu hình ảnh" -> directly into Photos!
 *   On iOS in-app WebViews (Zalo / Facebook) where file share is unavailable, opens a full-size
 *   JPEG preview sheet for 1-touch long-press "Lưu vào Ảnh".
 * - Android (Chrome / Samsung Internet): downloading a real `image/jpeg` Blob ObjectURL saves
 *   automatically in 1 tap and Android MediaStore immediately indexes it into Gallery / Photos
 *   so banking apps can pick the QR image right away.
 * - Android in-app WebViews (Zalo / Facebook): tries `navigator.share({ files })` first, then
 *   falls back to the crisp full-size JPEG preview sheet.
 * - Desktop: instant 1-click `.jpg` Blob ObjectURL download.
 */

export function isMobileTouchDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/Android|iPhone|iPad|iPod|Mobile|Zalo|FBAN|FBAV|Line/i.test(ua)) return true;
  if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) return true;
  return window.matchMedia?.('(pointer: coarse)').matches ?? false;
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
}

export function isInAppWebView(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Zalo|FBAN|FBAV|Instagram|Line|MicroMessenger/i.test(navigator.userAgent || '');
}

export function ensureJpgFileName(rawName: string): string {
  const cleaned = rawName.trim().replace(/\.(png|webp|jpeg|jpg)$/i, '');
  return `${cleaned || 'MoMangShow-QR'}.jpg`;
}

export interface PreparedJpegPhoto {
  blob: Blob;
  dataUrl: string;
  file?: File;
}

export async function canvasToJpegBlob(
  canvas: HTMLCanvasElement,
  quality = 0.96,
  fileName?: string,
): Promise<PreparedJpegPhoto> {
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) {
          resolve(b);
          return;
        }
        try {
          const byteStr = atob(dataUrl.split(',')[1] || '');
          const bytes = new Uint8Array(byteStr.length);
          for (let i = 0; i < byteStr.length; i += 1) {
            bytes[i] = byteStr.charCodeAt(i);
          }
          resolve(new Blob([bytes], { type: 'image/jpeg' }));
        } catch (err) {
          reject(err);
        }
      },
      'image/jpeg',
      quality,
    );
  });
  const file =
    fileName && typeof File !== 'undefined'
      ? new File([blob], ensureJpgFileName(fileName), {
          type: 'image/jpeg',
          lastModified: Date.now(),
        })
      : undefined;
  return { blob, dataUrl, file };
}

export async function dataUrlToJpegBlob(
  sourceDataUrl: string,
  quality = 0.95,
  fileName?: string,
): Promise<PreparedJpegPhoto> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = sourceDataUrl;
  });
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width || 1000;
  canvas.height = img.naturalHeight || img.height || 1000;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Không thể khởi tạo bộ xuất ảnh');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvasToJpegBlob(canvas, quality, fileName);
}

export type SavePhotoResult =
  | { method: 'share'; dataUrl: string }
  | { method: 'cancelled'; dataUrl: string }
  | { method: 'download'; dataUrl: string }
  | { method: 'preview'; dataUrl: string };

export async function saveImageBlobToPhotos(params: {
  blob: Blob;
  dataUrl: string;
  file?: File;
  fileName: string;
  title: string;
  text?: string;
}): Promise<SavePhotoResult> {
  const jpgName = ensureJpgFileName(params.fileName);
  const mobile = isMobileTouchDevice();
  const ios = isIosDevice();
  const inApp = isInAppWebView();

  // 1. iOS & In-App WebViews: try native Web Share Level 2 FIRST (shows iOS "Lưu hình ảnh" -> Photos!)
  if (
    mobile &&
    (ios || inApp) &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof File !== 'undefined'
  ) {
    try {
      const file =
        params.file ??
        new File([params.blob], jpgName, {
          type: 'image/jpeg',
          lastModified: Date.now(),
        });
      const canShareFiles =
        typeof navigator.canShare === 'function'
          ? navigator.canShare({ files: [file] })
          : false;
      if (canShareFiles) {
        await navigator.share({
          files: [file],
          title: params.title,
          ...(params.text ? { text: params.text } : {}),
        });
        return { method: 'share', dataUrl: params.dataUrl };
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { method: 'cancelled', dataUrl: params.dataUrl };
      }
      // Fall through cleanly to preview sheet below
    }
  }

  // 2. iOS or In-App WebViews (Zalo/FB) without Web Share file support:
  //    Never dump to Files app — show instant crisp JPEG sheet for 1-touch "Lưu vào Ảnh"
  if (mobile && (ios || inApp)) {
    return { method: 'preview', dataUrl: params.dataUrl };
  }

  // 3. Android regular browsers (Chrome/Samsung) & Desktop:
  //    Direct 1-tap `image/jpeg` Blob download -> Android MediaStore auto-adds to Gallery / Photos!
  const objectUrl = URL.createObjectURL(params.blob);
  try {
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = jpgName;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 15_000);
  }
  return { method: 'download', dataUrl: params.dataUrl };
}
