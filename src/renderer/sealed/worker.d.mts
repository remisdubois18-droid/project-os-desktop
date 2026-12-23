/** Conversion du composant XLSB (`scripts/sheetjs/worker.mjs`), servie à la page et jamais regroupée avec elle. */
export function convert(source: Uint8Array): { bytes: Uint8Array; counts: unknown };
export function errorCode(error: unknown): string;
