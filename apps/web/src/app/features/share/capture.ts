import { toBlob } from 'html-to-image';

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
  const blob = await toBlob(node, {
    pixelRatio,
    cacheBust: false,
    backgroundColor: opts.background ?? '#1f1f1f',
    style: { borderRadius: '0', boxShadow: 'none' },
    filter: (el) => !(opts.hideChrome && el instanceof HTMLElement && el.dataset?.['chrome'] !== undefined),
  });
  if (!blob) throw new Error('capture_failed');
  return blob;
}

/** Native share sheet with the image when available (mobile), otherwise download. */
export async function shareOrDownload(blob: Blob, filename: string, url?: string): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], filename, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: 'Spotless Wrapped', url });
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
