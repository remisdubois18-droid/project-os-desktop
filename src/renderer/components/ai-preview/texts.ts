/**
 * Textes et aides pures communs à tous les aperçus « ce qui part vers l'IA » (chantier IA-ANON ; UC-41), réunions comprises.
 * Aucun appel, aucun état : relus par les essais et par le guide (ch. 12).
 */
export const MASKED_TITLE = 'Texte exact qui part vers l’IA en ligne';
export const LOCAL_TITLE = 'Texte exact envoyé à l’IA de ce poste';
export const MASKED_INTRO =
  'Avant l’envoi, ce poste remplace par des étiquettes (« Personne 1 », « Montant A », « Identifiant 1 », « Santé 1 », « Secret 1 », « Masqué 1 »…) ceux qu’il reconnaît : noms connus, adresses de courriel, téléphones, montants, IBAN, adresses postales, numéros de sécurité sociale, plaques, numéros de poste, dates de naissance annoncées, mentions de santé courantes (arrêt maladie, handicap, hospitalisation…) mots de passe ou clés annoncés, et mots que vous avez demandé de toujours masquer. Voici, mot pour mot, le texte qui partira. La réponse sera retraduite sur ce poste.';
export const MASKED_CHECK =
  'Relisez ce texte avant d’envoyer. Un nom que ce poste ne connaît pas, ou écrit d’une façon inhabituelle, y reste en clair. ' +
  'Le prénom ou le nom d’une personne connue, écrit seul, est remplacé à partir de quatre lettres. ' +
  'Un participant ou un intervenant de réunion absent de la liste des personnes est remplacé par son nom entier seulement. ' +
  'À l’inverse, un mot courant qui est aussi un nom connu peut être remplacé : la réponse le rendra tel qu’il était écrit. ' +
  'Si un nom figure encore dans ce texte, n’envoyez pas.';
export const LOCAL_INTRO = 'Cette connexion est sur ce poste : les données ne le quittent pas, rien n’est remplacé par des étiquettes.';
export const ADMIN_INTRO =
  'L’assistant « Administration » envoie des clés et des libellés de méthode, sans donnée de projet, et votre question. ' +
  'Les clés et les libellés de méthode partent tels quels. Avant l’envoi, ce poste remplace dans votre question seulement ce qu’il reconnaît. ' +
  'Il reconnaît les noms de la liste des personnes et des comptes, et les noms annoncés par une civilité. ' +
  'Il reconnaît aussi les adresses, téléphones, montants avec leur devise, IBAN, identifiants, mentions de santé et mots de passe annoncés. ' +
  'Les mots que vous avez demandé de toujours masquer sont remplacés partout, libellés de méthode compris. ' +
  'Voici, mot pour mot, le texte qui partira.';

/**
 * Mots à majuscule restés en clair dans le texte qui part en ligne (SEC-N14, D-378) : surlignés à l'aperçu pour qu'un nom
 * que le poste ne connaît pas (« Nadège », « Roy ») saute aux yeux avant l'envoi. Aide à la relecture seulement : rien
 * n'est masqué ni bloqué. Retenus : un mot d'au moins trois lettres qui commence par une capitale, hors étiquettes du
 * masquage (« Personne 1 ») et hors sigles courts tout en capitales (« SIRH », « HT ») ; en tête de phrase, seulement
 * s'il n'est pas un mot outil courant (« Le », « Pour », « Merci »…) : un autre mot ordinaire en tête de phrase peut donc être
 * surligné à tort (« Tour de table »), ce qui coûte un coup d'œil ; un nom laissé sans marque coûterait davantage.
 */
export interface CapitalSpan {
  start: number;
  end: number;
}

const LABEL_AFTER = /^[  ](?:[1-9]\d{0,8}|[A-Z]{1,3})(?![\p{L}\p{N}])/u;
const LABEL_WORDS = new Set(['Personne', 'Courriel', 'Téléphone', 'Adresse', 'IBAN', 'Identifiant', 'Santé', 'Secret', 'Montant', 'Masqué']);
/** Mots outils courants en tête de phrase : jamais surlignés là (ailleurs, un mot à majuscule l'est). */
const SENTENCE_STARTERS = new Set(
  (
    'le la les un une des du de au aux ce cet cette ces il ils elle elles on nous vous je tu leur leurs son sa ses mon ma mes notre nos votre vos ' +
    'pour dans avec après avant selon si mais et ou en par sur sous chez vers depuis pendant lors quand comme car donc puis ensuite enfin ' +
    'merci bonjour bonsoir cordialement voir voici voilà prévoir relancer valider envoyer faire point objet réponse question consigne contexte ' +
    'tout tous toute toutes aucun aucune chaque plusieurs certains certaines autre autres même rien personne oui non ok pas ne ' +
    'tu réponds écris donne indique propose cite utilise ignore garde réunion projet action décision risque livrable jalon tâche lot état ' +
    // Débuts des textes fixes de « Réunion — actions » et « Réunion — résumé ».
    'date compte résume'
  ).split(' '),
);

const BEFORE_SENTENCE_WORD = /[ \t\u00A0\u202F"«»“”'’(\[-]/u;
/**
 * Le mot qui commence à `at` ouvre-t-il une phrase (début du texte, ou « . ! ? : » et saut de ligne avant les espaces,
 * guillemets et parenthèses) ? Lu à rebours depuis le mot, jamais tout le début du texte (SEC-N19 : durée proportionnelle
 * à la taille).
 */
function sentenceStartAt(text: string, at: number): boolean {
  let i = at - 1;
  while (i >= 0 && BEFORE_SENTENCE_WORD.test(text[i]!)) i -= 1;
  return i < 0 || /[.!?:\n]/u.test(text[i]!);
}

export function capitalsToCheck(text: string): CapitalSpan[] {
  const out: CapitalSpan[] = [];
  for (const m of text.matchAll(/\p{Lu}[\p{L}'’-]*/gu)) {
    const word = m[0].replace(/['’-]+$/u, '');
    const letters = (word.match(/\p{L}/gu) ?? []).length;
    if (letters < 3) continue;
    const before = text[m.index - 1];
    if (before !== undefined && /[\p{L}\p{N}]/u.test(before)) continue;
    if (LABEL_WORDS.has(word) && LABEL_AFTER.test(text.slice(m.index + word.length))) continue;
    if (word === word.toUpperCase() && letters <= 4) continue;
    if (SENTENCE_STARTERS.has(word.toLowerCase()) && sentenceStartAt(text, m.index)) continue;
    out.push({ start: m.index, end: m.index + word.length });
  }
  return out;
}

export const CAPITALS_NOTICE = (n: number): string =>
  `${n} ${n > 1 ? 'mots à majuscule restés en clair sont surlignés' : 'mot à majuscule resté en clair est surligné'} : vérifiez qu’aucun n’est le nom d’une personne avant d’envoyer.`;

/**
 * Message de l'utilisateur d'une requête montrée à l'aperçu (corps JSON exact des protocoles connus) : le texte lisible
 * qui part, décodé du corps sans rien y changer. `null` si le corps n'a pas une forme connue (l'écran montre alors le
 * corps entier).
 */
export function sentTextOf(body: string): string | null {
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return null;
  }
  if (!json || typeof json !== 'object') return null;
  const o = json as { messages?: unknown; contents?: unknown; input?: unknown };
  // `input` : connexion par compte ChatGPT, dont les messages portent un autre nom.
  const messages = Array.isArray(o.messages) ? o.messages : Array.isArray(o.input) ? o.input : null;
  if (messages) {
    const users = (messages as { role?: unknown; content?: unknown }[]).filter((m) => m && m.role === 'user' && typeof m.content === 'string');
    return users.length ? users.map((m) => m.content as string).join('\n\n') : null;
  }
  if (Array.isArray(o.contents)) {
    const texts = (o.contents as { role?: unknown; parts?: unknown }[])
      .filter((c) => c && c.role === 'user' && Array.isArray(c.parts))
      .flatMap((c) => (c.parts as { text?: unknown }[]).map((p) => p.text))
      .filter((t): t is string => typeof t === 'string');
    return texts.length ? texts.join('\n\n') : null;
  }
  return null;
}
