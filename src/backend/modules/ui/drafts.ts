/**
 * Brouillons d'un document (page Word, présentation, classeur, tableau blanc, schéma), d'une méthode du Studio, d'un commentaire (D-1030), d'un
 * formulaire, d'un sondage, d'une analyse ou d'un modèle (D-1401), gardés pendant l'écriture : un arrêt brutal ne perd que les dernières
 * secondes. Table propre au poste, dans la base chiffrée : ni Journal, ni réplication, ni fichier du projet, ni export, comme
 * `ui_unsaved_copies`. Rien n'est écrit dans le document : la personne reprend ou supprime.
 *
 * Une copie par écriture en cours (`id`) : une écriture nouvelle ne remplace jamais une copie qui attend encore sa réponse. Son contenu
 * n'est rendu qu'à la personne qui l'a écrite ; le service ne le lit pas, l'enregistrement du document le juge.
 */
import { newFormProject, newFormSubject, type DraftKind, type UiResults, type WaitingDraft } from '../../../core/contracts/api/ui';
import { PosError } from '../../../core/contracts/errors';
import { projectWriteRefusal } from '../../../core/domain/project-trash';
import { newId } from '../../../core/domain/ids';
import type { WorkspaceSession } from '../../workspace/session';

/** Copies gardées par document (méthode, fil de commentaires) et par personne ; au-delà, la plus ancienne part. */
const KEPT_PER_SUBJECT = 5;

const gone = () => new PosError('NOT_FOUND', 'Ce brouillon n’attend plus : il a déjà été repris ou supprimé.');

interface Subject {
  kind: DraftKind;
  subjectId: string;
}

/** Objets tenus chacun dans sa table (D-1401) : colonne qui les retire, et ce que l'écran en dit. */
interface Held {
  table: string;
  gone: string;
  hasProject: boolean;
  /** Sorte de l'objet, dite avant son titre. */
  ref: string;
  refusal: string;
}
const HELD: Partial<Record<DraftKind, Held>> = {
  form: { table: 'form_defs', gone: 'removed_at', hasProject: true, ref: 'Formulaire', refusal: 'Ce formulaire a été supprimé.' },
  survey: { table: 'survey_defs', gone: 'deleted_at', hasProject: true, ref: 'Sondage', refusal: 'Ce sondage a été supprimé.' },
  analysis: { table: 'analyses', gone: 'archived_at', hasProject: true, ref: 'Analyse', refusal: 'Cette analyse est archivée.' },
  'project-template': { table: 'project_templates', gone: 'archived_at', hasProject: false, ref: 'Modèle de projet', refusal: 'Ce modèle est archivé.' },
  'work-template': { table: 'work_templates', gone: 'archived_at', hasProject: false, ref: 'Modèle', refusal: 'Ce modèle est archivé.' },
};
const heldKinds = Object.entries(HELD) as [DraftKind, Held][];
const NEW_FORM_TITLE = 'Nouveau formulaire';

function writableProject(s: WorkspaceSession, projectId: string | null): string | null {
  const refusal = projectId === null ? null : projectWriteRefusal(s.projects.get(projectId));
  if (refusal) throw new PosError('FORBIDDEN', refusal);
  return projectId;
}

/** Projet de ce qui s'écrit (`null` : une méthode ou un modèle), ou le refus d'écrire. */
function projectOf(s: WorkspaceSession, p: Subject): string | null {
  if (p.kind === 'method') {
    const cut = p.subjectId.lastIndexOf('@');
    const m = s.db.get<{ status: string }>('SELECT status FROM method_versions WHERE method_key = ? AND version = ?', p.subjectId.slice(0, cut), p.subjectId.slice(cut + 1));
    if (m?.status !== 'draft') throw new PosError('FORBIDDEN', 'Cette version de la méthode n’est plus un brouillon.');
    return null;
  }
  if (p.kind === 'template') {
    const t = s.db.get<{ archived_at: string | null }>('SELECT t.archived_at FROM document_template_versions v JOIN document_templates t ON t.id = v.template_id WHERE v.id = ?', p.subjectId);
    if (!t || t.archived_at) throw new PosError('FORBIDDEN', t ? 'Ce modèle est archivé.' : 'Ce modèle a été supprimé.');
    return null;
  }
  if (p.kind === 'message') {
    const m = s.db.get<{ archived_at: string | null }>('SELECT archived_at FROM message_templates WHERE id = ?', p.subjectId);
    if (!m || m.archived_at) throw new PosError('FORBIDDEN', m ? 'Ce modèle de message est archivé.' : 'Ce modèle de message a été supprimé.');
    return null;
  }
  if (p.kind === 'diagram') {
    const m = s.db.get<{ archived_at: string | null }>('SELECT archived_at FROM diagram_templates WHERE id = ?', p.subjectId);
    if (!m || m.archived_at) throw new PosError('FORBIDDEN', m ? 'Ce modèle de schéma est archivé.' : 'Ce modèle de schéma a été supprimé.');
    return null;
  }
  const held = HELD[p.kind];
  if (held) {
    const newForm = p.kind === 'form' ? newFormProject(p.subjectId) : undefined;
    if (newForm !== undefined) return writableProject(s, newForm);
    const row = s.db.get<{ project_id: string | null }>(`SELECT ${held.hasProject ? 'project_id' : 'NULL AS project_id'} FROM ${held.table} WHERE id = ? AND ${held.gone} IS NULL`, p.subjectId);
    if (!row) throw new PosError('FORBIDDEN', held.refusal);
    return writableProject(s, row.project_id);
  }
  const item = s.items.get(p.subjectId);
  const refusal = item.deletedAt ? (p.kind === 'comment' ? 'Cet élément a été supprimé.' : 'Ce document a été supprimé.') : projectWriteRefusal(s.projects.get(item.projectId));
  if (refusal) throw new PosError('FORBIDDEN', refusal);
  return item.projectId;
}

export function keepDraft(s: WorkspaceSession, p: Subject & { id?: string | undefined; baseVersion: number; content: string; open: boolean }): UiResults['ui.keepDraft'] {
  return s.tx(() => {
    const projectId = projectOf(s, p);
    const id = p.id ?? newId();
    const now = s.now();
    const known = s.db.get<{ kept_by: string; kind: string; subject_id: string }>('SELECT kept_by, kind, subject_id FROM ui_drafts WHERE id = ?', id);
    if (known && (known.kept_by !== s.actor.id || known.kind !== p.kind || known.subject_id !== p.subjectId)) throw new PosError('FORBIDDEN', 'Ce brouillon appartient à une autre écriture : rien n’a été changé.');
    s.db.run(
      `INSERT INTO ui_drafts (id, kind, subject_id, project_id, kept_by, kept_by_name, base_version, content, open, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET base_version = excluded.base_version, content = excluded.content, open = excluded.open, updated_at = excluded.updated_at`,
      id,
      p.kind,
      p.subjectId,
      projectId,
      s.actor.id,
      s.actor.name,
      p.baseVersion,
      p.content,
      p.open ? 1 : 0,
      now,
    );
    s.db.run(
      'DELETE FROM ui_drafts WHERE subject_id = ? AND kind = ? AND kept_by = ? AND id NOT IN (SELECT id FROM ui_drafts WHERE subject_id = ? AND kind = ? AND kept_by = ? ORDER BY updated_at DESC, rowid DESC LIMIT ?)',
      p.subjectId,
      p.kind,
      s.actor.id,
      p.subjectId,
      p.kind,
      s.actor.id,
      KEPT_PER_SUBJECT,
    );
    return { id, at: now };
  });
}

/** Alias de la table d'une sorte, dans la requête de `waitingDrafts`. */
const alias = (kind: DraftKind): string => `h_${kind.replace('-', '_')}`;
const HELD_JOINS = heldKinds.map(([kind, h]) => `LEFT JOIN ${h.table} ${alias(kind)} ON d.kind = '${kind}' AND ${alias(kind)}.id = d.subject_id AND ${alias(kind)}.${h.gone} IS NULL`).join('\n       ');
const HELD_REF = heldKinds.map(([kind, h]) => `WHEN ${alias(kind)}.id IS NOT NULL THEN '${h.ref}'`).join(' ');
const HELD_TITLE = heldKinds.map(([kind]) => `${alias(kind)}.title`).join(', ');
const HELD_FOUND = heldKinds.map(([kind]) => `${alias(kind)}.id IS NOT NULL`).join(' OR ');
const IS_NEW_FORM = `(d.kind = 'form' AND d.subject_id = '${newFormSubject(null)}' || COALESCE(d.project_id, ''))`;

/**
 * Brouillons de cette personne : ceux d'un document ou d'une méthode, ou (sans `of`) ceux qu'un arrêt a coupés. Jamais leur contenu. Un commentaire
 * dont l'élément a été supprimé depuis reste annoncé (`gone`, V-13) : son texte n'est nulle part ailleurs.
 */
export function waitingDrafts(s: WorkspaceSession, of: Subject | undefined): WaitingDraft[] {
  return s.db
    .all<{ id: string; kind: DraftKind; subject_id: string; project_id: string | null; ref: string; title: string; base_version: number; open: number; updated_at: string; gone: number }>(
      `SELECT d.id, d.kind, d.subject_id, d.project_id, i.deleted_at IS NOT NULL AS gone, COALESCE(i.ref, m.version, 'v' || v.version, CASE WHEN g.id IS NOT NULL THEN 'Message' WHEN h.id IS NOT NULL THEN 'Schéma' ${HELD_REF} ELSE '' END) AS ref, COALESCE(i.title, m.name, t.name, g.title, h.title, ${HELD_TITLE}, '${NEW_FORM_TITLE}') AS title, d.base_version, d.open, d.updated_at
       FROM ui_drafts d
       LEFT JOIN items i ON d.kind IN ('document', 'comment') AND i.id = d.subject_id AND (i.deleted_at IS NULL OR d.kind = 'comment')
       LEFT JOIN method_versions m ON d.kind = 'method' AND m.method_key || '@' || m.version = d.subject_id AND m.status = 'draft'
       LEFT JOIN document_template_versions v ON d.kind = 'template' AND v.id = d.subject_id
       LEFT JOIN document_templates t ON t.id = v.template_id AND t.archived_at IS NULL
       LEFT JOIN message_templates g ON d.kind = 'message' AND g.id = d.subject_id AND g.archived_at IS NULL
       LEFT JOIN diagram_templates h ON d.kind = 'diagram' AND h.id = d.subject_id AND h.archived_at IS NULL
       ${HELD_JOINS}
       WHERE d.kept_by = ? AND (i.id IS NOT NULL OR m.method_key IS NOT NULL OR t.id IS NOT NULL OR g.id IS NOT NULL OR h.id IS NOT NULL OR ${HELD_FOUND} OR ${IS_NEW_FORM}) AND ${of ? 'd.kind = ? AND d.subject_id = ? AND i.deleted_at IS NULL' : 'd.open = 1'}
       ORDER BY d.updated_at DESC, d.rowid DESC`,
      ...[s.actor.id, ...(of ? [of.kind, of.subjectId] : [])],
    )
    .map((r) => ({ id: r.id, kind: r.kind, subjectId: r.subject_id, projectId: r.project_id, ref: r.ref, title: r.title, baseVersion: Number(r.base_version), interrupted: r.open === 1, at: r.updated_at, ...(r.gone ? { gone: true as const } : {}) }));
}

export function readDraft(s: WorkspaceSession, id: string): UiResults['ui.readDraft'] {
  const row = s.db.get<{ kind: DraftKind; subject_id: string; base_version: number; content: string }>('SELECT kind, subject_id, base_version, content FROM ui_drafts WHERE id = ? AND kept_by = ?', id, s.actor.id);
  if (!row) throw gone();
  return { id, kind: row.kind, subjectId: row.subject_id, baseVersion: Number(row.base_version), content: row.content };
}

/** Sans effet si elle n'existe plus, ou si elle est à une autre personne. */
export function discardDraft(s: WorkspaceSession, id: string): null {
  s.tx(() => s.db.run('DELETE FROM ui_drafts WHERE id = ? AND kept_by = ?', id, s.actor.id));
  return null;
}
