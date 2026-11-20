/**
 * Service du module « mailsend » (BAO-9, relance D-264/D-265, R-2) : phrase d'envoi du compte rendu réglée par l'espace et
 * par le projet. Une ligne par niveau, à identifiant **stable** : la ligne d'un projet porte l'identifiant du projet, celle
 * de l'espace un identifiant fixe. Deux postes qui règlent le même niveau écrivent donc la même ligne : la règle de
 * révision commune (`rev`) départage, sans ligne en double. `body` nul : rien de réglé (la révision continue).
 *
 * Les droits sont ceux du catalogue (contrôlés avant le service ; un refus ne lit rien). Le service vérifie la règle de la
 * phrase (`minutesPhraseProblem`, la même qu'à l'écran), la règle d'écriture du projet (`assertWritable`) et la révision.
 * Chaque écriture est atomique et tracée (`updated`, changement de la clé `body` : rejeu `update('body')`).
 */
import type { MailPhraseLevel, MailPhrases } from '../../../core/contracts/api/mailsend';
import { PosError } from '../../../core/contracts/errors';
import { minutesPhraseProblem } from '../../../core/connectors/send-choice';
import type { WorkspaceSession } from '../../workspace/session';

interface Row {
  id: string;
  project_id: string | null;
  body: string | null;
  updated_at: string;
  updated_by: string;
  rev: number;
}

/** Identifiant fixe de la ligne de l'espace (forme d'un identifiant de l'application). */
export const WORKSPACE_PHRASE_ID = '00000000-0000-4000-8000-00000000b009';
export const PHRASE_ENTITY = 'mailsend_phrase';

const NOTHING: MailPhraseLevel = { body: null, rev: 0, updatedAt: null, updatedBy: null };
const toLevel = (r: Row | undefined): MailPhraseLevel => (r ? { body: r.body, rev: r.rev, updatedAt: r.updated_at, updatedBy: r.updated_by } : NOTHING);

export class MailsendService {
  constructor(private readonly s: WorkspaceSession) {}

  private row(projectId: string | null): Row | undefined {
    return projectId === null
      ? this.s.db.get<Row>('SELECT * FROM mailsend_phrases WHERE project_id IS NULL')
      : this.s.db.get<Row>('SELECT * FROM mailsend_phrases WHERE project_id = ?', projectId);
  }

  phrase(projectId?: string): MailPhrases {
    if (projectId !== undefined) this.s.projects.get(projectId);
    return { project: projectId === undefined ? null : toLevel(this.row(projectId)), workspace: toLevel(this.row(null)) };
  }

  setProjectPhrase(projectId: string, body: string | null, rev: number): MailPhrases {
    return this.s.tx(() => {
      this.s.projects.assertWritable(this.s.projects.get(projectId));
      this.write(projectId, body, rev);
      return this.phrase(projectId);
    });
  }

  setWorkspacePhrase(body: string | null, rev: number): MailPhrases {
    return this.s.tx(() => {
      this.write(null, body, rev);
      return this.phrase();
    });
  }

  private write(projectId: string | null, body: string | null, rev: number): void {
    if (body !== null) {
      const problem = minutesPhraseProblem(body);
      if (problem) throw new PosError('VALIDATION', problem);
    }
    const before = this.row(projectId);
    const current = before?.rev ?? 0;
    if (rev !== current) {
      throw new PosError('CONFLICT', 'La phrase d’envoi a été modifiée entre-temps : rechargez-la avant de l’enregistrer.', { currentRev: current });
    }
    const was = before?.body ?? null;
    if (was === body) return;
    const now = this.s.now();
    const author = this.s.actor.name;
    const id = projectId ?? WORKSPACE_PHRASE_ID;
    if (before) {
      this.s.db.run('UPDATE mailsend_phrases SET body = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', body, now, author, id);
    } else {
      this.s.db.run('INSERT INTO mailsend_phrases (id, project_id, body, updated_at, updated_by, rev) VALUES (?, ?, ?, ?, ?, 1)', id, projectId, body, now, author);
    }
    const level = projectId === null ? 'de l’espace' : 'du projet';
    this.s.record({
      projectId,
      entityKind: PHRASE_ENTITY,
      entityId: id,
      action: 'updated',
      changes: [{ field: 'body', before: was, after: body }],
      data: {
        ref: 'Phrase d’envoi',
        summary: body === null ? `Phrase d’envoi du compte rendu ${level} retirée` : `Phrase d’envoi du compte rendu ${level} réglée`,
      },
    });
  }
}
