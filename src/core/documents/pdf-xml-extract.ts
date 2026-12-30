/**
 * Fichiers XML rangés dans un PDF reçu (D-1330) : une facture électronique Factur-X porte ses données dans le PDF lui-même. Même lecture que le texte
 * (`pdf-text-extract.ts`), dans la même page en bac à sable ; le processus séparé des essais en garde sa propre copie. Rien d'autre que des
 * fichiers « .xml » n'est rendu, en nombre et en taille bornés, et celui qui les reçoit les revérifie par `checkPdfXmlResult`.
 */
import type { PdfJsLike } from './pdf-text-extract';

export const PDF_XML_LIMITS = { files: 10, bytes: 5 * 1024 * 1024, name: 200 } as const;

export interface PdfXmlFile {
  name: string;
  bytes: Uint8Array;
}
export type PdfXmlResult = { ok: true; files: PdfXmlFile[] } | { ok: false; error: 'password' | 'unreadable' };

interface AttachmentsLike {
  getAttachments(): Promise<Map<string, { filename?: unknown }> | null>;
  getAttachmentContent(id: string): Promise<unknown>;
}

export async function extractPdfXml(pdfjs: PdfJsLike, data: Uint8Array): Promise<PdfXmlResult> {
  let task: ReturnType<PdfJsLike['getDocument']> | undefined;
  try {
    task = pdfjs.getDocument({ data, disableFontFace: true, useSystemFonts: false, useWorkerFetch: false, stopAtErrors: false, verbosity: 0 });
    const doc = (await task.promise) as unknown as AttachmentsLike;
    const files: PdfXmlFile[] = [];
    let left: number = PDF_XML_LIMITS.bytes;
    for (const [id, about] of (await doc.getAttachments()) ?? []) {
      const name = typeof about.filename === 'string' && about.filename !== '' ? about.filename : id;
      if (!/\.xml$/i.test(name) || name.length > PDF_XML_LIMITS.name) continue;
      const bytes = await doc.getAttachmentContent(id);
      if (!(bytes instanceof Uint8Array) || bytes.length === 0 || bytes.length > left) continue;
      left -= bytes.length;
      files.push({ name, bytes: Uint8Array.from(bytes) });
      if (files.length === PDF_XML_LIMITS.files) break;
    }
    return { ok: true, files };
  } catch (e) {
    return { ok: false, error: e instanceof Error && e.name === 'PasswordException' ? 'password' : 'unreadable' };
  } finally {
    await task?.destroy().catch(() => undefined);
  }
}

/** Résultat d'un lecteur, qui a traité un fichier hostile : forme et bornes ; `null` s'il est inutilisable. */
export function checkPdfXmlResult(value: unknown): PdfXmlResult | null {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as { ok?: unknown; files?: unknown; error?: unknown };
  if (v.ok === false) return v.error === 'password' || v.error === 'unreadable' ? { ok: false, error: v.error } : null;
  if (v.ok !== true || !Array.isArray(v.files) || v.files.length > PDF_XML_LIMITS.files) return null;
  const files: PdfXmlFile[] = [];
  let total = 0;
  for (const f of v.files as unknown[]) {
    const { name, bytes } = (typeof f === 'object' && f !== null ? f : {}) as { name?: unknown; bytes?: unknown };
    if (typeof name !== 'string' || name.length > PDF_XML_LIMITS.name || !(bytes instanceof Uint8Array)) return null;
    total += bytes.length;
    if (total > PDF_XML_LIMITS.bytes) return null;
    files.push({ name, bytes });
  }
  return { ok: true, files };
}
