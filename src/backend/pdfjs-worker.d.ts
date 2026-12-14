// Code du lecteur de pdf.js (`pdfjs-dist/legacy/build/pdf.worker.mjs`, module ESM du paquet, sans déclaration à cet
// emplacement) : chargé dans le processus de lecture des PDF (`pdf-text-worker.ts`), jamais appelé directement.
declare module 'pdfjs-dist/legacy/build/pdf.worker.mjs' {
  export const WorkerMessageHandler: unknown;
}
