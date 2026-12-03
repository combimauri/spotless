import { toCanvas } from 'html-to-image';

export interface CaptureOptions {
  /** Hide elements marked with [data-chrome] (top/bottom bars). */
  hideChrome?: boolean;
  /** Output width in px (keeps aspect). Default 1080 (Instagram story). */
  width?: number;
  background?: string;
}

/** Render a DOM node to a PNG blob (WebGL canvases need preserveDrawingBuffer). */
export async function captureElement(node: HTMLElement, opts: CaptureOptions = {}): Promise<Blob> {
  const rect = node.getBoundingClientRect();
  const width = opts.width ?? 1080;
  const pixelRatio = width / rect.width;
  await document.fonts?.ready;
  let canvas = await toCanvas(node, {
    pixelRatio,
    cacheBust: false,
    backgroundColor: opts.background ?? '#1f1f1f',
    style: { borderRadius: '0', boxShadow: 'none' },
    filter: (el) => !(opts.hideChrome && el instanceof HTMLElement && el.dataset?.['chrome'] !== undefined),
  });
  // Story frames are 9:16 but layout rounding can give 1080×1919: snap to an exact 1080×1920.
  const storyHeight = Math.round((width * 16) / 9);
  if (canvas.width === width && canvas.height !== storyHeight && Math.abs(canvas.height - storyHeight) <= 4) {
    const exact = document.createElement('canvas');
    exact.width = width;
    exact.height = storyHeight;
    exact.getContext('2d')?.drawImage(canvas, 0, 0, width, storyHeight);
    canvas = exact;
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('capture_failed');
  return blob;
}

/**
 * Native share sheet with ONLY the image (mobile), otherwise download.
 * No title/text/url on purpose: when a share carries text, apps such as Instagram
 * either disappear from the sheet or receive a link instead of the picture.
 * Instagram Stories can't be opened with a picture from the web (its API is native-only),
 * so the share sheet is the way in: Android lists "Stories", iOS lists "Instagram" → Story.
 */
export async function shareOrDownload(blob: Blob, filename: string): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], filename, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file] });
      return 'shared';
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return 'shared';
    }
  }
  download(blob, filename);
  return 'downloaded';
}

export function download(blob: Blob, filename: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/**
 * Copy the Wrapped link so it can be pasted into Instagram's link sticker.
 * Call it synchronously from the tap handler (before any await) so the browser allows it.
 */
export function copyLink(url: string | undefined): Promise<boolean> {
  if (!url || !navigator.clipboard?.writeText) return Promise.resolve(false);
  return navigator.clipboard.writeText(url).then(
    () => true,
    () => false,
  );
}
