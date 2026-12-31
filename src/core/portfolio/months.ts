/** Nom court d'un mois dans un rapport : « mars 2026 » ; une clé d'année reste telle quelle. */
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
export const monthLabel = (key: string): string => (key.length === 4 ? key : `${MONTHS[Number(key.slice(5, 7)) - 1] ?? key} ${key.slice(0, 4)}`);
