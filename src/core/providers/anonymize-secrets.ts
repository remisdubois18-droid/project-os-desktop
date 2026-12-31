/**
 * Mentions de santé et secrets annoncés, à masquer avant un envoi à une IA (constat FDP-06, audit du 21/12/2026). Tiré de `anonymize.ts`, arrivé à la limite de
 * taille d'un fichier (D-1449), sans rien y changer. Fonctions pures.
 */
import { normalizeLabel } from '../domain/text';
import { looksSecret, type ShapeHit } from './anonymize-shapes';

/**
 * Expression tolérante aux accents et à la casse : « arret maladie », « dépression » ou « DEPRESSION » sont reconnus comme
 * « arrêt maladie », « dépression ». Les espaces d'une expression admettent un tiret et les espaces insécables.
 */
function tolerant(term: string): string {
  // Une espace admet le pluriel du mot qui la précède (« arrêts maladie », « congés de maladie »).
  const VARIANTS: Readonly<Record<string, string>> = { a: '[aàâä]', e: '[eéèêë]', i: '[iîï]', o: '[oôö]', u: '[uùûü]', c: '[cç]', ' ': '(?:es?|s|x)?[ \u00A0\u202F-]+', '-': '[ \u00A0\u202F-]?', "'": "['’]" };
  return [...term].map((ch) => VARIANTS[ch] ?? ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('');
}

/**
 * Mentions de santé courantes dans un compte rendu (donnée sensible, RGPD art. 9) : expressions écrites sans accent, au
 * singulier ou au pluriel, au masculin ou au féminin (« e », « es », « s », « x » facultatifs en fin de mot). Masquées par « Santé n » : l'IA ne lit pas
 * la nature de l'absence ou de la situation. Un mot seul trop large (« santé », « hôpital », « médecin ») n'est pas pris :
 * « le service santé », « l'hôpital de jour » restent ; seules les expressions qui disent l'état d'une personne le sont.
 */
const HEALTH_TERMS: readonly string[] = [
  'arret maladie', 'arret de travail', 'arret medical', 'conge maladie', 'conge de maladie', 'conge de longue maladie', 'conge longue maladie',
  'conge de longue duree', 'conge longue duree', 'conge de grave maladie', 'conge pathologique', 'conge maternite', 'maladie professionnelle',
  'maladie', 'malade', 'accident du travail', 'accident de service', 'accident de trajet', 'mi-temps therapeutique', 'temps partiel therapeutique',
  'invalidite', 'inaptitude', 'inapte', 'handicap', 'handicape', 'situation de handicap', 'travailleur handicape', 'rqth', 'hospitalisation',
  'hospitalise', 'chirurgie', 'operation chirurgicale', 'depression', 'depressif', 'depressive', 'burn-out', 'burnout', 'epuisement professionnel',
  'cancer', 'chimiotherapie', 'diabete', 'vih', 'sida', 'grossesse', 'est enceinte', 'fausse couche', 'certificat medical', 'dossier medical',
  'suivi medical', 'traitement medical', 'raison medicale', 'raisons medicales', 'motif medical', 'motifs medicaux', 'raison de sante',
  'raisons de sante', 'probleme de sante', 'problemes de sante', 'souci de sante', 'soucis de sante', 'etat de sante', 'suivi psychologique',
  'psychiatrique', 'psychiatre', 'addiction', 'alcoolisme', 'allergie', 'pathologie', 'troubles musculo-squelettiques', 'convalescence',
];
/** Le plus long d'abord : « congé de longue maladie » avant « maladie ». */
const HEALTH = new RegExp(
  String.raw`(?<![\p{L}\p{N}])(?:${[...HEALTH_TERMS].sort((a, b) => b.length - a.length).map((t) => `${tolerant(t)}(?:es?|s|x)?`).join('|')})(?![\p{L}\p{N}])`,
  'giu',
);

/**
 * Secret annoncé (mot de passe, clé, jeton) : la **valeur** qui suit l'annonce est masquée (« Secret n »), l'annonce reste
 * (« mot de passe : Secret 1 »). Après « : », « = » ou entre guillemets, toute valeur de trois signes et plus est prise ;
 * sans signe d'affectation (« le mot de passe est Soleil2026! »), seulement une valeur qui ne ressemble pas à un mot
 * ordinaire (chiffre, signe, ou capitale après la première lettre) : « mot de passe oublié » reste lisible.
 */
/** Code d'une porte ou d'une alarme : seulement une valeur qui porte un chiffre (« Revue de code du portail : terminée » reste, D-1265). */
const DOOR_CODE = String.raw`codes?[ \u00A0\u202F]+(?:de l['’]|d['’]|(?:de la|du|de|des)[ \u00A0\u202F]+)?(?:alarme|portail|porte|coffre|entr[ée]e|immeuble)`;
const DOOR_CODE_SAID = new RegExp(`^${DOOR_CODE}`, 'iu');
const SECRET_INTRO = [
  'mots? de passe', 'mdp', 'passwords?', 'passwd', 'pwd', 'passphrase', 'phrases? de passe', "codes? d['’]acc[eè]s", 'codes? pin',
  String.raw`(?:codes?|cl[ée]s?)[ \u00A0\u202F]+(?:d['’]|de l['’]|(?:de la|du|de|des)[ \u00A0\u202F]+)?(?:wi-?fi|wpa2?)`, DOOR_CODE, 'digicodes?',
  'codes? confidentiels?', "cl[ée]s? d['’]api", 'cl[ée]s? api', 'api[ _-]?keys?', "jetons?(?: d['’]acc[eè]s)?", 'tokens?', 'secrets?(?: client)?',
  'client[ _-]?secrets?', "cl[ée]s? (?:secr[eè]tes?|priv[ée]es?|de chiffrement|d['’]activation|de licence)",
].join('|');
/** Espace sur la ligne (espace, tabulation, espaces insécables), jamais un saut de ligne. */
const HS = String.raw`[^\S\r\n]`;
/** Jusqu'à quatre mots entre l'annonce et l'affectation (« mot de passe du compte admin : … », « mot de passe Wi-Fi invité = … »). */
const SECRET_WORDS = String.raw`(?:${HS}+[^\s:=]+){0,4}?`;
/**
 * Trois formes, chacune ancrée sur un signe fixe (durée proportionnelle à la taille, SEC-N19) : affectation « : » ou « = »
 * (la valeur peut suivre à la ligne) ; « est » ou « vaut » après quelques mots ; valeur juste après l'annonce.
 */
const SECRET_HEAD = String.raw`(?<![\p{L}\p{N}])(?:${SECRET_INTRO})`;
const SECRET_TAIL = String.raw`(?<quote>["«“'‘]${HS}*)?(?<value>\S+)`;
const SECRET_SAID: readonly RegExp[] = [
  String.raw`${SECRET_HEAD}${SECRET_WORDS}\s*(?<assign>[:=])\s*${SECRET_TAIL}`,
  String.raw`${SECRET_HEAD}${SECRET_WORDS}${HS}+(?:est|vaut|is)${HS}+${SECRET_TAIL}`,
  String.raw`${SECRET_HEAD}${HS}+${SECRET_TAIL}`,
].map((source) => new RegExp(source, 'giu'));
/** Formes connues de clés et de jetons, reconnues même sans annonce (clés d'API courantes, jeton JWT, clé privée PEM). */
const SECRET_SHAPES = new RegExp(
  [
    String.raw`(?<![\w-])sk-(?:ant-|proj-)?[A-Za-z0-9_-]{16,}`,
    String.raw`(?<![\w-])gh[pousr]_[A-Za-z0-9]{20,}`,
    String.raw`(?<![\w-])github_pat_[A-Za-z0-9_]{20,}`,
    String.raw`(?<![\w-])xox[abprs]-[A-Za-z0-9-]{10,}`,
    String.raw`(?<![\w-])AKIA[0-9A-Z]{16}(?![\w])`,
    String.raw`(?<![\w-])AIza[0-9A-Za-z_-]{35}`,
    String.raw`(?<![\w-])eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}`,
    String.raw`-----BEGIN [A-Z ]{0,40}PRIVATE KEY-----[\s\S]{0,10000}?-----END [A-Z ]{0,40}PRIVATE KEY-----`,
    // Clé coupée avant sa fin (D-1265) : l'annonce et les blocs de lettres et de chiffres qui la suivent.
    String.raw`-----BEGIN [A-Z ]{0,40}PRIVATE KEY-----(?:(?:\s|\\[nr])*(?:Proc-Type|DEK-Info):[^\n\\]{0,100}){0,3}(?:(?:\s|\\[nr])*[A-Za-z0-9+/=]{16,}(?:(?:\s|\\[nr])+[A-Za-z0-9+/=]{16,})*(?:(?:\s|\\[nr])+[A-Za-z0-9+/]{1,64}={1,2})?)?`,
  ].join('|'),
  'g',
);
/** Longueur maximale d'une valeur entre guillemets. */
const SECRET_QUOTED_MAX = 200;
/** Signes de ponctuation qui ferment une phrase ou une parenthèse après la valeur : pas dans le secret. */
const SECRET_TRAIL = /[.,;:)\]»”"'’]+$/u;

export function healthHits(text: string): ShapeHit[] {
  return [...text.matchAll(HEALTH)].map((m) => ({ start: m.index, end: m.index + m[0].length, kind: 'health', key: normalizeLabel(m[0]).replace(/(?:es?|s|x)$/u, '') }));
}

export function secretHits(text: string): ShapeHit[] {
  const hits: ShapeHit[] = [];
  // Les trois formes, dans l'ordre : une annonce déjà prise par une forme plus précise (« mot de passe Wi-Fi : … ») ne l'est
  // pas une seconde fois par la suivante (« Wi-Fi » n'est pas la valeur).
  const announced = new Set<number>();
  for (const m of SECRET_SAID.flatMap((re) => [...text.matchAll(re)])) {
    if (announced.has(m.index)) continue;
    const g = m.groups!;
    const assigned = g.assign !== undefined || g.quote !== undefined;
    const start = m.index + m[0].length - g.value!.length;
    let value = g.value!;
    if (g.quote !== undefined) {
      // Valeur entre guillemets : jusqu'au guillemet fermant, sur la même ligne (espaces compris, « "Soleil 2026" »).
      const close = /["»”'’]|\r|\n/u.exec(text.slice(start, start + SECRET_QUOTED_MAX));
      value = text.slice(start, start + (close ? close.index : Math.min(SECRET_QUOTED_MAX, text.length - start))).replace(/[ \u00A0\u202F]+$/u, '');
    } else value = value.replace(SECRET_TRAIL, '');
    // Un « ! » ou un « ? » final fait souvent partie d'un mot de passe (« Admin2026! ») : gardé dans la valeur, mais pas compté
    // pour juger si elle ressemble à un mot ordinaire (« mot de passe oublié ? » reste lisible).
    const core = value.replace(/[!?]+$/u, '');
    if (core.length < 3) continue;
    if (!assigned && !looksSecret(core)) continue;
    if (DOOR_CODE_SAID.test(m[0]) && !/\d/.test(value)) continue;
    hits.push({ start, end: start + value.length, kind: 'secret', key: value });
    announced.add(m.index);
  }
  for (const m of text.matchAll(SECRET_SHAPES)) hits.push({ start: m.index, end: m.index + m[0].length, kind: 'secret', key: m[0] });
  return hits;
}
