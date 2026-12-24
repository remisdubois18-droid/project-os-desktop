/**
 * Qui a mis un fichier dans un projet (D-538). Un ordinateur ne dépose pour l'équipe que les fichiers mis dans le projet par quelqu'un qui les
 * avait : ici, ou ailleurs mais alors reçus et contrôlés en entier. Sinon, citer l'empreinte d'un fichier privé suffirait à le faire sortir.
 *
 * Le doute se note au moment où une ligne venue de l'équipe est écrite, dans la même transaction : ni un partage repris, ni un ménage du
 * registre, ni un changement d'équipe ne l'efface. Seule l'arrivée du fichier lui-même le lève.
 */
import type { Db } from '../../../db/sqlite';
import { DOCUMENT_USES } from '../../../workspace/document-contents';
import type { Row } from '../changes/catalog';

/** Tables dont chaque ligne cite un fichier par son empreinte. */
const CITING = new Set(['document_versions', 'document_template_versions', 'card_files', 'meeting_attachments']);
const IMPORTS = new Set(['documents.imported', 'documents.version_imported']);
/** Un modèle publié n'est d'aucun projet. */
const placeOf = (project: unknown): string => (typeof project === 'string' ? project : '');

/**
 * Une ligne de l'équipe vient d'être écrite dans la base : tout fichier qu'elle y fait citer, s'il n'est pas déjà du projet, est à prouver. Ce qui
 * compte est ce que la base a retenu, pas ce que la ligne paraît dire : les déclencheurs de `stored_contents` lisent l'événement d'un import, et
 * une version remise y retrouve son fichier d'origine.
 */
export function doubtReceived(db: Db, table: string, row: Row): void {
  const isImport = table === 'events' && IMPORTS.has(String(row.action));
  if (!CITING.has(table) && !isImport) return;
  const owner = isImport ? db.get<{ id: unknown }>("SELECT json_extract(data, '$.original.versionId') AS id FROM events WHERE id = ?", row.id as string)?.id : row.id;
  if (typeof owner !== 'string') return;
  const project = (isImport ? db.get<{ id: string }>('SELECT project_id AS id FROM document_versions WHERE id = ?', owner)?.id : undefined) ?? row.project_id;
  const contents = db.all<{ sha256: string }>('SELECT sha256 FROM stored_contents WHERE use = ? AND owner_id = ?', DOCUMENT_USES.original, owner).map((c) => ({ content: c.sha256, source: 'original' }));
  if (typeof row.sha256 === 'string') contents.push({ content: row.sha256, source: table });
  for (const { content, source } of contents) {
    if (!isKnown(db, project, content)) db.run('INSERT OR IGNORE INTO team_files_doubted (of_project, content, source, owner) VALUES (?, ?, ?, ?)', placeOf(project), content, source, owner);
  }
}

/** Mis dans ce projet par qui l'avait. */
export const isKnown = (db: Db, project: unknown, content: string): boolean => db.get('SELECT 1 AS x FROM team_files_known WHERE of_project = ? AND content = ?', placeOf(project), content) !== undefined;

/** Reçu en entier et contrôlé. */
export function noteKnown(db: Db, project: string | null, content: string): void {
  db.run('INSERT OR IGNORE INTO team_files_known (of_project, content) VALUES (?, ?)', placeOf(project), content);
  db.run('DELETE FROM team_files_doubted WHERE of_project = ? AND content = ?', placeOf(project), content);
}

/** Projet, ligne et empreinte de tout ce que citent les projets partagés, et les modèles publiés : un brouillon n'est qu'à son auteur. */
const CITED = `
  SELECT project_id AS place, id AS owner, sha256 AS content FROM document_versions
  UNION ALL SELECT v.project_id, v.id, c.sha256 FROM stored_contents c JOIN document_versions v ON v.id = c.owner_id WHERE c.use = '${DOCUMENT_USES.original}'
  UNION ALL SELECT project_id, id, sha256 FROM card_files
  UNION ALL SELECT project_id, id, sha256 FROM meeting_attachments
  UNION ALL SELECT '', id, sha256 FROM document_template_versions WHERE status = 'published'`;

/**
 * Note les fichiers mis ici dans un projet partagé : aucune ligne de l'équipe, encore douteuse, ne les y a cités. Une seule suffit à les retenir, même
 * retirée ou changée depuis : joindre soi-même le document piégé d'un collègue ne doit pas faire sortir le fichier privé qu'il désigne. À appeler avant que les lignes d'ici ne
 * quittent la base, même pour y revenir.
 */
export function noteOurs(db: Db): void {
  const ours = db.all<{ place: string; content: string }>(`
    WITH cited AS (${CITED})
    SELECT DISTINCT place, content FROM cited WHERE (place = '' OR place IN (SELECT of_project FROM team_scopes))
      AND (place, content) NOT IN (SELECT of_project, content FROM team_files_known) AND (place, content) NOT IN (SELECT of_project, content FROM team_files_doubted)`);
  for (const { place, content } of ours) db.run('INSERT INTO team_files_known (of_project, content) VALUES (?, ?)', place, content);
}

/** Plus rien ne les cite : leur empreinte ne reste pas. `files` : ce que cite encore chaque projet suivi. */
export function forgetUncited(db: Db, files: ReadonlyMap<string | null, ReadonlySet<string>>, cited: ReadonlySet<string>): { any: boolean; run(): void } {
  const at = new Map([...files].map(([project, contents]) => [placeOf(project), contents]));
  // Des saisies d'ici attendent de revenir : leurs fichiers restent connus.
  const isAside = (content: string): boolean => db.get('SELECT 1 AS x FROM team_unsent WHERE instr(op, ?) > 0 LIMIT 1', content) !== undefined;
  const known = db.all<{ of_project: string; content: string }>('SELECT of_project, content FROM team_files_known').filter((k) => at.get(k.of_project)?.has(k.content) === false && !isAside(k.content));
  const doubted = db.all<{ content: string }>('SELECT DISTINCT content FROM team_files_doubted').filter((d) => !cited.has(d.content));
  return {
    any: known.length + doubted.length > 0,
    run: () => {
      for (const k of known) db.run('DELETE FROM team_files_known WHERE of_project = ? AND content = ?', k.of_project, k.content);
      for (const d of doubted) db.run('DELETE FROM team_files_doubted WHERE content = ?', d.content);
    },
  };
}
