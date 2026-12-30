/**
 * Textes et aides pures de l'aperçu « ce qui part vers l'IA » (chantier IA-ANON ; UC-41). Aucun appel, aucun état :
 * relus par les essais et par le guide (ch. 12). Ce qui sert à tous les aperçus est dans `components/ai-preview`.
 */
export * from '../../components/ai-preview/texts';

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
  `Facultatif. L’assistant propose la valeur d’un champ (texte, nombre, date, liste, personne, autre élément…). Partent le titre et l’état de cet élément, la valeur actuelle du champ, la date du jour et votre consigne. Après votre confirmation, le champ est rempli tout de suite et marqué « rempli par l’assistant » ; « Annuler » rend la valeur d’avant. Une réponse qui ne convient pas au type du champ n’est pas écrite ; pour un champ « personne », seule une personne de la liste des personnes ou un compte est écrit. Pour un champ qui désigne un autre élément, la liste des éléments que le champ peut désigner (leur référence et leur titre, ${FILL_LIST_MAX_SHOWN} au plus) part avec la demande — l’aperçu la montre, masquée pour une connexion en ligne — et seule une référence de cette liste est écrite.`;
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
 * serveur, qui fait autorité). Un fichier ne se rédige pas (D-731) ; plusieurs éléments se choisissent dans la fiche (D-732).
 */
export function fillableFields(fields: readonly { key: string; label: string; type: string; formula?: unknown }[]): { key: string; label: string }[] {
  return fields.filter((f) => f.formula === undefined && f.type !== 'file' && f.type !== 'references').map((f) => ({ key: f.key, label: f.label }));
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
  too_large: 'demande ou réponse trop volumineuse',
  redirect: 'redirection refusée',
};

/** Issue d'une demande de formule : formule proposée, réponse illisible, ou échec et son genre. */
export function formulaRunOutcome(run: { outcome: 'proposed' | 'unreadable' | 'failed'; errorKind: string | null }): string {
  if (run.outcome === 'proposed') return 'Formule proposée';
  if (run.outcome === 'unreadable') return 'Réponse illisible : aucune formule proposée';
  return `Échec : ${(run.errorKind !== null ? FORMULA_FAILURE_KINDS[run.errorKind] : undefined) ?? 'envoi échoué'}`;
}
