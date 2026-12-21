// Code du lecteur de pdf.js (`pdfjs-dist/legacy/build/pdf.worker.mjs`, sans déclaration à cet emplacement) : chargé dans la page
// de lecture des PDF en bac à sable (`pdf-text-page.ts`, SAP-06), jamais appelé directement. Même déclaration que
// `src/backend/pdfjs-worker.d.ts` (le contrôle des types de l'interface ne lit pas `src/backend`).
declare module 'pdfjs-dist/legacy/build/pdf.worker.mjs' {
  export const WorkerMessageHandler: unknown;
}
