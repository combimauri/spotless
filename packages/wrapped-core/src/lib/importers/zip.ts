import { unzipSync } from 'fflate';
import type { ImportFile, LeafFile } from './types';

/** Archives nested deeper than this are ignored (Apple nests 2 levels). */
const MAX_DEPTH = 6;

/** Extensions worth decompressing. Takeout zips can hold gigabytes of videos/photos we must not inflate. */
const WANTED_EXT = /\.(zip|csv|tsv|txt|json|html?|xlsx|xls)$/i;

export function isZip(data: Uint8Array): boolean {
  return data.length >= 4 && data[0] === 0x50 && data[1] === 0x4b && (data[2] === 0x03 || data[2] === 0x05) && (data[3] === 0x04 || data[3] === 0x06);
}

/** An Office Open XML workbook is a zip too; tell it apart by its entries. */
export function isXlsxZip(data: Uint8Array): boolean {
  if (!isZip(data)) return false;
  let found = false;
  try {
    unzipSync(data, {
      filter: (f) => {
        if (f.name === 'xl/workbook.xml' || f.name === 'xl/workbook.bin') found = true;
        return false;
      },
    });
  } catch {
    return false;
  }
  return found;
}

export const baseName = (path: string): string => path.split(/[/\\]/).pop() ?? path;

const isJunk = (path: string): boolean => {
  const name = baseName(path);
  return path.endsWith('/') || /(^|\/)__MACOSX\//.test(path) || name.startsWith('._') || name === '.DS_Store';
};

/**
 * Expand zip archives recursively into leaf files. Workbooks (.xlsx) are kept as leaves.
 * Unreadable archives produce a warning instead of throwing.
 */
export function expandFiles(files: ImportFile[], warnings: string[]): LeafFile[] {
  const out: LeafFile[] = [];
  const visit = (path: string, data: Uint8Array, depth: number, topLevel: boolean) => {
    const name = baseName(path);
    const zipLike = isZip(data) && !/\.(xlsx|xlsm)$/i.test(name) && !isXlsxZip(data);
    if (!zipLike) {
      out.push({ path, name, data, topLevel });
      return;
    }
    if (depth >= MAX_DEPTH) {
      warnings.push(`"${name}": archive nested too deeply, skipped.`);
      return;
    }
    let entries: Record<string, Uint8Array>;
    try {
      entries = unzipSync(data, { filter: (f) => !isJunk(f.name) && WANTED_EXT.test(f.name) });
    } catch {
      warnings.push(`"${name}" could not be opened as a zip archive (it may be damaged or encrypted).`);
      return;
    }
    for (const [entryPath, entryData] of Object.entries(entries)) {
      visit(`${path}/${entryPath}`, entryData, depth + 1, false);
    }
  };
  for (const f of files) visit(f.name, f.data, 0, true);
  return out;
}
