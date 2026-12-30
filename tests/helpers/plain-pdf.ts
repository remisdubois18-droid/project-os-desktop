/** PDF minimal, à la façon de celui que Chromium imprime (table classique, `/Info`, catalogue) : pour les essais qui complètent un PDF. */
export function plainPdf(opts: { title?: string; catalog?: string; trailer?: string } = {}): Buffer {
  const objects = [
    `<<${opts.title ?? '/Title (Page)'}\n/Creator (Chromium)\n/Producer (Skia/PDF)>>`,
    '<</Type /Page\n/MediaBox [0 0 200 100]\n/Parent 3 0 R>>',
    '<</Type /Pages\n/Count 1\n/Kids [2 0 R]>>',
    `<</Type /Catalog\n/Pages 3 0 R${opts.catalog ?? ''}>>`,
  ];
  let out = '%PDF-1.4\n';
  const at: number[] = [];
  objects.forEach((body, i) => {
    at.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const table = out.length;
  const rows = at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('');
  out += `xref\n0 5\n0000000000 65535 f \n${rows}trailer\n<</Size 5\n/Root 4 0 R\n/Info 1 0 R${opts.trailer ?? ''}>>\nstartxref\n${table}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
