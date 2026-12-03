import type { WrappedData } from '@spotless/wrapped-core';

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}

export interface SharePageInput {
  data?: WrappedData;
  targetUrl: string;
  canonicalUrl: string;
}

/** Minimal HTML with Open Graph / Twitter tags that immediately redirects to the web app. */
export function renderSharePage({ data, targetUrl, canonicalUrl }: SharePageInput): string {
  const year = data?.year ?? new Date().getUTCFullYear();
  const name = data?.displayName?.trim();
  const title = name ? `${name}'s Spotless Wrapped ${year}` : `Spotless Wrapped ${year}`;
  const topArtist = data?.topArtists?.[0];
  const topTrack = data?.topTracks?.[0];
  const minutes = Math.round(data?.minutesListened ?? 0).toLocaleString('en-US');
  const bits: string[] = [];
  if (topArtist) bits.push(`Top artist: ${topArtist.name}`);
  if (data && data.minutesListened > 0) bits.push(`${minutes} minutes listened`);
  if (!bits.length) bits.push('A year in music, recapped.');
  const description = `${bits.join(' · ')}. Make your own Spotless Wrapped.`;
  // Fallback: the site's own preview image (served by the web app at /og-image.jpg).
  const siteImage = (() => {
    try {
      return `${new URL(canonicalUrl).origin}/og-image.jpg`;
    } catch {
      return undefined;
    }
  })();
  const image = topArtist?.imageUrl || topTrack?.artworkUrl || siteImage;

  const t = escapeHtml(title);
  const d = escapeHtml(description);
  const u = escapeHtml(targetUrl);
  const meta = [
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="Spotless">`,
    `<meta property="og:title" content="${t}">`,
    `<meta property="og:description" content="${d}">`,
    `<meta property="og:url" content="${escapeHtml(canonicalUrl)}">`,
    image ? `<meta property="og:image" content="${escapeHtml(image)}">` : '',
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">`,
    `<meta name="twitter:title" content="${t}">`,
    `<meta name="twitter:description" content="${d}">`,
    image ? `<meta name="twitter:image" content="${escapeHtml(image)}">` : '',
  ]
    .filter(Boolean)
    .join('\n    ');

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${t}</title>
    <meta name="description" content="${d}">
    ${meta}
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}">
    <meta http-equiv="refresh" content="0;url=${u}">
  </head>
  <body>
    <p>Opening <a href="${u}">${t}</a>…</p>
    <script>location.replace(${JSON.stringify(targetUrl).replace(/</g, '\\u003c')});</script>
  </body>
</html>
`;
}
