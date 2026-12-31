/**
 * Boîte du projet, suites (D-588) : dossiers, pièces jointes reprises comme documents, invitation en cours et réponses des
 * invités. Tout vient d'un geste de la personne ; la boîte n'est jamais modifiée (`mail/read.ts`).
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { guestReplies, invitedState } from '../../../../core/connectors/mail/invited';
import type { MailFile, MailInvitation, MailReplies } from '../../../../core/contracts/api/connectors-canaux';
import type { MailAccount, MailListing } from '../../../../core/contracts/api/connectors';
import type { DocumentDetail } from '../../../../core/contracts/api/documents';
import { PosError } from '../../../../core/contracts/errors';
import { removeWorkDirectory } from '../../../util/files';
import { sha256 } from '../../../util/hash';
import { temporaryFolder } from '../../../util/private-dir';
import { INTERNET_ZONE, writeZoneMark } from '../../../util/zone-mark';
import type { WorkspaceSession } from '../../../workspace/session';
import type { MailService } from '../mail-service';
import { imapFolders, imapNews, imapPart, imapParts, imapReplies, type MailFolder } from './read';

export interface InboxPorts {
  /** Import d'un fichier comme document du projet (`documents.importFile`) : ses contrôles valent ici. */
  importDocument(p: { projectId: string; typeKey: string; sourcePath: string; title: string }): Promise<DocumentDetail>;
}

/** Boîte d'une marque, en empreinte : ni le nom du dossier ni l'objet d'un message ne sont gardés. */
const boxTag = (mailbox: string, uidValidity: string): string => sha256(new TextEncoder().encode(`${uidValidity}\n${mailbox}`)).slice(0, 12);

/** Dernier message vu dans cette boîte ; `0` : elle était vide ; `null` : les marques parlent d'une autre boîte, recréée ou changée. */
function lastSeen(seen: readonly string[], tag: string): number | null {
  if (seen.length === 0) return 0;
  const uids = seen.filter((m) => m.startsWith(`${tag}/`)).map((m) => Number(m.slice(tag.length + 1)));
  return uids.length ? Math.max(...uids) : null;
}

/** Marque de la liste que la personne vient de lire : tout ce qui précède son dernier message est vu. */
export function listingMarks(list: MailListing): string[] {
  const uids = list.messages.map((m) => /^(\d+)\/(\d+)/.exec(m.key)).filter((m) => m !== null);
  if (uids.length === 0) return [];
  const last = Math.max(...uids.map((m) => Number(m[2])));
  return [`${boxTag(list.mailbox, uids[0]![1]!)}/${last}`];
}

export class MailInbox {
  constructor(
    private readonly s: WorkspaceSession,
    private readonly mail: MailService,
    private readonly ports: InboxPorts,
  ) {}

  folders(id: string): Promise<MailFolder[]> {
    return this.mail.reading(id, ({ imap, auth }) => imapFolders(imap, auth));
  }

  /**
   * Relevé d'une boîte surveillée (D-1399). `seen` : marques déjà vues, `null` la première fois. Rend les marques d'après : la première est
   * le dernier message déjà vu, les suivantes sont les nouveaux, non lus.
   */
  news(id: string, seen: readonly string[] | null): Promise<string[]> {
    return this.mail.reading(id, async ({ imap, auth }) => {
      const n = await imapNews(imap, auth, imap.mailbox, (validity) => (seen === null ? null : lastSeen(seen, boxTag(imap.mailbox, validity))));
      const tag = boxTag(imap.mailbox, n.uidValidity);
      const from = seen === null ? null : lastSeen(seen, tag);
      return [`${tag}/${from ?? n.last}`, ...n.uids.map((u) => `${tag}/${u}`)];
    });
  }

  setFolder(p: { id: string; rev: number; mailbox: string }): Promise<MailAccount> {
    return this.mail.setFolder(p);
  }

  /** Documents déjà créés avec les pièces de ce message, et toujours dans le projet. */
  private taken(accountId: string, key: string): Map<string, string> {
    const out = new Map<string, string>();
    for (const x of this.s.db.all<{ part: string; document_id: string }>('SELECT part, document_id FROM connector_mail_files WHERE account_id = ? AND message_key = ? ORDER BY at', accountId, key)) {
      try {
        if (!this.s.items.get(x.document_id).deletedAt) out.set(x.part, x.document_id);
      } catch (e) {
        if (!PosError.is(e) || e.code !== 'NOT_FOUND') throw e;
      }
    }
    return out;
  }

  async files(p: { id: string; key: string }): Promise<MailFile[]> {
    const parts = await this.mail.reading(p.id, ({ imap, auth, refOf }) => imapParts(imap, auth, refOf(p.key)));
    const taken = this.taken(p.id, p.key);
    return parts.map((x) => ({ part: x.part, fileName: x.fileName, contentType: x.contentType, size: x.size, refusal: x.refusal, documentId: taken.get(x.part) ?? null }));
  }

  async importFile(p: { id: string; key: string; part: string; typeKey: string; title: string }): Promise<{ documentId: string; ref: string }> {
    const project = this.s.projects.get(this.mail.projectOf(p.id));
    this.s.projects.assertWritable(project);
    const already = () => {
      if (this.taken(p.id, p.key).has(p.part)) throw new PosError('CONFLICT', 'Cette pièce est déjà dans les documents du projet. Rien n’a été ajouté.');
    };
    already();
    const { part, content } = await this.mail.reading(p.id, ({ imap, auth, refOf }) => imapPart(imap, auth, refOf(p.key), p.part));
    // Un second clic pendant le téléchargement ne crée pas deux documents.
    already();
    const dir = temporaryFolder('pos-mail-piece-');
    try {
      const path = join(dir, part.fileName);
      writeFileSync(path, content, { flag: 'wx', mode: 0o600 });
      // Fichier reçu de l'extérieur (D-377) : marqué avant l'import, qui relève la marque et la garde avec le document.
      writeZoneMark(path, INTERNET_ZONE);
      const d = await this.ports.importDocument({ projectId: project.id, typeKey: p.typeKey, sourcePath: path, title: p.title });
      this.s.tx(() => {
        this.s.db.run('INSERT INTO connector_mail_files (account_id, message_key, part, document_id, sha256, at, by_name) VALUES (?, ?, ?, ?, ?, ?, ?)', p.id, p.key, p.part, d.item.id, sha256(content), this.s.now(), this.s.actor.name);
        this.mail.note(p.id, 'file_imported', `Pièce « ${part.fileName} » d’un message reçu, reprise comme document ${d.item.ref} (boîte non modifiée)`, { documentId: d.item.id });
      });
      return { documentId: d.item.id, ref: d.item.ref };
    } finally {
      // L'antivirus peut encore lire la pièce : un dossier qui résiste ne change pas la réponse, le lancement suivant le retire.
      await removeWorkDirectory(dir);
    }
  }

  invitation(p: { id: string; meetingId: string }): MailInvitation {
    const h = this.mail.invitationHistory(p.id, p.meetingId);
    const state = invitedState(h.traces);
    return { ...state, mailbox: h.mailbox, subject: h.last?.subject ?? null, sentAt: h.last?.at ?? null };
  }

  async replies(p: { id: string; meetingId: string }): Promise<MailReplies> {
    const h = this.mail.invitationHistory(p.id, p.meetingId);
    const { invited } = invitedState(h.traces);
    if (!h.last || invited.length === 0) throw new PosError('VALIDATION', 'Aucune invitation en cours pour cette réunion par cette messagerie : il n’y a pas de réponse à lire.');
    // Un jour de marge : la recherche IMAP par date ne connaît ni l'heure ni le fuseau.
    const since = new Date(Date.parse(h.traces[0]!.at) - 86_400_000);
    return this.mail.reading(p.id, async ({ imap, auth }) => {
      const read = await imapReplies(imap, auth, imap.mailbox, since);
      return { readAt: this.s.now(), mailbox: imap.mailbox, replies: guestReplies({ uid: h.uid, sequence: h.last!.sequence, invited, mails: read.mails }), truncated: read.truncated };
    });
  }
}
