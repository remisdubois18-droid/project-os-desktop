/**
 * Boîte du projet, suites (D-588) : dossiers, pièces jointes reprises comme documents, invitation en cours et réponses des
 * invités. Tout vient d'un geste de la personne ; la boîte n'est jamais modifiée (`mail/read.ts`).
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { guestReplies, invitedState } from '../../../../core/connectors/mail/invited';
import type { MailFile, MailInvitation, MailReplies } from '../../../../core/contracts/api/connectors-canaux';
import type { MailAccount } from '../../../../core/contracts/api/connectors';
import type { DocumentDetail } from '../../../../core/contracts/api/documents';
import { PosError } from '../../../../core/contracts/errors';
import { removeWorkDirectory } from '../../../util/files';
import { sha256 } from '../../../util/hash';
import { temporaryFolder } from '../../../util/private-dir';
import { INTERNET_ZONE, writeZoneMark } from '../../../util/zone-mark';
import type { WorkspaceSession } from '../../../workspace/session';
import type { MailService } from '../mail-service';
import { imapFolders, imapPart, imapParts, imapReplies, type MailFolder } from './read';

export interface InboxPorts {
  /** Import d'un fichier comme document du projet (`documents.importFile`) : ses contrôles valent ici. */
  importDocument(p: { projectId: string; typeKey: string; sourcePath: string; title: string }): Promise<DocumentDetail>;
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
