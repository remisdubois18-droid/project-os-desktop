/**
 * Mesure du rappel du masquage avant envoi à une IA sur le corpus de référence (D-344, US-050).
 *
 * Une valeur attendue compte une fois par apparition **en mots entiers** dans le texte (forme composée). L'apparition
 * n'est masquée que si chacune de ses lettres et chacun de ses chiffres est sous une étiquette posée par `maskText`
 * (positions rendues dans `spans`) : un masquage partiel (« Personne 1-Pierre ») compte comme une fuite.
 */
import { maskText } from '../../src/core/providers/anonymize';
import type { CasCorpus, Genre } from '../fixtures/anonymisation/corpus';

export interface Fuite {
  id: string;
  genre: Genre;
  valeur: string;
  texteMasque: string;
}

export interface Mesure {
  apparitions: number;
  masquees: number;
  rappel: number;
  parGenre: Record<string, { apparitions: number; masquees: number }>;
  fuites: Fuite[];
}

const isWord = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}]/u.test(c);

/** Positions des apparitions de `valeur` en mots entiers dans `texte`. */
function apparitions(texte: string, valeur: string): [number, number][] {
  const out: [number, number][] = [];
  for (let at = texte.indexOf(valeur); at >= 0; at = texte.indexOf(valeur, at + 1)) {
    const end = at + valeur.length;
    if (isWord(texte[at - 1]) || isWord(texte[end])) continue;
    out.push([at, end]);
  }
  return out;
}

export function mesurer(corpus: readonly CasCorpus[]): Mesure {
  const parGenre: Mesure['parGenre'] = {};
  const fuites: Fuite[] = [];
  let total = 0;
  let ok = 0;
  for (const cas of corpus) {
    const texte = cas.texte.normalize('NFC');
    const m = maskText(texte, cas.connus);
    const couvert = new Uint8Array(texte.length);
    for (const s of m.spans) couvert.fill(1, s.start, s.end);
    for (const [genre, brute] of cas.attendus) {
      const valeur = brute.normalize('NFC');
      const vues = apparitions(texte, valeur);
      if (vues.length === 0) throw new Error(`Corpus ${cas.id} : « ${valeur} » absent du texte`);
      for (const [start, end] of vues) {
        total += 1;
        const g = (parGenre[genre] ??= { apparitions: 0, masquees: 0 });
        g.apparitions += 1;
        let masquee = true;
        for (let i = start; i < end; i += 1) if (isWord(texte[i]) && !couvert[i]) masquee = false;
        if (masquee) {
          ok += 1;
          g.masquees += 1;
        } else fuites.push({ id: cas.id, genre, valeur, texteMasque: m.text });
      }
    }
  }
  return { apparitions: total, masquees: ok, rappel: total ? ok / total : 1, parGenre, fuites };
}

/** Étiquettes posées dans des textes qui n'en demandent aucune (sur-masquage). */
export function surMasquage(textes: readonly string[], connus: Parameters<typeof maskText>[1]): { texte: string; masque: string; etiquettes: number }[] {
  return textes.map((texte) => {
    const m = maskText(texte, connus);
    return { texte, masque: m.text, etiquettes: m.spans.length };
  });
}

const pourcent = (x: number) => `${(x * 100).toFixed(1).replace('.', ',')} %`;

/** Rapport lisible (Markdown) de la mesure, pour `test-results/anonymisation/`. */
export function rapport(dans: Mesure, hors: Mesure, neutres: ReturnType<typeof surMasquage>, courants: ReturnType<typeof surMasquage>): string {
  const lignes = (m: Mesure) =>
    Object.entries(m.parGenre)
      .map(([g, v]) => `| ${g} | ${v.apparitions} | ${v.masquees} | ${pourcent(v.apparitions ? v.masquees / v.apparitions : 1)} |`)
      .join('\n');
  return [
    '# Mesure du masquage avant envoi à une IA (D-344)',
    '',
    `Périmètre : ${dans.masquees} apparitions masquées sur ${dans.apparitions}, rappel ${pourcent(dans.rappel)} (seuil 99 %).`,
    '',
    '| Genre | Apparitions | Masquées | Rappel |',
    '|---|---|---|---|',
    lignes(dans),
    '',
    ...(dans.fuites.length ? ['Fuites :', ...dans.fuites.map((f) => `- ${f.id} (${f.genre}) « ${f.valeur} » → ${JSON.stringify(f.texteMasque)}`), ''] : []),
    `Hors de portée des motifs (sans seuil) : ${hors.masquees} sur ${hors.apparitions}, rappel ${pourcent(hors.rappel)}.`,
    '',
    ...hors.fuites.map((f) => `- non masqué : ${f.id} (${f.genre}) « ${f.valeur} »`),
    '',
    `Textes neutres : ${neutres.filter((n) => n.etiquettes > 0).length} sur ${neutres.length} portent une étiquette.`,
    `Mots courants qui sont aussi un nom de famille de la liste : ${courants.filter((n) => n.etiquettes > 0).length} sur ${courants.length} masqués (accepté).`,
    '',
  ].join('\n');
}
