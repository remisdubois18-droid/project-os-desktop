/**
 * Dates internes d'un PDF imprimé, remises à un instant choisi (D-1405) : le moteur d'impression y écrit l'heure de l'impression, et deux
 * impressions du même document différeraient. Même longueur : aucune position du fichier ne bouge.
 */
const STAMP = /(\/(?:CreationDate|ModDate)\s*\(D:)\d{14}(?=[^)\d][^)]*\)|\))/g;

/** « 20261230181500 », en temps universel ; `null` : date illisible. */
function pdfStamp(iso: string): string | null {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) || at.getUTCFullYear() > 9999 || at.getUTCFullYear() < 1000 ? null : at.toISOString().replace(/\D/g, '').slice(0, 14);
}

export function pdfDatedAt(pdf: Buffer, iso: string): Buffer {
  const stamp = pdfStamp(iso);
  if (stamp === null) return pdf;
  // `latin1` : un caractère par octet, le reste du fichier est rendu tel quel.
  return Buffer.from(pdf.toString('latin1').replace(STAMP, (_, before: string) => `${before}${stamp}`), 'latin1');
}
