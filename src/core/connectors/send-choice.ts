/**
 * Envoi par courriel depuis un onglet (chantier BAO-9, étape 1 ; UC-39, UC-25) : voies d'envoi disponibles, blocages
 * avant l'aperçu et libellés. Fonctions pures, pour la boîte d'envoi commune (`renderer/components/send-by-mail/`).
 *
 * Deux voies, toutes deux **existantes** (aucune voie nouvelle) : la messagerie du projet (SMTP, `connectors.mailPreviewSend`
 * puis `connectors.mailSend`) et le compte Outlook de la personne (Microsoft 365, `connectors.m365MailPreview` puis
 * `connectors.m365MailSend`). Rien n'est envoyé sans l'aperçu exact rendu par le serveur et l'accord de la personne.
 */
import { buildCommunicationContext } from '../communications/context';
import { COMMUNICATION_VARIABLE_NAMES, type CommunicationContext, type CommunicationTemplate } from '../communications/model';
import { renderCommunication, usedVariables } from '../communications/render';
import type { M365Account, M365SendTrace, M365_MINUTES_FORMATS, MailAccount, MailSendTrace } from '../contracts/api/connectors';
import { toIsoDate } from '../domain/dates';

export type SendRouteKind = 'smtp' | 'outlook';

/** Une voie proposée : un compte utilisable, avec son libellé pour la personne. */
export interface SendRoute {
  kind: SendRouteKind;
  accountId: string;
  label: string;
}

/** Phrase montrée quand aucune voie n'est proposée (aucune messagerie reliée ni compte Outlook connecté). */
export const NO_ROUTE_MESSAGE = 'Aucune messagerie reliée à ce projet ni compte Outlook connecté : voyez la page Connecteurs.';

/** Longueur maximale du texte d'un courriel (contrat `mailSendInput.body`). */
export const MAIL_BODY_MAX = 200_000;

/** Nombre maximal de destinataires d'un envoi (contrat `mailSendInput.to`). */
export const MAIL_RECIPIENTS_MAX = 50;

/**
 * Comptes SMTP utilisables pour un projet : du projet, non retirés, avec un serveur d'envoi et un mot de passe au coffre
 * (`MailAccount`, mêmes conditions que le service de messagerie).
 */
export function usableMailAccounts(accounts: readonly MailAccount[], projectId: string): MailAccount[] {
  return accounts.filter((a) => a.projectId === projectId && a.archivedAt === null && a.smtp !== null && (a.hasSecret || !mailNeedsSecret(a)));
}

/**
 * Mandat D-288, tranche envois (L2bis-A7) : un compte a besoin d'un mot de passe au coffre s'il lit une boîte (IMAP) ou
 * si son serveur d'envoi demande un identifiant. Seule une messagerie d'envoi seul vers un relais ouvert à ce poste
 * (identifiant vide) s'en passe, comme l'envoi du service (`smtp.username ? secret : null`).
 */
export function mailNeedsSecret(a: { imap: object | null; smtp: { username: string } | null }): boolean {
  return a.imap !== null || (a.smtp?.username ?? '') !== '';
}

/** Comptes Outlook utilisables : reliés sous ce profil (`mine`), connectés, ouverts au courriel (même filtre que le panneau « Outlook »). */
export function usableOutlookAccounts(accounts: readonly M365Account[]): M365Account[] {
  return accounts.filter((a) => a.mine && a.state === 'connected' && a.uses.mail);
}

/** Voies proposées, dans l'ordre : messagerie du projet d'abord, puis Outlook. */
export function sendRoutes(mail: readonly MailAccount[], outlook: readonly M365Account[]): SendRoute[] {
  return [
    ...mail.map((a): SendRoute => ({ kind: 'smtp', accountId: a.id, label: `Messagerie du projet — ${a.label} (${a.smtp?.from ?? ''})` })),
    ...outlook.map((a): SendRoute => ({ kind: 'outlook', accountId: a.id, label: `Mon compte Outlook — ${a.username ?? a.label}` })),
  ];
}

/**
 * Adresses saisies, séparées par des virgules, des points-virgules ou des retours à la ligne. **Seule copie** de cette règle
 * (demande D2 de BAO-9, FINITIONS-D280 F3) : la boîte commune, l'onglet des comptes rendus et le panneau Microsoft l'appellent.
 */
export function recipientsOf(text: string): string[] {
  return text
    .split(/[,;\n]/)
    .map((x) => x.trim())
    .filter(Boolean);
}

/** Ce que la boîte doit savoir du texte à envoyer : le format « Mail (objet + corps) » de l'onglet. */
export interface MailDraft {
  subject: string;
  body: string;
  /** Libellés des valeurs « à compléter » (manquantes ou inconnues), déjà mis en mots par l'onglet. */
  pending: readonly string[];
}

/**
 * Raison qui empêche de demander l'aperçu, ou `null`. Vérifié avant tout appel : objet vide (le contrat exige un objet),
 * texte vide ou trop long, valeur « à compléter » (Q2 de BAO-9, proposition prudente appliquée en attendant), aucun
 * destinataire ou plus de 50.
 */
export function sendBlock(draft: MailDraft, recipients: readonly string[]): string | null {
  if (draft.pending.length > 0) return `Envoi impossible tant qu’il reste des valeurs à compléter : ${draft.pending.join(', ')}. « Copier » reste possible.`;
  if (!draft.subject.trim()) return 'L’objet du message est vide : écrivez un objet dans la communication avant de l’envoyer.';
  if (!draft.body.trim()) return 'Le texte du message est vide.';
  if (draft.body.length > MAIL_BODY_MAX) return `Le texte du message dépasse 200 000 caractères : il ne peut pas être envoyé par courriel.`;
  if (recipients.length === 0) return 'Saisissez au moins un destinataire (adresse complète).';
  if (recipients.length > MAIL_RECIPIENTS_MAX) return `Trop de destinataires : ${MAIL_RECIPIENTS_MAX} au plus par envoi (${recipients.length} saisis).`;
  return null;
}

/** Formats du compte rendu joint (ceux du contrat, `M365_MINUTES_FORMATS`) : libellé du choix, nom dans une phrase. */
export type MinutesFormat = (typeof M365_MINUTES_FORMATS)[number];
export const MINUTES_FORMAT_LABELS: Record<MinutesFormat, string> = { docx: 'Document Word (.docx)', pdf: 'Document PDF (.pdf)', html: 'Page web (.html)' };
export const MINUTES_FORMAT_NAMES: Record<MinutesFormat, string> = { docx: 'document Word', pdf: 'document PDF', html: 'page web' };

/** Réunion citée par la communication, avec la dernière version publiée de son compte rendu. */
export interface CitedMinutes {
  meetingId: string;
  title: string;
  version: number;
}

/**
 * Compte rendu joignable (par Outlook et, depuis l'étape 2, par la messagerie du projet) : seulement si la communication cite une réunion (`meetingId`) qui a une version
 * publiée (`published`, lu par l'onglet). Sinon `null` : rien à joindre.
 */
export function citedMinutes(meetingId: string | null, published: readonly { id: string; title: string; version: number }[]): CitedMinutes | null {
  if (!meetingId) return null;
  const m = published.find((p) => p.id === meetingId);
  return m ? { meetingId: m.id, title: m.title, version: m.version } : null;
}

/* ------------------------------------------------------------------ Phrase type du message (relance D-264/D-265, R-1) */

/**
 * Variables permises dans la phrase d'envoi d'un compte rendu (liste fermée, B5 de la relance D-264) : des variables
 * existantes des communications, rien d'autre.
 */
export const MINUTES_MAIL_VARIABLES = ['projet', 'reunion', 'version_compte_rendu', 'date'] as const;

/**
 * Phrases type du produit (D-264 : « Phrase type modifiable »), modèle des communications (`subject` non employé) :
 * avec le compte rendu joint, et sans pièce jointe quand rien n'est joint (Outlook, « Ne rien joindre », m13).
 * **Seule source du texte du produit** : `minutesMailBody` rend ces gabarits (relecture de R-1, m2) ; R-2 : une phrase
 * réglée par l'espace ou par le projet passe avant le gabarit « avec pièce jointe » (`chosenMinutesPhrase`). Un morceau entre crochets `[…]` qui contient une variable est retiré quand une de
 * ses variables n'a pas de valeur (aucune valeur inventée, jamais « à compléter »). Préremplies dans le champ « Texte »,
 * modifiables à chaque envoi ; rien n'est gardé (R-1).
 */
export const MINUTES_MAIL_PHRASES: Readonly<Record<'piece' | 'noPiece', CommunicationTemplate>> = {
  piece: {
    title: 'Envoi du compte rendu (pièce jointe)',
    subject: '',
    body: 'Bonjour,\n\nVous trouverez ci-joint le compte rendu de la réunion[ « {{reunion}} »][ ({{version_compte_rendu}})][, projet {{projet}}].\n\nBonne lecture.',
  },
  noPiece: {
    title: 'Envoi du compte rendu (sans pièce jointe)',
    subject: '',
    body: 'Bonjour,\n\nLe compte rendu de la réunion[ « {{reunion}} »] est disponible dans le projet[ {{projet}}].\n\nBonne lecture.',
  },
};

/** Ce que les panneaux d'envoi savent déjà, sans aucune lecture de plus. */
export interface MinutesMailBodyInput {
  projectName: string;
  projectCode?: string | null;
  meetingTitle: string;
  /** Version publiée jointe ; `null` : rien n'est joint. */
  version: number | null;
  /** Jour **local** de publication de la version jointe, AAAA-MM-JJ (`publicationDay`, comme la liste des versions). */
  publishedAt: string | null;
  /** Jour du poste, AAAA-MM-JJ (variable `date`). */
  today: string;
}

/**
 * Jour local (AAAA-MM-JJ) d'un horodatage de publication, celui que montre la liste des versions (`formatDateTime`) ;
 * `null` si l'horodatage manque ou ne se lit pas (relecture de R-1, m1 : jamais le jour du temps universel).
 */
export function publicationDay(publishedAt: string | null | undefined): string | null {
  if (!publishedAt) return null;
  const d = new Date(publishedAt);
  return Number.isNaN(d.getTime()) ? null : toIsoDate(d);
}

const OPTIONAL_PIECE = /\[([^[\]]*)\]/g;

/** Variables d'un texte, lues par le moteur des communications (`usedVariables`, CH-12 ; relecture de R-1, v3). */
const variablesOf = (text: string): string[] => usedVariables({ title: '', subject: '', body: text });

/** Valeur qui fait disparaître une variable sans valeur : liste connue et vide, dont la phrase est vide (v1). */
const REMOVED: CommunicationContext[string] = { kind: 'list', items: [], empty: '' };

/**
 * Moteur unique de la phrase d'envoi : le gabarit est rendu par `renderCommunication` (format « Mail ») sur les
 * **seules** variables de la liste fermée (`MINUTES_MAIL_VARIABLES`). Les morceaux facultatifs `[…]` sont choisis sur le
 * gabarit seul, avant le remplacement : un morceau qui contient une variable sans valeur est retiré ; ses crochets ne sont
 * jamais envoyés (v2) ; un crochet sans variable reste du texte. Une valeur qui contient `{{…}}` ou des crochets n'est
 * jamais réinterprétée (le remplacement se fait en un seul passage).
 *
 * Règle v1 (relance R-2) : une variable **écrite hors crochets** et sans valeur (réunion sans titre, version sans date
 * connue, variable hors de la liste fermée que les communications connaissent) est **retirée** du texte : rien n'est écrit
 * à sa place, jamais « à compléter » ; les mots qui l'entourent restent (les placer entre crochets pour qu'ils
 * disparaissent avec elle). Une variable que les communications ne connaissent pas du tout n'arrive jamais ici depuis un
 * réglage : elle est refusée à l'enregistrement, et une phrase réglée qui en porterait une n'est pas employée
 * (`chosenMinutesPhrase`).
 */
export function renderMinutesPhrase(template: CommunicationTemplate, input: MinutesMailBodyInput): string {
  const full = buildCommunicationContext({
    projectName: input.projectName,
    projectCode: input.projectCode ?? null,
    today: input.today,
    cockpit: { progress: [], overdue: [], blocked: [], nextAction: null, pendingDecisions: [], nextMeeting: null },
    minutes: { meetingTitle: input.meetingTitle, version: input.version ?? 0, publishedAt: input.publishedAt ?? '', sections: [] },
  });
  const context: CommunicationContext = {};
  for (const name of MINUTES_MAIL_VARIABLES) context[name] = full[name]!;
  // Version citée seulement si une version est jointe et que son jour de publication est connu.
  if (input.version === null || !/^\d{4}-\d{2}-\d{2}/.test(input.publishedAt ?? '')) context.version_compte_rendu = { kind: 'text', value: null };
  const has = (name: string) => {
    const v = context[name];
    return v?.kind === 'text' && v.value !== null && v.value.trim() !== '';
  };
  const body = template.body.replace(OPTIONAL_PIECE, (whole, piece: string) => {
    const names = variablesOf(piece);
    if (names.length === 0) return whole;
    return names.every(has) ? piece : '';
  });
  // v1 : hors crochets, une variable sans valeur est retirée (liste vide, phrase vide), jamais « à compléter ».
  for (const name of variablesOf(body)) if (!has(name) && COMMUNICATION_VARIABLE_NAMES.has(name)) context[name] = REMOVED;
  // Une variable retirée seule sur sa ligne laisse un paragraphe vide : une seule ligne vide entre deux paragraphes.
  return renderCommunication({ title: template.title, subject: '', body }, context, 'mail')
    .body.replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Longueur maximale d'une phrase réglée (borne proposée par la relance D-264, appliquée). */
export const MINUTES_PHRASE_MAX = 1000;

/** Noms des variables permises, dans une phrase pour la personne. */
export const MINUTES_MAIL_VARIABLE_WORDS = 'projet, réunion, version du compte rendu, date';

/**
 * Raison qui refuse une phrase à l'enregistrement (réglage de l'espace ou du projet), ou `null` (B5). Même règle à
 * l'écran et au serveur : texte non vide, 1 000 caractères au plus, variables de la liste fermée seulement — **toute
 * autre variable** est refusée, même une variable connue des communications comme `{{retards}}`.
 */
export function minutesPhraseProblem(body: string): string | null {
  if (!body.trim()) return 'La phrase d’envoi est vide : écrivez un texte, ou revenez à la phrase précédente.';
  if (body.length > MINUTES_PHRASE_MAX) return `La phrase d’envoi dépasse 1 000 caractères (${body.length} saisis).`;
  const allowed: readonly string[] = MINUTES_MAIL_VARIABLES;
  const refused = variablesOf(body).filter((n) => !allowed.includes(n));
  if (refused.length === 0) return null;
  const listed = refused.map((n) => `{{${n}}}`).join(', ');
  return `${refused.length > 1 ? 'Variables non permises' : 'Variable non permise'} dans la phrase d’envoi : ${listed}. Variables permises : ${MINUTES_MAIL_VARIABLE_WORDS}.`;
}

/** Phrases réglées lues pour un projet (`mailsend.phrase`) : `null` = aucune phrase réglée à ce niveau. */
export interface MinutesPhraseSettings {
  project: string | null;
  workspace: string | null;
}

export type MinutesPhraseSource = 'project' | 'workspace' | 'product';

/** Libellés des sources, pour l'écran des réglages. */
export const MINUTES_PHRASE_SOURCE_LABELS: Record<MinutesPhraseSource, string> = {
  project: 'phrase du projet',
  workspace: 'phrase de l’Espace de travail',
  product: 'phrase du produit',
};

/**
 * Phrase employée (D-265) : celle du projet l'emporte, sinon celle de l'espace, sinon celle du produit. Quand rien n'est
 * joint (`piece` faux), c'est **toujours** la variante du produit sans pièce jointe (m-c) : une phrase réglée parle d'une
 * pièce jointe qui n'est pas là. Une phrase réglée que la règle d'enregistrement refuserait (impossible après
 * l'enregistrement, mais lue d'un autre poste ou d'une version plus ancienne) n'est pas employée : le niveau suivant sert.
 */
export function chosenMinutesPhrase(settings: MinutesPhraseSettings | null | undefined, piece: boolean): { source: MinutesPhraseSource; body: string } {
  if (!piece) return { source: 'product', body: MINUTES_MAIL_PHRASES.noPiece.body };
  for (const source of ['project', 'workspace'] as const) {
    const body = settings?.[source] ?? null;
    if (body !== null && minutesPhraseProblem(body) === null) return { source, body };
  }
  return { source: 'product', body: MINUTES_MAIL_PHRASES.piece.body };
}

/**
 * Texte prérempli du message qui accompagne un compte rendu : la phrase choisie par `chosenMinutesPhrase` (projet,
 * espace, produit ; variante du produit sans pièce jointe quand rien n'est joint), rendue par `renderMinutesPhrase` aux
 * valeurs réelles. Sans réglages lus (`settings` absent) : la phrase du produit (R-1).
 */
export function minutesMailBody(input: MinutesMailBodyInput, settings?: MinutesPhraseSettings | null): string {
  const { body } = chosenMinutesPhrase(settings, input.version !== null);
  return renderMinutesPhrase({ title: 'Envoi du compte rendu', subject: '', body }, input);
}

/* ------------------------------------------------------------------ Lecture de l'aperçu exact */

function decodeBase64Utf8(b64: string): string | null {
  try {
    const bin = atob(b64.replace(/\s+/g, ''));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/**
 * Objet et texte **lus dans le message exact rendu par le serveur** (pas dans l'écran) : l'aperçu exact est encodé
 * (objet en mot encodé UTF-8, texte en base64), illisible tel quel. Seul le premier texte `text/plain` en base64 est
 * décodé ; une pièce jointe n'est jamais lue. `null` si le message n'a pas la forme attendue : seul le message exact
 * est alors montré. L'empreinte et l'envoi portent toujours sur le message exact, jamais sur cette lecture.
 */
export function readableMessage(message: string): { subject: string | null; body: string | null } {
  const head = message.slice(0, Math.max(0, message.indexOf('\r\n\r\n')));
  // Objet replié (D-852) : lignes de suite réunies, puis mots encodés décodés un à un, chacun portant des caractères entiers.
  const raw = /^Subject: (.*)$/m.exec(head.replace(/\r\n(?=[ \t])/g, ''))?.[1]?.replace(/\r$/, '') ?? null;
  const words = raw?.split(' ').map((w) => /^=\?UTF-8\?B\?([A-Za-z0-9+/=]*)\?=$/i.exec(w)?.[1]);
  const decoded = words?.map((w) => (w === undefined ? undefined : decodeBase64Utf8(w)));
  const subject = decoded?.every((w) => w !== undefined) ? (decoded.includes(null) ? null : decoded.join('')) : raw;
  const part = /(?:^|\r\n)Content-Type: text\/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n(?:X-Mailer: [^\r\n]*\r\n)?\r\n([A-Za-z0-9+/=\r\n]*?)(?:\r\n)?(?:--|$)/.exec(message);
  const text = part ? decodeBase64Utf8(part[1]!) : null;
  return { subject, body: text === null ? null : text.replace(/\r\n/g, '\n') };
}

/**
 * Invitation lue dans le message exact (US-021, D-353) : la partie `text/calendar` décodée, lignes dépliées, pour que
 * l'accord porte sur ce que l'agenda des invités recevra (date, heures, fuseau, lieu, organisateur, invités). `null` si le
 * message ne porte pas d'invitation lisible. Les composants de fuseau (`VTIMEZONE`) sont omis : techniques, sans choix.
 */
export function readableCalendar(message: string): string | null {
  const part = /(?:^|\r\n)Content-Type: text\/calendar; charset=utf-8; method=(?:REQUEST|CANCEL)\r\nContent-Transfer-Encoding: base64\r\n\r\n([A-Za-z0-9+/=\r\n]*?)(?:\r\n)?(?:--|$)/.exec(message);
  const text = part ? decodeBase64Utf8(part[1]!) : null;
  if (text === null) return null;
  const lines = text.replace(/\r\n[ \t]/g, '').split('\r\n').filter((l) => l !== '');
  const out: string[] = [];
  let inZone = false;
  for (const l of lines) {
    if (l === 'BEGIN:VTIMEZONE') inZone = true;
    else if (l === 'END:VTIMEZONE') inZone = false;
    else if (!inZone) out.push(l);
  }
  return out.join('\n');
}

/* ------------------------------------------------------------------ Envois de la réunion (mandat D-288, tranche envois) */

/**
 * Préfixe des échecs dont l'issue est inconnue (le texte est parti, la réponse finale manque) : **seule copie**, reprise
 * par le client SMTP (`backend/modules/connectors/mail-wire.ts`) et lue par la liste des envois.
 */
export const OUTCOME_UNKNOWN = 'Issue inconnue';

/** Un envoi de la réunion, quelle que soit la voie (L2bis-E7) : jamais le texte, seulement ce que gardent les traces. */
export interface MeetingSend {
  id: string;
  route: SendRouteKind;
  kind: 'mail' | 'invitation';
  /** D-588 : annulation d'une invitation (genre « invitation »). */
  cancel?: boolean;
  at: string;
  by: string;
  /** Voie lisible : « Messagerie du projet — <compte> » ou « Outlook ». */
  via: string;
  recipients: string[];
  subject: string;
  outcome: 'sent' | 'failed';
  error: string | null;
  /** Nom de la pièce jointe, `null` sans pièce. */
  attachment: string | null;
  /** Version du compte rendu envoyée (lue dans le nom de la pièce), `null` sans pièce. */
  minutesVersion: number | null;
}

/**
 * Version du compte rendu d'une pièce jointe, lue dans son nom : `CR-<référence>-v<n>.<ext>` (export simple, seul joint
 * aujourd'hui) ou `CR-<référence>-v<n>-<modèle>-m<k>-<empreinte>.<ext>` (avec un modèle), noms fixés par
 * `meetings.exportMinutes` (`minutes-export.ts`). Les traces ne gardent pas la version à part ; `null` si le nom ne suit
 * pas cette forme.
 */
export function minutesVersionOf(fileName: string | null | undefined): number | null {
  // Export simple d'abord (version juste avant l'extension), puis le nom avec un modèle (version avant le nom du modèle ;
  // limite : une référence qui contient elle-même `-v<n>-` serait mal lue sous cette forme).
  const m = fileName ? (/^CR-.+-v(\d+)\.[A-Za-z0-9]+$/.exec(fileName) ?? /^CR-.+?-v(\d+)-.+-m\d+-[^-]+\.[A-Za-z0-9]+$/.exec(fileName)) : null;
  return m ? Number(m[1]) : null;
}

/**
 * Liste unique des envois d'une réunion : traces de la messagerie du projet (par compte) et d'Outlook, de la plus récente
 * à la plus ancienne (identifiant décroissant à heure égale). Seules les traces rattachées à `meetingId` sont gardées.
 */
export function meetingSends(meetingId: string, mail: readonly { account: { id: string; label: string }; sends: readonly MailSendTrace[] }[], outlook: readonly M365SendTrace[]): MeetingSend[] {
  const common = (t: MailSendTrace) => ({ id: t.id, at: t.at, by: t.by, recipients: [...t.recipients], subject: t.subject, outcome: t.outcome, error: t.error, attachment: t.attachment?.fileName ?? null, minutesVersion: minutesVersionOf(t.attachment?.fileName) });
  const rows: MeetingSend[] = [
    ...mail.flatMap(({ account, sends }) => sends.filter((t) => t.meetingId === meetingId).map((t): MeetingSend => ({ ...common(t), route: 'smtp', kind: t.kind ?? 'mail', ...(t.cancel ? { cancel: true } : {}), via: `Messagerie du projet — ${account.label}` }))),
    ...outlook.filter((t) => t.meetingId === meetingId).map((t): MeetingSend => ({ ...common(t), route: 'outlook', kind: t.kind, via: 'Outlook' })),
  ];
  return rows.sort((x, y) => (x.at === y.at ? (x.id < y.id ? 1 : x.id > y.id ? -1 : 0) : x.at < y.at ? 1 : -1));
}

/** Issue lisible d'un envoi : « envoyé », « échec : <cause> », ou issue inconnue (le message a pu être remis). */
export function sendOutcomeLabel(s: Pick<MeetingSend, 'outcome' | 'error'>): string {
  if (s.outcome === 'sent') return 'envoyé';
  if ((s.error ?? '').startsWith(OUTCOME_UNKNOWN)) return `issue inconnue (le message a pu être remis) : ${s.error}`;
  return `échec : ${s.error ?? 'cause non gardée'}`;
}
