/**
 * Effacement définitif (D-655) : les réponses gardées sur ce poste suivent leur projet et leurs éléments. Une réponse recopie des titres
 * et des textes ; elle est effacée avec ce qu'elle cite. Appelé dans la transaction de l'effacement, avant celui des éléments.
 */
import { foldText } from '../../../core/domain/text';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { emptyAnswer } from './answers';

interface Kept {
  id: string;
  scope_project_id: string | null;
  question: string;
  answer: string;
  sources: string;
}

const plain = (text: string): string => foldText(text).replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
/** Sans la ponctuation du début et de la fin : un nom se cherche depuis son premier mot. */
const bare = (name: string): string => plain(name).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
const WORD = /[\p{L}\p{N}]+/gu;

/** Vrai si `text` nomme l'un des `names` en entier (« A-1 » n'est pas dans « A-12 »). Le texte est lu une fois, quel que soit leur nombre. */
function namer(names: readonly string[]): (text: string) => boolean {
  const byFirst = new Map<string, Set<string>>();
  for (const name of names.map(bare)) {
    const first = name.match(WORD)?.[0];
    if (first !== undefined) byFirst.set(first, (byFirst.get(first) ?? new Set()).add(name));
  }
  return (text) => {
    const t = plain(text);
    for (const word of t.matchAll(WORD)) {
      for (const name of byFirst.get(word[0]) ?? []) if (t.startsWith(name, word.index) && !/^[\p{L}\p{N}]/u.test(t.slice(word.index + name.length, word.index + name.length + 2))) return true;
    }
    return false;
  };
}

const sourcesOf = (row: Kept): { itemId?: unknown; projectId?: unknown }[] => {
  const list = parseJson<{ sources?: unknown }>(row.sources, {}).sources;
  return Array.isArray(list) ? list.filter((s): s is object => typeof s === 'object' && s !== null) : [];
};

const kept = (session: WorkspaceSession, projectId: string): Kept[] =>
  session.db.all<Kept>(
    'SELECT id, scope_project_id, question, answer, sources FROM provider_answers WHERE deleted_at IS NULL AND (scope_project_id = ? OR scope_project_id IS NULL)',
    projectId,
  );

/** Éléments effacés : vide chaque réponse de leur projet, ou de tous les projets, qui en cite un ou écrit son titre ou sa référence. */
export function purgeItemAnswers(session: WorkspaceSession, projectId: string, itemIds: readonly string[]): number {
  if (itemIds.length === 0) return 0;
  const rows = kept(session, projectId);
  if (rows.length === 0) return 0;
  const gone = new Set(itemIds);
  const items = itemIds.flatMap((id) => session.db.get<{ ref: string; title: string }>('SELECT ref, title FROM items WHERE id = ?', id) ?? []);
  // Un titre d'un seul mot (« Budget ») est aussi un mot courant : seule une source citée ou la référence compte alors.
  const byTitle = namer(items.map((i) => i.title).filter((title) => bare(title).includes(' ')));
  // Une référence n'est unique que dans son projet : elle ne vaut pas pour une réponse sur tous les projets.
  const byRef = namer(items.map((i) => i.ref));
  let n = 0;
  for (const row of rows) {
    const text = `${row.question}\n${row.answer}`;
    if (!sourcesOf(row).some((s) => gone.has(String(s.itemId))) && !byTitle(text) && !(row.scope_project_id !== null && byRef(text))) continue;
    n += emptyAnswer(session, row.id);
  }
  return n;
}

/** Projet effacé : retire ses réponses, et vide celles sur tous les projets qui le citent ou écrivent son nom. */
export function purgeProjectAnswers(session: WorkspaceSession, projectId: string): number {
  const name = session.db.get<{ name: string }>('SELECT name FROM projects WHERE id = ?', projectId)?.name;
  const named = namer(name ? [name] : []);
  let n = 0;
  for (const row of kept(session, projectId)) {
    if (row.scope_project_id !== null) continue;
    if (sourcesOf(row).some((s) => s.projectId === projectId) || named(`${row.question}\n${row.answer}`)) n += emptyAnswer(session, row.id);
  }
  return n + Number(session.db.run('DELETE FROM provider_answers WHERE scope_project_id = ?', projectId).changes);
}
