/**
 * Fabricant de PDF pour les essais de la visionneuse (B1-VISIONNEUSE-DOCUMENTS) : N pages, un grand numéro et une ligne
 * de texte par page, police standard Helvetica **non intégrée** (cas que l'essai E5a n'avait pas couvert). Table des
 * références exacte, donc lisible par n'importe quel lecteur.
 */

export interface PdfOptions {
  /** Largeur et hauteur des pages, en points (défaut : A5 portrait). */
  size?: [number, number];
}

/** PDF valide de `pages` pages ; la page k porte « k » en très grand puis « Page k sur N — ligne de test ». */
export function makePdf(pages: number, o: PdfOptions = {}): Buffer {
  const [w, h] = o.size ?? [420, 594];
  const objects: string[] = [];
  const add = (body: string): number => objects.push(body);
  add('<< /Type /Catalog /Pages 2 0 R >>');
  const first = 4; // 1 catalogue, 2 pages, 3 police ; page k : objet 4 + 2k (page) et 5 + 2k (contenu)
  const kids = Array.from({ length: pages }, (_, k) => `${first + 2 * k} 0 R`).join(' ');
  add(`<< /Type /Pages /Kids [${kids}] /Count ${pages} >>`);
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  for (let k = 0; k < pages; k += 1) {
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${first + 2 * k + 1} 0 R >>`);
    const stream = `BT /F1 220 Tf 60 280 Td (${k + 1}) Tj ET\nBT /F1 14 Tf 40 120 Td (Page ${k + 1} sur ${pages} - ligne de test) Tj ET\n`;
    add(`<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}endstream`);
  }
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o2) => `${String(o2).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

/** PDF abîmé : en-tête correct, mais coupé au milieu (plus de table des références ni de pages complètes). */
export function makeTruncatedPdf(pages = 3): Buffer {
  const full = makePdf(pages);
  return full.subarray(0, Math.floor(full.length * 0.45));
}
