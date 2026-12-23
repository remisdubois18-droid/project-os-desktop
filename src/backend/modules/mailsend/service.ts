/**
 * Service du module « mailsend » (BAO-9, relance D-264/D-265, R-2) : phrase d'envoi du compte rendu réglée par l'espace et
 * par le projet. Une ligne par niveau, à identifiant **stable** : la ligne d'un projet porte l'identifiant du projet, celle
 * de l'espace un identifiant fixe. Deux postes qui règlent le même niveau écrivent donc la même ligne : la règle de
 * révision commune (`rev`) départage, sans ligne en double. `body` nul : rien de réglé (la révision continue).
 *
 * Les droits sont ceux du catalogue (contrôlés avant le service ; un refus ne lit rien). Le service vérifie la règle de la
 * phrase (`minutesPhraseProblem`, la même qu'à l'écran), la règle d'écriture du projet (`assertWritable`) et la révision.
 * Chaque écriture est atomique et tracée (`updated`, changement de la clé `body` : rejeu `update('body')`).
 *
 * Relecture de niveau 3, relance 1 : une écriture ne renvoie que ce qu'elle a écrit (texte et révision du niveau écrit,
 * m1) ; la mise à jour vise la ligne **lue** (`before.id`, qu'elle vienne de ce poste ou d'un fichier de projet dont
 * l'identifiant de ligne diffère) et une mise à jour qui ne change aucune ligne est une erreur, sans événement (m2).
 */
import type { MailPhraseLevel, MailPhrases, MailPhraseWrite } from '../../../core/contracts/api/mailsend';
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

  /** Réponse : ce qui a été écrit, rien de l'espace (m1 : l'écriture n'implique pas la lecture). */
  setProjectPhrase(projectId: string, body: string | null, rev: number): MailPhraseWrite {
    return this.s.tx(() => {
      this.s.projects.assertWritable(this.s.projects.get(projectId));
      return this.write(projectId, body, rev);
    });
  }

  /** Réponse : ce qui a été écrit, rien d'un projet. */
  setWorkspacePhrase(body: string | null, rev: number): MailPhraseWrite {
    return this.s.tx(() => this.write(null, body, rev));
  }

  private write(projectId: string | null, body: string | null, rev: number): MailPhraseWrite {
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
    if (was === body) return { body, rev: current };
    const now = this.s.now();
    const author = this.s.actor.name;
    // La ligne lue garde son identifiant ; une ligne neuve prend l'identifiant stable du niveau.
    const id = before?.id ?? projectId ?? WORKSPACE_PHRASE_ID;
    if (before) {
      const changed = this.s.db.run('UPDATE mailsend_phrases SET body = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ? AND rev = ?', body, now, author, id, current).changes;
      // Aucune ligne changée : rien n'est écrit, aucun événement, la personne recharge (m2).
      if (changed !== 1) throw new PosError('CONFLICT', 'La phrase d’envoi n’a pas pu être enregistrée : rechargez-la avant de l’enregistrer.', { currentRev: current });
    } else {
      this.s.db.run('INSERT INTO mailsend_phrases (id, project_id, body, updated_at, updated_by, rev) VALUES (?, ?, ?, ?, ?, 1)', id, projectId, body, now, author);
    }
    const level = projectId === null ? 'de l’Espace de travail' : 'du projet';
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
    return { body, rev: current + 1 };
  }
}
