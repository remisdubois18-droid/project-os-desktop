/** Transforme un libellé en clé technique (`Ma méthode` → `ma_methode`). */
export function slugify(label: string, maxLength = 40): string {
  let s = label
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!/^[a-z]/.test(s)) s = `m_${s}`;
  return s.slice(0, maxLength).replace(/_+$/g, '') || 'm';
}
