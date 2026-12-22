/**
 * Mobile-friendly image saver targeting iOS Photos (`Ảnh`) and Android Gallery.
 *
 * Why: `<a download="file.png">` with `data:image/png` on iOS Safari downloads into the
 * Files app (`Tệp`) instead of Photos (`Ảnh`), and on Zalo/Facebook WebViews it often fails.
 * Exporting crisp white-backed JPEG (`image/jpeg`) + using Web Share Level 2 (`navigator.share`
 * with `files`) opens the native iOS/Android sheet ("Lưu hình ảnh / Save Image") directly into
 * the Photos library so banking apps can immediately pick the QR image.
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

function ensureJpgFileName(rawName: string): string {
  const cleaned = rawName.trim().replace(/\.(png|webp|jpeg|jpg)$/i, '');
  return `${cleaned || 'MoMangShow-QR'}.jpg`;
}

export async function canvasToJpegBlob(
  canvas: HTMLCanvasElement,
  quality = 0.96,
): Promise<{ blob: Blob; dataUrl: string }> {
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
  return { blob, dataUrl };
}

export async function dataUrlToJpegBlob(
  sourceDataUrl: string,
  quality = 0.95,
): Promise<{ blob: Blob; dataUrl: string }> {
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
  return canvasToJpegBlob(canvas, quality);
}

export type SavePhotoResult =
  | { method: 'share'; dataUrl: string }
  | { method: 'cancelled'; dataUrl: string }
  | { method: 'download'; dataUrl: string }
  | { method: 'preview'; dataUrl: string };

/**
 * Saves a rendered JPEG image directly toward the customer's Photos / Gallery app:
 * 1. On iOS/Android browsers supporting Web Share files (`navigator.canShare({ files })`),
 *    invokes the native share sheet ("Lưu hình ảnh" -> iOS Photos / Android Gallery).
 * 2. On iOS / in-app WebViews (Zalo, Facebook) without file sharing, returns `method: 'preview'`
 *    so the caller opens a full-bleed `<img>` preview for instant long-press "Lưu vào Ảnh".
 * 3. On Android Chrome & Desktop, triggers a real `image/jpeg` Blob ObjectURL download
 *    (which Android MediaStore automatically indexes into Gallery / Photos).
 */
export async function saveImageBlobToPhotos(params: {
  blob: Blob;
  dataUrl: string;
  fileName: string;
  title: string;
  text?: string;
}): Promise<SavePhotoResult> {
  const jpgName = ensureJpgFileName(params.fileName);
  const mobile = isMobileTouchDevice();

  // 1. Mobile Native Share Sheet -> direct "Lưu hình ảnh" into Photos library (iOS & Android)
  if (
    mobile &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof File !== 'undefined'
  ) {
    try {
      const file = new File([params.blob], jpgName, {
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
      // Fall through gracefully to download / preview fallback
    }
  }

  // 2. iOS or In-App WebViews (Zalo/FB) without Web Share file support:
  //    `<a download>` saves to Files (not Photos) or gets blocked -> show instant Save-to-Photos sheet!
  if (mobile && (isIosDevice() || isInAppWebView())) {
    return { method: 'preview', dataUrl: params.dataUrl };
  }

  // 3. Android Chrome & Desktop: real JPEG Blob ObjectURL download (auto-indexed in Android Gallery!)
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
