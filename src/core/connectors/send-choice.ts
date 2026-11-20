/**
 * Envoi par courriel depuis un onglet (chantier BAO-9, étape 1 ; UC-39, UC-25) : voies d'envoi disponibles, blocages
 * avant l'aperçu et libellés. Fonctions pures, pour la boîte d'envoi commune (`renderer/components/send-by-mail/`).
 *
 * Deux voies, toutes deux **existantes** (aucune voie nouvelle) : la messagerie du projet (SMTP, `connectors.mailPreviewSend`
 * puis `connectors.mailSend`) et le compte Outlook de la personne (Microsoft 365, `connectors.m365MailPreview` puis
 * `connectors.m365MailSend`). Rien n'est envoyé sans l'aperçu exact rendu par le serveur et l'accord de la personne.
 */
import type { M365Account, M365_MINUTES_FORMATS, MailAccount } from '../contracts/api/connectors';

export type SendRouteKind = 'smtp' | 'outlook';

/** Une voie proposée : un compte utilisable, avec son libellé pour la personne. */
export interface SendRoute {
  kind: SendRouteKind;
  accountId: string;
  label: string;
}

/** Phrase montrée quand aucune voie n'est proposée (aucun compte relié, ou aucun droit d'envoi). */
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
  return accounts.filter((a) => a.projectId === projectId && a.archivedAt === null && a.smtp !== null && a.hasSecret);
}

/** Comptes Outlook utilisables : ceux du compte actif, connectés, ouverts au courriel (même filtre que le panneau « Outlook »). */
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
 * Adresses saisies, séparées par des virgules, des points-virgules ou des retours à la ligne.
 * Provisoire (demande D2 de BAO-9) : même règle que `splitAddresses` de `features/connectors/microsoft/shared.ts`, que
 * la boîte commune ne peut pas importer (isolement des modules d'interface) ; la coordination remplacera ce corps par
 * l'aide commune déplacée dans `core/connectors/`.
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
export const MINUTES_FORMAT_LABELS: Record<MinutesFormat, string> = { docx: 'Document Word (.docx)', html: 'Page web (.html)' };
export const MINUTES_FORMAT_NAMES: Record<MinutesFormat, string> = { docx: 'document Word', html: 'page web' };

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
  const raw = /^Subject: (.*)$/m.exec(head)?.[1]?.replace(/\r$/, '') ?? null;
  const encoded = raw === null ? null : /^=\?UTF-8\?B\?([A-Za-z0-9+/=]*)\?=$/i.exec(raw);
  const subject = raw === null ? null : encoded ? decodeBase64Utf8(encoded[1]!) : raw;
  const part = /(?:^|\r\n)Content-Type: text\/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n(?:X-Mailer: [^\r\n]*\r\n)?\r\n([A-Za-z0-9+/=\r\n]*?)(?:\r\n)?(?:--|$)/.exec(message);
  const text = part ? decodeBase64Utf8(part[1]!) : null;
  return { subject, body: text === null ? null : text.replace(/\r\n/g, '\n') };
}
