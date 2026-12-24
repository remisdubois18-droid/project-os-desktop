/**
 * Textes et aides pures de l'aperçu « ce qui part vers l'IA » (chantier IA-ANON ; UC-41). Aucun appel, aucun état :
 * relus par les essais et par le guide (ch. 12).
 */

export const MASKED_TITLE = 'Texte exact qui part vers l’IA en ligne';
export const LOCAL_TITLE = 'Texte exact envoyé à l’IA de ce poste';
export const MASKED_INTRO =
  'Avant l’envoi, ce poste remplace par des étiquettes (« Personne 1 », « Montant A », « Identifiant 1 », « Santé 1 », « Secret 1 »…) ceux qu’il reconnaît : noms connus, adresses de courriel, téléphones, montants, IBAN, adresses postales, numéros de sécurité sociale, plaques, numéros de poste, dates de naissance annoncées, mentions de santé courantes (arrêt maladie, handicap, hospitalisation…) et mots de passe ou clés annoncés. Voici, mot pour mot, le texte qui partira. La réponse sera retraduite sur ce poste.';
export const MASKED_CHECK =
  'Relisez ce texte : un nom que ce poste ne connaît pas, un prénom écrit seul, un nom de famille de moins de quatre lettres écrit seul, ou une tournure inhabituelle ne sont pas reconnus. À l’inverse, un mot courant qui est aussi le mot d’un nom connu peut être remplacé : la réponse le rendra tel qu’il était écrit. Si un nom y figure encore, n’envoyez pas.';
export const LOCAL_INTRO = 'Cette connexion est sur ce poste : les données ne le quittent pas, rien n’est remplacé par des étiquettes.';
export const ADMIN_INTRO =
  'L’assistant « Administration » envoie des clés et des libellés de méthode, sans donnée de projet, et votre question. Avant l’envoi, ce poste remplace dans votre question seulement ceux qu’il reconnaît : noms de la liste des personnes et des comptes, adresses de courriel, téléphones, montants, IBAN et adresses postales ; les clés et les libellés de méthode partent tels quels. Voici, mot pour mot, le texte qui partira.';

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
const LABEL_WORDS = new Set(['Personne', 'Courriel', 'Téléphone', 'Adresse', 'IBAN', 'Identifiant', 'Santé', 'Secret', 'Montant']);
/** Mots outils courants en tête de phrase : jamais surlignés là (ailleurs, un mot à majuscule l'est). */
const SENTENCE_STARTERS = new Set(
  (
    'le la les un une des du de au aux ce cet cette ces il ils elle elles on nous vous je tu leur leurs son sa ses mon ma mes notre nos votre vos ' +
    'pour dans avec après avant selon si mais et ou en par sur sous chez vers depuis pendant lors quand comme car donc puis ensuite enfin ' +
    'merci bonjour bonsoir cordialement voir voici voilà prévoir relancer valider envoyer faire point objet réponse question consigne contexte ' +
    'tout tous toute toutes aucun aucune chaque plusieurs certains certaines autre autres même rien personne oui non ok pas ne ' +
    'tu réponds écris donne indique propose cite utilise ignore garde réunion projet action décision risque livrable jalon tâche lot état'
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
  const o = json as { messages?: unknown; contents?: unknown };
  if (Array.isArray(o.messages)) {
    const users = (o.messages as { role?: unknown; content?: unknown }[]).filter((m) => m && m.role === 'user' && typeof m.content === 'string');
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

/* ------------------------------------------------- Étape 3 : remplir un champ avec l'assistant, annulable */

export const FILL_TITLE = 'Remplir un champ avec l’assistant';
export const FILL_MARKS_TITLE = 'Champs remplis par l’assistant';
/**
 * Borne de la liste jointe pour un champ « référence », telle que l'écran la dit. Le serveur fait autorité
 * (`FILL_LIST_MAX`, `src/backend/modules/providers/contexts/fill.ts`, hors de portée de l'interface) : l'égalité des
 * deux nombres est gardée par l'essai `tests/unit/ia-ref-valeur.test.ts`.
 */
export const FILL_LIST_MAX_SHOWN = 200;
export const FILL_INTRO =
  `Facultatif. L’assistant propose la valeur d’un champ (texte, nombre, date, liste, personne, autre élément…) à partir du titre et de l’état de cet élément. Après votre confirmation, le champ est rempli tout de suite et marqué « rempli par l’assistant » ; « Annuler » rend la valeur d’avant. Une réponse qui ne convient pas au type du champ n’est pas écrite ; pour un champ « personne », seule une personne de la liste des personnes ou un compte est écrit. Pour un champ qui désigne un autre élément, la liste des éléments que le champ peut désigner (leur référence et leur titre, ${FILL_LIST_MAX_SHOWN} au plus) part avec la demande — l’aperçu la montre, masquée pour une connexion en ligne — et seule une référence de cette liste est écrite.`;
/** Mention fixe de l'aperçu d'un champ « référence », telle que le guide la cite (N : nombre d'éléments de la liste). */
export const FILL_LIST_NOTICE_TEXT = 'Les titres de N éléments partent ; seuls les noms, montants et coordonnées connus de ce poste sont masqués : relisez la liste.';
/** Fiche avec des modifications non enregistrées : le remplissage et son annulation sont bloqués (relance 1, I6). */
export const FILL_UNSAVED_BLOCK =
  'Cette fiche a une saisie non enregistrée. Quittez le champ en cours, ou corrigez ce que la fiche signale. L’assistant écrit dans l’élément enregistré : votre saisie ne doit pas être perdue.';
/** Marque montrée à côté d'un champ qui porte encore la valeur écrite par l'assistant. */
export const FILL_FIELD_MARK = 'Rempli par l’assistant';
export const FILL_NO_LONGER = 'modifié depuis : l’annulation n’est plus proposée, rien ne sera écrasé';

/** Phrase d'une marque « rempli par l'assistant » (jamais une valeur). */
export function fillMarkText(m: { fieldLabel: string; byName: string; configLabel: string; destination: string }, ref?: string | null): string {
  return `${ref ? `${ref} — ` : ''}« ${m.fieldLabel} » : rempli par l’assistant (${m.configLabel}, ${m.destination}), à la demande de ${m.byName}`;
}

/**
 * Champs qu'un assistant peut remplir (décision du propriétaire, 2026-11-18 : « Tous les champs », « personne » compris ;
 * 2026-11-19, question 23 : le champ qui désigne un autre élément aussi) : tout champ non calculé (même règle que le
 * serveur, qui fait autorité). Un champ à plusieurs personnes reste à la main (D-613).
 */
export function fillableFields(fields: readonly { key: string; label: string; type: string; formula?: unknown }[]): { key: string; label: string }[] {
  return fields.filter((f) => f.formula === undefined && f.type !== 'people').map((f) => ({ key: f.key, label: f.label }));
}

/* ------------------------------------------------- Étape 5 : formule proposée par l'assistant */

export const FORMULA_TITLE = 'Formule proposée par l’assistant';
export const FORMULA_INTRO =
  'Facultatif. L’assistant ne reçoit que la structure du type choisi — la clé, le libellé et le type de chaque champ — et votre consigne : aucune valeur, aucun élément. La formule qu’il rend est vérifiée par les règles de la méthode et calculée sur ce poste. Rien n’est publié : vous l’appliquez au brouillon, puis vous enregistrez et publiez comme d’habitude.';
export const FORMULA_APPLIED_NOTE = 'Un champ calculé n’est ni obligatoire ni doté d’une valeur par défaut : l’application au brouillon retire ces deux réglages du champ.';
export const FORMULA_NO_SAMPLE = 'Aucun élément de ce type lisible sur ce poste pour montrer un exemple de résultat.';

/* ------------------------------------------------- IA-REF : envois des demandes de formule (sans contenu) */

export const FORMULA_RUNS_TITLE = 'Envois';
/** La lecture des envois a échoué : dit en une phrase (jamais le détail de l'erreur). */
export const FORMULA_RUNS_UNREADABLE = 'Les envois n’ont pas pu être lus.';
export const FORMULA_RUNS_INTRO = 'Demandes de formule : envois faits depuis ce poste, sans leur contenu (ni votre consigne, ni la réponse).';
/** Genre d'un échec d'envoi, en clair (jamais le message du fournisseur, qui n'est pas gardé). */
const FORMULA_FAILURE_KINDS: Readonly<Record<string, string>> = {
  auth: 'clé refusée par le service',
  rate_limit: 'limite d’usage du service atteinte',
  not_found: 'adresse ou modèle introuvable',
  bad_request: 'demande refusée, ou connexion changée pendant l’envoi',
  server: 'erreur du service',
  invalid_response: 'réponse du service illisible',
  network: 'service injoignable',
  timeout: 'délai dépassé',
  too_large: 'réponse trop volumineuse',
  redirect: 'redirection refusée',
};

/** Issue d'une demande de formule : formule proposée, réponse illisible, ou échec et son genre. */
export function formulaRunOutcome(run: { outcome: 'proposed' | 'unreadable' | 'failed'; errorKind: string | null }): string {
  if (run.outcome === 'proposed') return 'Formule proposée';
  if (run.outcome === 'unreadable') return 'Réponse illisible : aucune formule proposée';
  return `Échec : ${(run.errorKind !== null ? FORMULA_FAILURE_KINDS[run.errorKind] : undefined) ?? 'envoi échoué'}`;
}
