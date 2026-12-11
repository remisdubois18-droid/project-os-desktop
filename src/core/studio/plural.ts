/**
 * Pluriel proposé pour le libellé d'un type d'élément neuf (mandat D-288, tranche studio-suites, Demande D3 de s05). Une proposition
 * seulement : le Studio la met dans « Libellé au pluriel », la personne la corrige si besoin ; elle ne s'applique jamais à un type
 * existant. Règles du français courant, sans dictionnaire : les mots avant la première préposition prennent la marque du pluriel
 * (« Ligne budgétaire » → « Lignes budgétaires », « Demande de changement » → « Demandes de changement ») ; chaque partie d'un mot
 * composé à trait d'union aussi (« Procès-verbal » → « Procès-verbaux »), sauf un préfixe invariable (« Avant-projet » →
 * « Avant-projets ») ; un sigle en capitales, un nombre, un signe, ce qui suit une parenthèse, « et », « ou » ne changent pas.
 */

/** Mots après lesquels le reste du libellé ne change pas (complément du nom). */
const PREPOSITIONS = new Set(['de', 'du', 'des', 'à', 'au', 'aux', 'en', 'pour', 'sur', 'par', 'avec', 'sans', 'entre', 'chez', 'sous', 'contre', 'vers']);
/** Conjonctions : inchangées, les mots qui suivent restent au pluriel (« Questions et réponses »). */
const CONJUNCTIONS = new Set(['et', 'ou']);
/** Premières parties invariables d'un mot composé (« Avant-projets », « Contre-propositions », « Pré-études »). */
const INVARIABLE_PREFIXES = new Set(['avant', 'arrière', 'après', 'contre', 'sous', 'sur', 'auto', 'anti', 'pré', 'post', 'pro', 'ex', 'non', 'demi', 'semi', 'mini', 'maxi', 'mi', 'vice', 'extra', 'inter', 'intra', 'multi', 'para', 'quasi', 'super', 'ultra', 'néo', 'co', 'micro', 'macro', 'méta', 'télé', 'trans', 'hors', 'sans', 'grand']);
/** Exceptions de « -al » : pluriel en « -als ». */
const AL_S = new Set(['bal', 'cal', 'carnaval', 'chacal', 'festival', 'récital', 'régal', 'val', 'banal', 'bancal', 'fatal', 'natal', 'naval']);
/** Exceptions de « -ail » : pluriel en « -aux ». */
const AIL_AUX = new Set(['bail', 'corail', 'émail', 'soupirail', 'travail', 'vantail', 'vitrail']);
/** Exceptions de « -au », « -eu » : pluriel en « -s ». */
const EU_S = new Set(['landau', 'sarrau', 'bleu', 'pneu', 'émeu']);
/** Exceptions de « -ou » : pluriel en « -x ». */
const OU_X = new Set(['bijou', 'caillou', 'chou', 'genou', 'hibou', 'joujou', 'pou']);

const isAcronym = (w: string): boolean => w.length >= 2 && /^[\p{Lu}\d]+$/u.test(w);

/** Pluriel d'un mot seul (sans trait d'union), la casse gardée. */
function pluralWord(w: string): string {
  // Seul un mot prend la marque : un signe (« & »), une parenthèse, un nombre ou un sigle restent tels quels.
  if (!/^\p{L}+$/u.test(w) || isAcronym(w)) return w;
  const lower = w.toLocaleLowerCase('fr-FR');
  if (/[sxz]$/.test(lower)) return w;
  if (lower.endsWith('al') && !AL_S.has(lower)) return `${w.slice(0, -2)}aux`;
  if (lower.endsWith('ail') && AIL_AUX.has(lower)) return `${w.slice(0, -3)}aux`;
  if ((lower.endsWith('au') || lower.endsWith('eu')) && !EU_S.has(lower)) return `${w}x`;
  if (lower.endsWith('ou') && OU_X.has(lower)) return `${w}x`;
  return `${w}s`;
}

/** Un mot d'un libellé : ses parties à trait d'union prennent chacune la marque du pluriel. */
const pluralToken = (token: string): string =>
  token
    .split('-')
    .map((part, i, parts) => (i < parts.length - 1 && INVARIABLE_PREFIXES.has(part.toLocaleLowerCase('fr-FR')) ? part : pluralWord(part)))
    .join('-');

/** Une élision (« d’ », « l’ ») ou une préposition : le complément commence ici. */
const startsComplement = (token: string): boolean => {
  const lower = token.toLocaleLowerCase('fr-FR');
  // Une parenthèse ouvre aussi un complément : « Document (version finale) » → « Documents (version finale) ».
  return PREPOSITIONS.has(lower) || /^[dl][’']/.test(lower) || token.startsWith('(');
};

/** Pluriel proposé pour un libellé : « Contribution » → « Contributions », « Bureau » → « Bureaux », « PV » → « PV ». */
export function suggestPlural(label: string): string {
  const tokens = label.trim().split(/\s+/).filter((t) => t !== '');
  const out: string[] = [];
  let complement = false;
  for (const [i, t] of tokens.entries()) {
    if (i > 0 && startsComplement(t)) complement = true;
    out.push(complement || CONJUNCTIONS.has(t.toLocaleLowerCase('fr-FR')) ? t : pluralToken(t));
  }
  return out.join(' ');
}
