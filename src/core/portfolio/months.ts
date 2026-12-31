/** Nom court d'un mois dans un rapport : « mars 2026 » ; d'un trimestre : « 2e trim. 2026 » ; une clé d'année reste telle quelle. */
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
/** « 2026-05 » donne « 2026-T2 ». */
export const quarterOf = (month: string): string => `${month.slice(0, 4)}-T${Math.ceil(Number(month.slice(5, 7)) / 3)}`;
export const monthLabel = (key: string): string => {
  if (key.length === 4) return key;
  const quarter = /^(\d{4})-T([1-4])$/.exec(key);
  return quarter ? `${quarter[2]}${quarter[2] === '1' ? 'er' : 'e'} trim. ${quarter[1]}` : `${MONTHS[Number(key.slice(5, 7)) - 1] ?? key} ${key.slice(0, 4)}`;
};
