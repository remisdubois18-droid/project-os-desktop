/** Facture électronique reçue (D-1330) : fichier choisi par la personne, lu sans rien enregistrer. Un PDF passe par la page isolée des PDF (SAP-06). */
import type { EInvoice } from '../../../core/contracts/api/procurement';
import { PosError } from '../../../core/contracts/errors';
import { E_INVOICE_MAX_BYTES, E_INVOICE_REFUSALS, invoiceAmong, invoiceXmlText, readEInvoice, type EInvoiceRead } from '../../../core/procurement';
import { readBoundedFile } from '../../util/bounded-file';
import { PDF_TEXT_MAX_BYTES, readPdfXml } from '../../util/pdf-text';

const TOO_LARGE = 'Ce fichier est trop gros pour une facture électronique : 50 Mio au plus pour un PDF, 5 Mio pour un fichier XML.';

export async function readInvoiceFile(sourcePath: string): Promise<EInvoice> {
  let bytes: Buffer;
  try {
    bytes = readBoundedFile(sourcePath, PDF_TEXT_MAX_BYTES, 'La facture');
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw new PosError('NOT_FOUND', 'Ce fichier n’a pas pu être ouvert. Vérifiez qu’il existe encore, puis recommencez.');
  }
  const read = await readBytes(bytes);
  if (!read.ok) throw new PosError('VALIDATION', E_INVOICE_REFUSALS[read.reason], { reason: read.reason });
  return read.invoice;
}

async function readBytes(bytes: Buffer): Promise<EInvoiceRead> {
  // Le contenu décide, pas l'extension ; l'en-tête d'un PDF peut suivre quelques octets.
  if (bytes.subarray(0, 1024).includes('%PDF-')) {
    const found = await readPdfXml(bytes);
    return found.ok ? invoiceAmong(found.files) : { ok: false, reason: found.error };
  }
  if (bytes.length > E_INVOICE_MAX_BYTES) throw new PosError('VALIDATION', TOO_LARGE);
  const text = invoiceXmlText(bytes);
  return text === null ? { ok: false, reason: 'unreadable' } : readEInvoice(text);
}
