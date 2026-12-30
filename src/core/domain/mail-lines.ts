/** Personnes collées avec leur adresse, depuis un tableau ou un courriel (D-1112, D-1114). Fonctions pures. */
// Une apostrophe est permise dans l'adresse (« sean.o'brien@… »), jamais à son début : elle serait un guillemet.
const ADDRESS = /[^\s<>,;:"'()[\]\\@][^\s<>,;:"()[\]\\@]*@[^\s<>,;:"'()[\]\\@.]+(?:\.[^\s<>,;:"'()[\]\\@.]+)+/;
const TRIM = /^[\s,;:–-]+|[\s,;:–-]+$/g;

/** Un nom copié d'Outlook arrive entre guillemets (« "Martin, Claire" ») : ils partent quand ils entourent tout le texte (D-1260). */
const unquote = (text: string): string => /^(?:"([^"]+)"|'([^']+)'|“([^“”]+)”|«([^«»]+)»|["“«]([^"“”«»]+))$/.exec(text)?.slice(1).find(Boolean)?.trim() ?? text;

/** Une ligne collée : l'adresse retirée du texte, sans les signes qui l'entouraient. */
export function splitAddress(line: string): { text: string; email: string | null } {
  const email = ADDRESS.exec(line)?.[0] ?? null;
  if (!email) return { text: unquote(line.trim()), email: null };
  return { text: unquote(line.replace(new RegExp(`["']?(?:mailto:)?<?${email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}>?["']?`), ' ').replace(/\(\s*\)|\[\s*\]/g, ' ').replace(/\s+/g, ' ').replace(TRIM, '')), email };
}

/** Une ligne qui porte plusieurs adresses (« Alix <a@…>, Bo <b@…> », copiée d'un courriel) se lit une personne par adresse ; une autre reste entière. */
export function linesByAddress(text: string): string[] {
  return text.split(/[\r\n]+/).flatMap((line) => {
    const cuts = [...line.matchAll(new RegExp(`${ADDRESS.source}["'>)\\]]*`, 'g'))].map((m) => m.index + m[0].length);
    if (cuts.length < 2) return line.trim() ? [line] : [];
    return [...cuts.map((end, i) => line.slice(cuts[i - 1] ?? 0, end)), line.slice(cuts.at(-1)!)].map((p) => p.replace(TRIM, '')).filter(Boolean);
  });
}

/** Une adresse utilisable telle quelle : une seule, entière. */
export const isAddress = (text: string): boolean => ADDRESS.exec(text.trim())?.[0] === text.trim();
