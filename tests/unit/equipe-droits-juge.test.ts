/** D-535 : accepter ou refuser un lot de changements d'après le droit de son auteur. */
import { describe, expect, it } from 'vitest';
import type { TeamRow, TeamValue } from '../../src/core/contracts/team';
import { defaultListId } from '../../src/core/domain/checklist-lists';
import type { TeamProfileCells } from '../../src/core/team/profiles';
import { memberNameKey } from '../../src/core/team/names';
import { RULES } from '../../src/core/team/editions';
import { judgeLot, projectKey, refusalMessage, type LotAuthor, type ProjectRight, type RightsFacts } from '../../src/core/team/rights/judge';
import { writtenWith } from '../../src/core/team/rights/tables';

const P = 'projet-1';
const BY = 'ordinateur-1';
const HERE = projectKey({ id: P, by: BY });
const OTHER = 'projet-2';
const ME = 'membre-1';
const TYPES = new Map([
  ['task', ['action']],
  ['risk', ['risk']],
  ['cost', ['cost']],
  ['meeting', ['meeting']],
  ['misc', []],
]);
/** Éléments déjà connus : identifiant, type, projet. */
const ITEMS: Record<string, [string, string]> = { t1: ['task', P], t2: ['task', P], r1: ['risk', P], c1: ['cost', P], m1: ['meeting', P], old: ['removed', P], away: ['task', OTHER] };
const ROWS: Record<string, Record<string, TeamValue>> = {
  'card_comments/mine': { project_id: P, item_id: 't1', author_id: ME },
  'card_comments/theirs': { project_id: P, item_id: 't1', author_id: 'membre-2' },
  'card_comments/sur-r1': { project_id: P, item_id: 'r1', author_id: 'membre-2' },
  'card_comment_threads/theirs': { project_id: P, item_id: 't1' },
  'labels/l1': { project_id: P },
  'label_assignments/r1,l1': { project_id: P },
  'automation_due_occurrences/o1': { project_id: P, card: 't1', next_card: 't2' },
  'board_archived_cards/t1': { project_id: P },
  'events/e1': { project_id: P, actor_id: 'membre-2' },
  'links/k1': { project_id: P, from_id: 't1', to_id: 'r1' },
  'links/k2': { project_id: P, from_id: 't1', to_id: 'away' },
  'meeting_minutes/n1': { meeting_id: 'm1' },
  'labels/other': { project_id: OTHER },
  'board_columns/other': { project_id: OTHER },
  'automation_due_repeats/s1': { project_id: P },
  'doc_review_circuits/v1': { project_id: P, document_id: 't1', version_id: null },
  'flows/f1': { project_id: P },
  'automation_buttons/b1': { project_id: P },
  'automation_rules/r1': { project_id: P },
  'board_card_templates/c1': { project_id: P, type_key: 'cost' },
  'doc_review_reviewers/alex': { project_id: P, circuit_id: 'v1' },
  'doc_review_reviewers/moi': { project_id: P, circuit_id: 'v1' },
  'doc_review_reviewers/avant': { project_id: P, circuit_id: 'v1' },
  'doc_review_reviewers/dehors': { project_id: P, circuit_id: 'v1' },
  'import_rows/b1,1': {},
  'method_versions/m,1': {},
  'runsheets/rs': { project_id: P },
  'runsheet_steps/pas': { project_id: P, runsheet_id: 'rs' },
  'document_templates/dt': {},
};
const automatisme = (...then: Record<string, unknown>[]): string => JSON.stringify({ typeKey: 'task', when: { kind: 'created' }, only: [], then });
const VUES: Record<string, Record<string, TeamValue>> = {
  [`projects/${P}`]: {},
  'automation_due_repeats/s1': { target_card: 'r1' },
  'automation_rules/r1': { spec: '{"then":[{"kind":"archive"}]}', view_key: 'tout' },
  'automation_buttons/b1': { steps: '{"target":{"kind":"card"},"steps":[{"kind":"assignee","who":"person","name":"Dan Petit"},{"kind":"archive"}]}', view_key: 'cartes' },
  'flows/f1': { spec: automatisme({ kind: 'create', typeKey: 'risk' }), enabled: 0, since: '2026-02-02', removed_at: '2026-02-03' },
  'doc_review_reviewers/alex': { reviewer_name: 'Alex Petit' },
  'doc_review_reviewers/moi': { reviewer_name: 'Camille Martin' },
  'doc_review_reviewers/avant': { reviewer_name: 'Camille  DURAND' },
  'doc_review_reviewers/dehors': { reviewer_name: 'Une personne du support' },
};
const facts: RightsFacts = {
  made: (id) => !id.startsWith('ailleurs'),
  madeByOther: (id) => id.startsWith('ailleurs'),
  ownDevice: (id) => id === 'poste-1',
  known: (table, key) => (table === 'items' ? Object.hasOwn(ITEMS, String(key[0])) : Object.hasOwn(ROWS, `${table}/${key.join(',')}`)),
  onlyRefused: () => false,
  writer: (table, key) => (`${table}/${key.join(',')}` === 'card_comments/mine' ? ME : 'membre-2'),
  value: (table, key, column) => {
    if (table === 'items') return column === 'project_id' ? (ITEMS[String(key[0])]?.[1] ?? null) : (ITEMS[String(key[0])]?.[0] ?? null);
    return ROWS[`${table}/${key.join(',')}`]?.[column] ?? null;
  },
  seen: (table, key) => VUES[`${table}/${key.join(',')}`] ?? (facts.known(table, key) ? {} : null),
  namesAt: () => author({}),
  workdaysId: (name) => `n:${memberNameKey(name)}`,
  itemType: (id) => ITEMS[id]?.[0] ?? null,
  projectMethod: (id) => (id === P ? { traits: TYPES, boards: new Map([['cartes', ['task']], ['tout', ['task', 'risk']]]) } : null),
};

const author = (cells: TeamProfileCells, more: Partial<Pick<ProjectRight, 'owner'> & Pick<LotAuthor, 'personId' | 'admin' | 'edition' | 'suppliers'>> = {}): LotAuthor => ({
  memberId: ME,
  otherNames: new Set([memberNameKey('Alex  Petit')]),
  personId: more.personId === undefined ? 'fiche-1' : more.personId,
  name: 'Camille Martin',
  names: new Set(['Camille Martin', 'Camille Durand'].map(memberNameKey)),
  admin: more.admin ?? false,
  projects: new Map([[HERE, { owner: more.owner ?? false, cells }]]),
  edition: more.edition ?? RULES.edition,
  members: new Set(['moi']),
  suppliers: more.suppliers ?? false,
});
const row = (kind: TeamRow['kind'], table: string, key: TeamRow['key'], cells: Record<string, TeamValue> = {}): TeamRow => ({ kind, table, key, cells: Object.entries(cells).map(([column, value]) => ({ column, value })) });
const judge = (who: LotAuthor, ...rows: TeamRow[]) => judgeLot({ scope: { kind: 'project', id: P, by: BY }, rows }, who, facts);
const judgeTime = (who: LotAuthor, ...rows: TeamRow[]) => judgeLot({ scope: { kind: 'time', id: P, by: BY }, rows }, who, facts);
const newItem = (id: string, type: string, more: Record<string, TeamValue> = {}) => row('insert', 'items', [id], { id, project_id: P, type_key: type, deleted_at: null, ...more });
const owner = author({}, { owner: true });
/** Un changement comme l'application le relève : ce qui s'écrit ensemble part ensemble. */
const change = (table: string, id: string, cells: Record<string, TeamValue>) => {
  const avec = Object.keys(cells).flatMap((c) => writtenWith(table, c));
  return row('update', table, [id], { ...Object.fromEntries(avec.map((c) => [c, VUES[`${table}/${id}`]?.[c] ?? null])), ...cells });
};

describe('rubrique et droit d’une ligne', () => {
  const edits = author({ taches: 'edit' });
  it('laisse créer et changer dans une rubrique en Modification', () => {
    expect(judge(edits, newItem('n', 'task'), row('update', 'items', ['t1'], { title: 'x' }))).toBeNull();
  });
  it('refuse ailleurs, en disant tout ce qui manque dans l’ordre des rubriques', () => {
    expect(judge(edits, row('update', 'items', ['c1'], { title: 'x' }), row('update', 'items', ['r1'], { deleted_at: 'd' }))).toEqual({
      code: 'right',
      missing: [
        { rubric: 'risques', right: 'delete' },
        { rubric: 'budget', right: 'edit' },
      ],
    });
  });
  it('demande la Suppression pour mettre à la corbeille comme pour en sortir', () => {
    for (const value of ['2026-01-01', null]) {
      expect(judge(edits, row('update', 'items', ['t1'], { deleted_at: value }))).toMatchObject({ code: 'right' });
      expect(judge(author({ taches: 'delete' }), row('update', 'items', ['t1'], { deleted_at: value }))).toBeNull();
    }
  });
  it('ne laisse pas sortir un élément de la corbeille en le recréant', () => {
    expect(judge(edits, newItem('t1', 'task'))).toEqual({ code: 'unexpected', table: 'items' });
    expect(judge(owner, newItem('t1', 'task'))).toBeNull();
  });
  it('refuse une ligne dite nouvelle dont l’identifiant vient d’un autre ordinateur, sauf au responsable ou s’il est calculé', () => {
    expect(judge(edits, newItem('ailleurs-1', 'task'))).toEqual({ code: 'unexpected', table: 'items' });
    expect(judge(owner, newItem('ailleurs-1', 'task'))).toBeNull();
    const list = (id: string, item: string) => row('insert', 'checklist_lists', [id], { id, project_id: P, item_id: item });
    const made: RightsFacts = { ...facts, made: () => false };
    const alone = (r: TeamRow) => judgeLot({ scope: { kind: 'project', id: P, by: BY }, rows: [r] }, edits, made);
    expect(alone(list(defaultListId('t1'), 't1'))).toBeNull();
    expect(alone(list(defaultListId('t1'), 't2'))).toEqual({ code: 'unexpected', table: 'checklist_lists' });
  });
  it('refuse une colonne de règle mise à part comme un texte long, ou écrite par morceaux', () => {
    const big = row('insert', 'card_comments', ['n'], { id: 'n', project_id: P, item_id: 't1' });
    for (const cell of [{ column: 'created_by', large: 'a'.repeat(64) }, { column: 'created_by', key: 'x', value: '"Alex Petit"' }]) {
      expect(judge(edits, { ...big, cells: [...big.cells, cell] })).toEqual({ code: 'unexpected', table: 'card_comments' });
    }
  });
  it('ne change jamais le nom affiché d’une ligne, et ne recrée pas un commentaire', () => {
    expect(judge(edits, row('update', 'card_comments', ['mine'], { created_by: 'Alex Petit' }))).toEqual({ code: 'unexpected', table: 'card_comments' });
    // D-726 : l'endroit commenté se fixe à la création, même pour son auteur.
    for (const [column, value] of [['version_id', 'v2'], ['place_page', 2], ['place_x', 1], ['place_y', 1]] as const) expect(judge(edits, row('update', 'card_comments', ['mine'], { [column]: value }))).toEqual({ code: 'unexpected', table: 'card_comments' });
    expect(judge(edits, row('insert', 'card_comments', ['theirs'], { id: 'theirs', project_id: P, item_id: 't1', author_id: 'membre-2', text: 'autre' }))).toEqual({ code: 'unexpected', table: 'card_comments' });
  });
  it('demande la Suppression pour remettre une ligne retirée', () => {
    const back = row('insert', 'automation_runs', ['x1'], { id: 'x1', project_id: P });
    expect(judge(edits, back)).toBeNull();
    const seen: RightsFacts = { ...facts, known: () => true, value: (t, k, c) => (c === 'project_id' ? P : facts.value(t, k, c)) };
    const column = row('insert', 'board_columns', ['k'], { id: 'k', project_id: P });
    const judged = (cells: TeamProfileCells) => judgeLot({ scope: { kind: 'project', id: P, by: BY }, rows: [column] }, author(cells), seen);
    expect(judged({ pilotage: 'edit' })).toMatchObject({ code: 'right', missing: [{ rubric: 'pilotage', right: 'delete' }] });
    expect(judged({ pilotage: 'delete' })).toBeNull();
  });
  it('juge un lien sur ses deux bouts, et le retire comme un détail', () => {
    const link = row('insert', 'links', ['k'], { id: 'k', project_id: P, from_id: 't1', to_id: 'r1' });
    expect(judge(edits, link)).toEqual({ code: 'right', missing: [{ rubric: 'risques', right: 'edit' }] });
    expect(judge(author({ taches: 'edit', risques: 'edit' }), link)).toBeNull();
    expect(judge(author({ taches: 'edit', risques: 'edit' }), row('delete', 'links', ['k1']))).toBeNull();
    expect(judge(edits, row('delete', 'links', ['k1']))).toMatchObject({ code: 'right' });
    expect(judge(edits, row('delete', 'links', ['k2']))).toBeNull();
    // Un lien appartient au projet de l'élément dont il part.
    expect(judge(owner, row('insert', 'links', ['z'], { id: 'z', project_id: OTHER, from_id: 't1', to_id: 'r1' }))).toEqual({ code: 'unexpected', table: 'links' });
    expect(judge(owner, row('insert', 'links', ['z'], { id: 'z', project_id: P, from_id: 'away', to_id: 't1' }))).toEqual({ code: 'unknown', table: 'links' });
    expect(judge(owner, row('insert', 'links', ['z'], { id: 'z', project_id: OTHER, from_id: 'away', to_id: 'away' }))).toEqual({ code: 'unknown', table: 'links' });
  });
  it('demande toutes les rubriques pour un type que la méthode ne connaît plus', () => {
    const refusal = judge(edits, row('update', 'items', ['old'], { title: 'x' }));
    expect(refusal).toMatchObject({ code: 'right' });
    expect(refusal?.code === 'right' && refusal.missing.length).toBe(7);
  });
  it('accepte une réponse à une proposition de réunion avec les Réunions seules', () => {
    const proposal = (source: string) => row('insert', 'proposals', ['p'], { id: 'p', project_id: P, target_type_key: 'risk', source_kind: source });
    expect(judge(author({ reunions: 'edit' }), proposal('meeting'))).toBeNull();
    expect(judge(author({ reunions: 'edit' }), proposal('ai'))).toEqual({ code: 'right', missing: [{ rubric: 'risques', right: 'edit' }] });
    expect(judge(author({ risques: 'edit' }), proposal('ai'))).toBeNull();
  });
  it('laisse ajouter une étiquette à qui modifie une rubrique, pas la changer', () => {
    expect(judge(edits, row('insert', 'labels', ['n'], { id: 'n', project_id: P, name: 'a' }))).toBeNull();
    expect(judge(edits, row('insert', 'labels', ['l1'], { id: 'l1', project_id: P, name: 'a' }))).toEqual({ code: 'unexpected', table: 'labels' });
    expect(judge(edits, row('update', 'labels', ['l1'], { name: 'b' }))).toMatchObject({ code: 'right' });
  });
  it('retire les poses d’une étiquette avec elle, sans rien demander de plus', () => {
    const pose = row('delete', 'label_assignments', ['r1', 'l1']);
    expect(judge(author({ pilotage: 'delete' }), pose)).toMatchObject({ code: 'right' });
    expect(judge(author({ pilotage: 'delete' }), pose, row('delete', 'labels', ['l1']))).toBeNull();
  });
  it('ne laisse déposer en Lecture qu’une trace, seule', () => {
    const trace = row('insert', 'events', ['e'], { id: 'e', project_id: P, actor_id: ME });
    expect(judge(author({}), trace)).toBeNull();
    expect(judge(author({}), trace, row('insert', 'automation_runs', ['a'], { id: 'a', project_id: P }))).toEqual({ code: 'readOnly' });
  });
  describe('commenter en Lecture', () => {
    const lit = author({});
    const ecrit = (item = 't1') => row('insert', 'card_comments', ['n'], { id: 'n', project_id: P, item_id: item, author_id: ME, created_by: 'Camille Martin', text: 'Vu' });
    const trace = (item = 't1', kind: TeamValue = 'comment') => row('insert', 'events', ['e'], { id: 'e', project_id: P, actor_id: ME, entity_kind: kind, entity_id: item });
    const change = (id: string, cells: Record<string, TeamValue>) => row('update', 'card_comments', [id], cells);
    it('laisse écrire, corriger et retirer les siens, sur tout élément du projet', () => {
      for (const qui of [lit, edits]) for (const item of ['t1', 'c1']) expect(judge(qui, ecrit(item), trace(item))).toBeNull();
      expect(judge(lit, change('mine', { text: 'Revu', edited_at: 'd' }), trace())).toBeNull();
      expect(judge(lit, change('mine', { text: '', deleted_at: 'd' }), trace())).toBeNull();
    });
    it('garde le commentaire d’un autre, et la suppression définitive', () => {
      expect(judge(lit, change('theirs', { text: 'Refait' }), trace())).toEqual({ code: 'notYours' });
      expect(judge(lit, row('delete', 'card_comments', ['mine']), trace())).toMatchObject({ code: 'right' });
    });
    it('laisse répondre, et régler ou rouvrir le fil d’un autre, sous son nom (D-1390)', () => {
      const reponse = (parent: string) => row('insert', 'card_comments', ['n'], { id: 'n', project_id: P, item_id: 't1', author_id: ME, created_by: 'Camille Martin', text: 'Vu', parent_id: parent });
      expect(judge(lit, reponse('theirs'), trace())).toBeNull();
      expect(judge(lit, row('update', 'card_comments', ['mine'], { parent_id: 'theirs' }), trace())).toEqual({ code: 'unexpected', table: 'card_comments' });
      const change = (cells: Record<string, TeamValue>) => row('update', 'card_comment_threads', ['theirs'], cells);
      expect(judge(lit, change({ settled_ids: '[]', updated_at: 'd', updated_by: 'Camille Martin' }), trace())).toBeNull();
      expect(judge(lit, change({ settled_ids: null, updated_at: 'd', updated_by: 'Camille Martin' }), trace())).toBeNull();
      expect(judge(lit, change({ settled_ids: '[]', updated_at: 'd', updated_by: 'Alex Petit' }), trace())).toEqual({ code: 'otherName' });
      expect(judge(lit, change({ settled_ids: '[]', updated_at: 'd' }), trace())).toEqual({ code: 'otherName' });
      expect(judge(lit, row('delete', 'card_comment_threads', ['theirs']), trace())).toMatchObject({ code: 'right' });
    });
    it('garde un fil réglé sur l’élément de son commentaire (D-1390)', () => {
      const regle = (comment: string, item: string) => row('insert', 'card_comment_threads', [comment], { comment_id: comment, project_id: P, item_id: item, settled_ids: '[]', updated_at: 'd', updated_by: 'Camille Martin' });
      for (const qui of [lit, edits, owner]) {
        expect(judge(qui, regle('mine', 't1'), trace())).toBeNull();
        expect(judge(qui, regle('sur-r1', 'r1'), trace('r1'))).toBeNull();
        expect(judge(qui, regle('sur-r1', 't1'), trace())).toEqual({ code: 'unexpected', table: 'card_comment_threads' });
        expect(judge(qui, regle('inconnu', 't1'), trace())).toEqual({ code: 'unknown', table: 'card_comment_threads' });
      }
    });
    it('un réglage refusé n’empêche pas le suivant (D-1390)', () => {
      const regle = row('insert', 'card_comment_threads', ['mine'], { comment_id: 'mine', project_id: P, item_id: 't1', settled_ids: '["mine"]', updated_at: 'd', updated_by: 'Camille Martin' });
      const apres = (onlyRefused: boolean): RightsFacts => {
        const refused = (table: string) => table === 'card_comment_threads';
        return { ...facts, onlyRefused: (t) => onlyRefused && refused(t), known: (t, k) => refused(t) || facts.known(t, k), value: (t, k, c) => (refused(t) ? (c === 'item_id' ? 'r1' : P) : facts.value(t, k, c)) };
      };
      const suivant = (onlyRefused: boolean) => judgeLot({ scope: { kind: 'project', id: P, by: BY }, rows: [regle, trace()] }, lit, apres(onlyRefused));
      expect(suivant(true)).toBeNull();
      expect(suivant(false)).toEqual({ code: 'unexpected', table: 'card_comment_threads' });
    });
    it('une création refusée ne dispense la suivante d’aucun contrôle', () => {
      const deja: RightsFacts = { ...facts, onlyRefused: () => true, known: () => true, made: () => false, value: (t, k, c) => (k[0] === 'n' ? null : facts.value(t, k, c)) };
      const pose = () => row('insert', 'checklist_items', ['n'], { id: 'n', project_id: P, item_id: 't1', label: 'Vu' });
      const suivant = (qui: LotAuthor, faits: RightsFacts, ...rows: TeamRow[]) => judgeLot({ scope: { kind: 'project', id: P, by: BY }, rows }, qui, faits);
      const [redige, avant] = [author({ taches: 'delete' }), author({ taches: 'delete' }, { edition: 2 })];
      expect(suivant(redige, deja, pose())).toEqual({ code: 'unexpected', table: 'checklist_items' });
      expect(suivant(redige, { ...deja, made: () => true }, pose())).toBeNull();
      // La règle d'avant reste celle de ce qui a été jugé avec elle.
      expect(suivant(avant, deja, pose())).toBeNull();
      // Ce qui était livré garde sa règle : un élément refusé ne se recrée pas sous le même identifiant.
      expect(suivant(edits, { ...deja, made: () => true }, newItem('n', 'task'))).toEqual({ code: 'unexpected', table: 'items' });
    });
    it('ne laisse rien passer d’autre avec lui', () => {
      expect(judge(lit, ecrit(), trace(), row('update', 'items', ['t1'], { title: 'x' }))).toMatchObject({ code: 'right' });
      expect(judge(lit, ecrit(), trace(), row('update', 'items', ['t1'], { updated_at: 'x' }))).toMatchObject({ code: 'right' });
      expect(judge(lit, ecrit(), trace(), row('insert', 'automation_runs', ['a'], { id: 'a', project_id: P }))).toEqual({ code: 'readOnly' });
      for (const faux of [trace('t1', 'item'), trace(P, 'project'), trace('t1', 'document')]) expect(judge(lit, ecrit(), faux)).toMatchObject({ code: 'right' });
      expect(judge(lit, ecrit(), trace('r1'))).toEqual({ code: 'readOnly' });
      expect(judge(lit, trace())).toEqual({ code: 'readOnly' });
      expect(judge(lit, trace('t1', 'storage_file'))).toBeNull();
      expect(judge(lit, ecrit('away'), trace('away'))).toMatchObject({ code: 'unexpected' });
    });
    it('attend avec une fiche que l’équipe n’a pas retenue', () => {
      const sans: RightsFacts = { ...facts, seen: (table, key) => (table === 'items' ? null : facts.seen(table, key)) };
      expect(judgeLot({ scope: { kind: 'project', id: P, by: BY }, rows: [ecrit(), trace()] }, lit, sans)).toMatchObject({ code: 'right' });
    });
  });
  it('rattache un élément à une réunion avec le droit sur l’un des deux', () => {
    const link = row('insert', 'links', ['k'], { id: 'k', project_id: P, from_id: 'm1', to_id: 'r1' });
    expect(judge(author({ reunions: 'edit' }), link)).toBeNull();
    expect(judge(author({ risques: 'edit' }), link)).toBeNull();
    expect(judge(edits, link)).toMatchObject({ code: 'right' });
  });
});

describe('responsable', () => {
  it('réserve l’état, la suppression et la méthode du projet', () => {
    const all = author(Object.fromEntries(['pilotage', 'taches', 'risques', 'decisions', 'budget', 'temps', 'reunions', 'documents', 'autres'].map((r) => [r, 'delete'])));
    for (const column of ['status', 'deleted_at', 'method_version']) {
      const change = row('update', 'projects', [P], { [column]: 'x' });
      expect(judge(all, change)).toEqual({ code: 'owner' });
      expect(judge(owner, change)).toBeNull();
      // Un administrateur n'a dans un projet que l'accès qui lui est donné.
      expect(judge(author({}, { admin: true }), change)).toEqual({ code: 'owner' });
    }
    expect(judge(all, row('update', 'projects', [P], { name: 'x' }))).toBeNull();
  });
  it('refuse à tous une ligne d’un autre projet, une table qui reste ici, une colonne qui ne change jamais', () => {
    expect(judge(owner, row('update', 'items', ['away'], { title: 'x' }))).toEqual({ code: 'unexpected', table: 'items' });
    expect(judge(owner, row('insert', 'items', ['n'], { id: 'n', project_id: OTHER, type_key: 'task' }))).toEqual({ code: 'unexpected', table: 'items' });
    expect(judge(owner, row('update', 'projects', [OTHER], { name: 'x' }))).toEqual({ code: 'unexpected', table: 'projects' });
    expect(judge(owner, row('insert', 'resources_rates', ['x'], { id: 'x' }))).toEqual({ code: 'unexpected', table: 'resources_rates' });
    expect(judge(owner, row('insert', 'constructor', ['x'], { id: 'x' }))).toEqual({ code: 'unexpected', table: 'constructor' });
    for (const column of ['type_key', 'project_id', 'id']) expect(judge(owner, row('update', 'items', ['t1'], { [column]: 'x' }))).toEqual({ code: 'unexpected', table: 'items' });
    expect(judge(owner, row('insert', 'items', ['n'], { id: 'autre', project_id: P, type_key: 'task' }))).toEqual({ code: 'unexpected', table: 'items' });
  });
  it('refuse un fait inconnu et une ligne écrite deux fois', () => {
    expect(judge(owner, row('update', 'items', ['inconnu'], { title: 'x' }))).toEqual({ code: 'unknown', table: 'items' });
    expect(judge(owner, row('update', 'items', ['t1'], { title: 'x' }), row('update', 'items', ['t1'], { title: 'y' }))).toEqual({ code: 'unexpected', table: 'items' });
  });
  it('refuse une ligne rattachée à une chose d’un autre projet, ou inconnue', () => {
    const cases: [string, TeamRow['key'], Record<string, TeamValue>][] = [
      ['board_archived_cards', ['away'], {}],
      ['card_comments', ['n'], { item_id: 'away', author_id: ME }],
      ['checklist_items', ['n'], { item_id: 'away' }],
      ['board_done', ['away'], {}],
      ['board_placements', ['away', 'v'], {}],
      ['label_assignments', ['t1', 'other'], {}],
      ['board_archived_columns', ['other'], {}],
      ['meeting_details', ['away'], {}],
      ['document_details', ['away'], {}],
    ];
    for (const [table, key, cells] of cases) expect(judge(owner, row('insert', table, key, { project_id: P, ...cells })), table).toEqual({ code: 'unexpected', table });
    for (const [table, cells] of [['survey_responses', { survey_id: 'x' }], ['doc_review_reviewers', { circuit_id: 'x' }], ['card_files', { item_id: 'x' }]] as const) {
      expect(judge(owner, row('insert', table, ['n'], { project_id: P, ...cells })), table).toEqual({ code: 'unknown', table });
    }
    expect(judge(owner, row('insert', 'checklist_items', ['n'], { project_id: P, item_id: 'n1' }), newItem('n1', 'task'))).toBeNull();
  });
  it('laisse passer un texte long, sauf dans une colonne qu’une règle lit', () => {
    const large = (column: string): TeamRow => ({ kind: 'update', table: 'items', key: ['t1'], cells: [{ column, large: 'a'.repeat(64) }] });
    expect(judge(author({ taches: 'edit' }), large('fields'))).toBeNull();
    expect(judge(author({ taches: 'edit' }), large('deleted_at'))).toEqual({ code: 'unexpected', table: 'items' });
    expect(judge(owner, { kind: 'update', table: 'events', key: ['e1'], cells: [{ column: 'data', large: 'a'.repeat(64) }] })).toEqual({ code: 'unexpected', table: 'events' });
  });
  it('refuse un projet qui n’est pas ouvert à la personne', () => {
    expect(judgeLot({ scope: { kind: 'project', id: OTHER, by: BY }, rows: [] }, owner, facts)).toEqual({ code: 'noAccess' });
  });
});

describe('au nom de qui', () => {
  const edits = author({ taches: 'edit' });
  it('laisse changer les commentaires à leur auteur, et au responsable', () => {
    const event = (actor: string) => row('insert', 'events', ['e'], { id: 'e', project_id: P, actor_id: actor });
    expect(judge(edits, event(ME))).toBeNull();
    expect(judge(owner, event('avant-l-equipe'))).toBeNull();
    expect(judge(edits, row('update', 'card_comments', ['mine'], { deleted_at: 'd' }))).toBeNull();
    expect(judge(edits, row('update', 'card_comments', ['theirs'], { text: 'x' }))).toEqual({ code: 'notYours' });
    expect(judge(owner, row('update', 'card_comments', ['theirs'], { deleted_at: 'd' }))).toBeNull();
  });
  it('refuse d’afficher le nom d’un autre membre à côté du sien', () => {
    const comment = (name: string) => row('insert', 'card_comments', ['n'], { id: 'n', project_id: P, item_id: 't1', author_id: ME, created_by: name });
    expect(judge(edits, comment('Camille Martin'))).toBeNull();
    expect(judge(edits, comment('alex petit '))).toEqual({ code: 'otherName' });
    expect(judge(edits, row('insert', 'events', ['e'], { id: 'e', project_id: P, actor_id: ME, actor_name: 'Alex Petit' }))).toEqual({ code: 'otherName' });
    expect(judge(author({ pilotage: 'edit' }), row('insert', 'milestone_decisions', ['d'], { id: 'd', project_id: P, decided_by: 'Alex Petit' }))).toEqual({ code: 'otherName' });
    expect(judge(owner, comment('Alex Petit'))).toBeNull();
  });
  it('ne rouvre pas un circuit de relecture', () => {
    const documents = author({ documents: 'edit' });
    expect(judge(documents, row('update', 'doc_review_circuits', ['v1'], { state: 'closed' }))).toBeNull();
    expect(judge(documents, row('update', 'doc_review_circuits', ['v1'], { state: 'withdrawn' }))).toMatchObject({ code: 'right' });
    expect(judge(documents, row('update', 'doc_review_circuits', ['v1'], { state: 'open' }))).toEqual({ code: 'unexpected', table: 'doc_review_circuits' });
    expect(judge(documents, row('insert', 'doc_review_circuits', ['v1'], { project_id: P, document_id: 't1', version_id: null, state: 'open' }))).toEqual({ code: 'unexpected', table: 'doc_review_circuits' });
  });
  it('ne laisse jamais retirer ou réécrire une ligne du Journal', () => {
    expect(judge(owner, row('delete', 'events', ['e1']))).toEqual({ code: 'unexpected', table: 'events' });
    expect(judge(owner, row('update', 'events', ['e1'], { data: '{"a":1}' }))).toEqual({ code: 'unexpected', table: 'events' });
    expect(judge(owner, row('update', 'events', ['e1'], { changes: '[]', data: '{"purged":"x"}' }))).toEqual({ code: 'unexpected', table: 'events' });
    expect(judge(owner, row('purge', 'events', ['e1']))).toEqual({ code: 'unexpected', table: 'events' });
    expect(judge(owner, row('update', 'meeting_minutes', ['n1'], { html: 'x' }))).toEqual({ code: 'unexpected', table: 'meeting_minutes' });
  });
  it('laisse chacun noter ses temps, et une autre personne les valider', () => {
    const entry = (person: string) => row('insert', 'timesheets_entries', ['t1', person, '2026-01-05'], { project_id: P, quantity: 1 });
    const visa = (person: string) => row('insert', 'timesheets_visas', [P, person, '2026-11-16', '2026-11-22'], { state: 'approved', created_by: 'Camille Martin' });
    expect(judgeTime(edits, entry('fiche-1'))).toBeNull();
    expect(judgeTime(edits, entry('fiche-2'))).toMatchObject({ code: 'right', missing: [{ rubric: 'temps' }] });
    expect(judgeTime(author({ temps: 'edit' }), entry('fiche-2'), visa('fiche-2'))).toBeNull();
    expect(judgeTime(author({ temps: 'delete' }), visa('fiche-1'))).toEqual({ code: 'ownVisa' });
    expect(judgeTime(author({ temps: 'delete' }, { personId: null }), visa('fiche-1'))).toEqual({ code: 'noPerson' });
    expect(judgeTime(author({}), entry('fiche-1'))).toEqual({ code: 'readOnly' });
    // Les temps ne se mêlent jamais au reste du projet, ni l'inverse.
    expect(judge(owner, entry('fiche-1'))).toEqual({ code: 'unexpected', table: 'timesheets_entries' });
    expect(judgeTime(owner, newItem('n', 'task'))).toEqual({ code: 'unexpected', table: 'items' });
    expect(judgeTime(edits, entry('fiche-1'), row('insert', 'events', ['e'], { id: 'e', project_id: P, actor_id: ME }))).toBeNull();
  });
});

describe('ranger, répéter, supprimer définitivement', () => {
  const edits = author({ taches: 'edit' });
  const archive = row('insert', 'board_archived_cards', ['t1'], { item_id: 't1', project_id: P });
  const occurrence = (next: string) => row('insert', 'automation_due_occurrences', ['o'], { id: 'o', project_id: P, series: 's1', card: 't1', next_card: next });
  it('archiver demande la Suppression, avancer une tâche répétée la Modification (D-279)', () => {
    expect(judge(edits, archive)).toEqual({ code: 'right', missing: [{ rubric: 'taches', right: 'delete' }] });
    expect(judge(edits, archive, occurrence('n'), newItem('n', 'task'))).toBeNull();
    // La carte suivante doit être créée par ce lot, et du même type.
    expect(judge(edits, archive, occurrence('t2'))).toMatchObject({ code: 'right' });
    expect(judge(author({ taches: 'edit', autres: 'edit' }), archive, occurrence('n'), newItem('n', 'misc'))).toMatchObject({ code: 'right' });
  });
  it('une avance sans carte neuve demande la Suppression : elle servirait plus tard à retirer une autre carte', () => {
    expect(judge(edits, occurrence('t2'))).toEqual({ code: 'right', missing: [{ rubric: 'taches', right: 'delete' }] });
  });
  it('annuler une avance par statut met la carte suivante à la corbeille, sans la Suppression', () => {
    const undone = row('update', 'automation_due_occurrences', ['o1'], { undone: 1 });
    const trashed = (id: string) => row('update', 'items', [id], { deleted_at: 'd' });
    expect(judge(edits, undone, trashed('t2'))).toBeNull();
    expect(judge(edits, undone, trashed('t1'))).toMatchObject({ code: 'right' });
    expect(judge(edits, trashed('t2'))).toMatchObject({ code: 'right' });
  });
  it('annuler cette avance la remet en Modification', () => {
    const back = row('delete', 'board_archived_cards', ['t1']);
    expect(judge(edits, back)).toMatchObject({ code: 'right' });
    expect(judge(edits, back, row('update', 'automation_due_occurrences', ['o1'], { undone: 1 }), row('insert', 'board_archived_cards', ['t2'], { item_id: 't2', project_id: P }))).toBeNull();
  });
  it('la suppression définitive demande la Suppression sur tous les éléments, et emporte leurs lignes', () => {
    const everything: TeamProfileCells = { pilotage: 'delete', taches: 'delete', risques: 'delete', decisions: 'delete', budget: 'delete', reunions: 'delete', documents: 'delete', autres: 'delete' };
    const lot = [
      row('insert', 'trash_purges', ['x'], { id: 'x', project_id: P, events: 1 }),
      row('purge', 'items', ['t1']),
      row('purge', 'meeting_minutes', ['n1']),
      row('purge', 'events', ['e1']),
    ];
    expect(judge(author(everything), ...lot)).toBeNull();
    expect(judge(author({ ...everything, budget: 'edit' }), ...lot)).toEqual({ code: 'right', missing: [{ rubric: 'budget', right: 'delete' }] });
    expect(judge(author(everything), row('purge', 'items', ['t1']))).toEqual({ code: 'unexpected', table: 'items' });
    // La trace d'une suppression définitive n'est pas un passe-droit.
    const refused = { code: 'unexpected', table: 'trash_purges' };
    const trace = row('insert', 'trash_purges', ['x'], { id: 'x', project_id: P, events: 1 });
    expect(judge(author(everything), trace, lot[3]!)).toEqual(refused);
    expect(judge(author(everything), trace, lot[1]!, row('update', 'card_comments', ['theirs'], { text: 'x' }))).toEqual({ code: 'notYours' });
    expect(judge(author(everything), trace, lot[1]!, row('purge', 'card_comments', ['theirs']))).toBeNull();
    expect(judge(author(everything), trace, row('purge', 'items', ['r1']), row('purge', 'card_comments', ['theirs']))).toEqual({ code: 'notYours' });
    // Un projet entier : une seule ligne, et le responsable seul. Un lien vers une carte effacée ailleurs part comme un détail.
    expect(judge(author(everything), row('purge', 'projects', [P]))).toEqual({ code: 'owner' });
    expect(judge(owner, row('purge', 'projects', [P]))).toBeNull();
    expect(judge(edits, row('purge', 'links', ['k2']))).toBeNull();
  });
  it('le partage d’un projet emporte ses traces anciennes, sans rien supprimer', () => {
    const everywhere = (right: 'edit' | 'delete'): TeamProfileCells => Object.fromEntries(['pilotage', 'taches', 'risques', 'decisions', 'budget', 'reunions', 'documents', 'autres'].map((r) => [r, right])) as TeamProfileCells;
    const project = row('insert', 'projects', [P], { id: P });
    const trace = row('insert', 'trash_purges', ['x'], { id: 'x', project_id: P, events: 1 });
    const refused = { code: 'unexpected', table: 'trash_purges' };
    expect(judge(owner, project, trace)).toBeNull();
    // Partagé de nouveau, ou en plusieurs gestes : la trace part sans le projet.
    expect(judge(owner, trace)).toBeNull();
    // Un membre aussi, s'il aurait pu faire cette suppression ; elle n'efface alors rien au Journal.
    expect(judge(author(everywhere('delete')), trace)).toBeNull();
    expect(judge(author(everywhere('edit')), trace)).toMatchObject({ code: 'right' });
    expect(judge(author(everywhere('delete')), trace, row('purge', 'events', ['e1']))).toEqual(refused);
    expect(judge(author(everywhere('delete')), project, trace)).not.toBeNull();
    expect(judge(owner, project, row('purge', 'items', ['t1']))).toEqual({ code: 'unexpected', table: 'items' });
  });
  it('ne recrée pas une ligne d’import connue', () => {
    const all = author(Object.fromEntries(['pilotage', 'taches', 'risques', 'decisions', 'budget', 'reunions', 'documents', 'autres'].map((r) => [r, 'edit'])));
    expect(judge(all, row('insert', 'import_batches', ['b1'], { id: 'b1', project_id: P, reverted_at: null }), row('insert', 'import_rows', ['b1', 1], {}))).toEqual({ code: 'unexpected', table: 'import_rows' });
  });
});

describe('portée de l’équipe', () => {
  const team = (who: LotAuthor, ...rows: TeamRow[]) => judgeLot({ scope: { kind: 'team' }, rows }, who, facts);
  const admin = author({}, { admin: true });
  const edits = author({ taches: 'edit' });
  it('réserve les méthodes : ajout au responsable d’un projet, retrait à l’administrateur', () => {
    const add = row('insert', 'method_versions', ['m', 2], { method_key: 'm', version: 2 });
    expect(team(owner, add)).toBeNull();
    // Qui se sert de sa méthode ou de son modèle dans un projet partagé le fait entrer dans l'équipe.
    expect(team(edits, add)).toBeNull();
    expect(team(author({}), add)).toEqual({ code: 'adds' });
    const template = (cells: Record<string, TeamValue>) => row('update', 'document_templates', ['dt'], cells);
    expect(team(edits, template({ name: 'x', updated_at: 'd' }))).toBeNull();
    expect(team(author({}), template({ name: 'x' }))).toEqual({ code: 'adds' });
    // Archiver reste à l'administrateur : la phrase ne promet rien à qui n'a que la Lecture.
    for (const who of [edits, author({})]) expect(team(who, template({ archived_at: 'd' }))).toEqual({ code: 'admin' });
    expect(team(owner, row('delete', 'method_versions', ['m', 2]))).toEqual({ code: 'admin' });
    expect(team(admin, row('delete', 'method_versions', ['m', 2]))).toBeNull();
    expect(team(admin, row('insert', 'items', ['n'], {}))).toEqual({ code: 'unexpected', table: 'items' });
  });
  it('ne réécrit jamais une version publiée, administrateur compris', () => {
    const refused = { code: 'unexpected', table: 'method_versions' };
    expect(team(admin, row('insert', 'method_versions', ['m', 1], {}))).toEqual(refused);
    for (const column of ['definition', 'checksum']) expect(team(admin, row('update', 'method_versions', ['m', 1], { [column]: 'x' }))).toEqual(refused);
    expect(team(admin, row('update', 'method_versions', ['m', 1], { status: 'deprecated' }))).toBeNull();
    expect(team(owner, row('insert', 'document_templates', ['dt'], {}))).toEqual({ code: 'unexpected', table: 'document_templates' });
    expect(team(owner, row('insert', 'document_templates', ['n'], { id: 'dt' }))).toEqual({ code: 'unexpected', table: 'document_templates' });
    expect(team(admin, row('insert', 'document_templates', ['dt'], {}))).toBeNull();
  });
  it('laisse chacun dire ses jours, même en « Lecture », et ceux d’un autre à un administrateur (D-1482)', () => {
    const reader = author({});
    const id = (name: string) => `n:${memberNameKey(name)}`;
    const person = (name: string, key = id(name)) => row('insert', 'workcal_people', [key], { id: key, name });
    const day = (name: string, key = `${id(name)}|off:1`) => row('insert', 'workcal_person_days', [key], { id: key, person: id(name) });
    for (const name of ['Camille Martin', 'Camille Durand']) expect(team(reader, person(name), day(name)), name).toBeNull();
    expect(team(admin, person('Alex Petit'), day('Alex Petit'))).toBeNull();
    for (const who of [reader, edits, owner]) {
      expect(team(who, person('Alex Petit'), day('Alex Petit'))).toEqual({ code: 'days' });
      // Une ligne qui prend l'identifiant d'un autre sous son propre nom, ou l'inverse.
      expect(team(who, person('Camille Martin', id('Alex Petit')))).toEqual({ code: 'days' });
      expect(team(who, person('Camille Martin'), day('Camille Martin', `${id('Alex Petit')}|off:1`))).toEqual({ code: 'days' });
      expect(team(who, person('Camille Martin'), row('update', 'workcal_people', [id('Camille Martin')], { name: 'Alex Petit' }))).toEqual({ code: 'days' });
    }
    // Un lot d'avant cette règle garde la sienne : qui tient la liste des personnes note les jours de tous.
    expect(team(author({}, { owner: true, edition: 3 }), person('Alex Petit'), day('Alex Petit'))).toBeNull();
    expect(team(author({}, { edition: 3 }), person('Alex Petit'), day('Alex Petit'))).toEqual({ code: 'people' });
  });
  it('ne laisse changer l’annuaire des fournisseurs qu’à un administrateur, ou à qui en a reçu le droit (D-1207)', () => {
    const fiche = (kind: TeamRow['kind']) => row(kind, 'suppliers_cards', ['s1'], kind === 'insert' ? { id: 's1', name: 'ACME' } : kind === 'update' ? { name: 'ACME' } : {});
    const achats = author({ budget: 'edit' });
    const avant = { edition: 1 };
    for (const kind of ['insert', 'update', 'delete'] as const) {
      expect(team(author({}, { suppliers: true }), fiche(kind)), `droit reçu ${kind}`).toBeNull();
      expect(team(admin, fiche(kind)), `administrateur ${kind}`).toBeNull();
      // Un droit sur un projet n'est pas un droit sur l'annuaire. Un lot d'avant cette règle garde la sienne.
      for (const [qui, who] of [['achats', achats], ['responsable', owner]] as const) {
        expect(team(who, fiche(kind)), `${qui} ${kind}`).toEqual({ code: 'procurement' });
        expect(team({ ...who, ...avant }, fiche(kind)), `${qui}, avant, ${kind}`).toBeNull();
      }
      expect(team(edits, fiche(kind)), `tâches seules ${kind}`).toEqual({ code: 'procurement' });
      expect(team(author({}), fiche(kind)), `lecture ${kind}`).toEqual({ code: 'procurement' });
    }
    expect(refusalMessage({ code: 'procurement' }, 'team')).toContain('droit « Fournisseurs »');
  });
  it('garde la fiche et la capacité d’un membre à lui et aux administrateurs ; personne ne la retire', () => {
    const moi = author({ taches: 'edit' }, { personId: 'f' });
    const capacity = (id: string) => row('insert', 'resources_capacities', [id, 'j', 'week'], { capacity: 3 });
    expect(team(moi, capacity('f'))).toBeNull();
    for (const who of [moi, owner]) expect(team(who, capacity('g'))).toEqual({ code: 'card' });
    expect(team(admin, capacity('g'))).toBeNull();
    // Le nom désigne la personne partout : un administrateur le change, elle ne peut qu'y remettre celui que l'équipe lui donne.
    const rename = (id: string, name: TeamValue) => row('update', 'people', [id], { name });
    expect(team(moi, rename('f', 'Alex Petit'))).toEqual({ code: 'cardName' });
    expect(team(moi, rename('f', 'camille  martin'))).toBeNull();
    expect(team(owner, rename('g', 'Zoé'))).toEqual({ code: 'card' });
    expect(team(admin, rename('g', 'Zoé'))).toBeNull();
    for (const name of ['', ' ', '\u200b', 'a\u0000b', 'x'.repeat(5000), 3]) expect(team(admin, rename('g', name)), JSON.stringify(name).slice(0, 12)).toEqual({ code: 'value', table: 'people' });
    for (const who of [moi, owner, admin]) expect(team(who, row('delete', 'people', ['f']))).toEqual({ code: 'unexpected', table: 'people' });
  });
});

describe('une colonne qui nomme une personne ne porte pas le nom d’un autre (EQ-5, EQ-9)', () => {
  const edits = author({ taches: 'edit' });
  it('refuse « créé par » au nom d’un autre membre, accepte le sien, tolère le vide', () => {
    expect(judge(edits, newItem('n', 'task', { created_by: 'Alex Petit' }))).toEqual({ code: 'otherName' });
    expect(judge(edits, newItem('n', 'task', { created_by: 'Camille Martin' }))).toBeNull();
    // Une mise à jour ordinaire, sans toucher au nom, reste permise ; modifier l’élément d’un autre ne repose pas « créé par » sur un autre.
    expect(judge(edits, row('update', 'items', ['t1'], { title: 'x' }))).toBeNull();
    // Le responsable du projet peut porter le nom d'un autre (partage, reprise de fichier).
    expect(judge(owner, newItem('n', 'task', { created_by: 'Alex Petit' }))).toBeNull();
  });
});

describe('ligne de Journal relue comme une vérité : droit de la rubrique citée (EQ-2, D-856)', () => {
  const ligneJournal = (action: string, item: string) => row('insert', 'events', ['fe'], { id: 'fe', project_id: P, actor_id: ME, entity_kind: 'item', entity_id: item, action });
  it('demande la Modification sur la rubrique de l’élément cité pour un accord redonné ou un passage de statut', () => {
    for (const action of ['amount_agreed', 'transitioned']) {
      // Sur un élément de budget, il faut la Modification sur le Budget.
      expect(judge(author({}), ligneJournal(action, 'c1')), `lecture ${action}`).toEqual({ code: 'right', missing: [{ rubric: 'budget', right: 'edit' }] });
      expect(judge(author({ taches: 'edit' }), ligneJournal(action, 'c1')), `tâches ${action}`).toEqual({ code: 'right', missing: [{ rubric: 'budget', right: 'edit' }] });
      // Sur une tâche, c'est la rubrique Tâches qui est demandée ; qui l'a l'écrit.
      expect(judge(author({ taches: 'edit' }), ligneJournal(action, 't1')), `tâche ${action}`).toBeNull();
      // Qui a le Budget garde le droit de donner l'accord.
      expect(judge(author({ budget: 'edit' }), ligneJournal(action, 'c1')), `budget ${action}`).toBeNull();
    }
  });
  it('refuse une action réglée qui cite un élément inconnu', () => {
    expect(judge(author({ budget: 'edit' }), ligneJournal('amount_agreed', 'inconnu'))).toEqual({ code: 'unknown', table: 'events' });
  });
  const everywhere = (right: 'edit' | 'delete'): TeamProfileCells => Object.fromEntries(['pilotage', 'taches', 'risques', 'decisions', 'budget', 'reunions', 'documents', 'autres'].map((r) => [r, right])) as TeamProfileCells;
  describe('de même pour toute ligne qui dit ce que devient le projet (D-1208)', () => {
    const ligne = (kind: string, action: string, id: string) => row('insert', 'events', ['fe'], { id: 'fe', project_id: P, actor_id: ME, entity_kind: kind, entity_id: id, action });
    const manque = (rubric: string) => ({ code: 'right', missing: [{ rubric, right: 'edit' }] });
    it.each([
      ['item', 'updated', 'c1', 'budget'],
      ['item', 'une action à venir', 't1', 'taches'],
      ['document', 'documents.versions_seen', 'd1', 'documents'],
      ['meeting', 'meetings.proposal_presented', 'm1', 'reunions'],
      ['project', 'updated', P, 'pilotage'],
      ['project', 'milestone_decided', P, 'pilotage'],
    ] as const)('%s %s demande sa rubrique', (kind, action, id, rubric) => {
      expect(judge(author({}), ligne(kind, action, id))).toEqual(manque(rubric));
      expect(judge(author({ [rubric]: 'edit' }), ligne(kind, action, id))).toBeNull();
      expect(judge(owner, ligne(kind, action, id))).toBeNull();
    });
    it('clôture, réouverture et version de la méthode : la personne responsable', () => {
      for (const action of ['closed', 'reopened', 'migrated']) for (const qui of [author({}), author(everywhere('delete'))]) expect(judge(qui, ligne('project', action, P)), action).toEqual({ code: 'owner' });
      expect(judge(owner, ligne('project', 'closed', P))).toBeNull();
    });
    it('laisse les traces qui ne disent rien du projet : export, sauvegarde, copie refaite à l’ouverture', () => {
      for (const l of [ligne('storage_file', 'connectors.file_stored', 'f1'), ligne('document', 'documents.copy_recreated', 'd1'), ligne('item', 'flows.fired', 'c1')]) expect(judge(author({}), l)).toBeNull();
    });
    it('une action relue pour elle-même se juge quelle que soit la sorte écrite, et l’histoire d’un ordinateur n’entre pas dans un projet', () => {
      expect(judge(author({}), ligne('autre', 'documents.versions_seen', 't1'))).toEqual(manque('documents'));
      expect(judge(author(everywhere('delete')), ligne('workspace', 'backup.created', 'espace'))).toEqual({ code: 'unexpected', table: 'events' });
    });
    it('vider la corbeille se dit avec la Suppression partout', () => {
      expect(judge(author(everywhere('edit')), ligne('project', 'purged', P))).toMatchObject({ code: 'right' });
      expect(judge(author(everywhere('delete')), ligne('project', 'purged', P))).toBeNull();
    });
    it('un lot d’avant se juge comme avant (D-1206)', () => {
      const avant = { ...author({}), edition: 1 };
      expect(judge(avant, ligne('project', 'reopened', P))).toBeNull();
      expect(judge(avant, ligne('item', 'transitioned', 'c1'))).toEqual(manque('budget'));
    });
    it('parmi les temps, aucune ligne ne parle d’autre chose', () => {
      expect(judgeTime(author(everywhere('edit')), ligne('item', 'updated', 't1'))).toEqual({ code: 'unexpected', table: 'events' });
    });
  });
  it('refuse l’heure illisible d’un déroulé, même de la personne responsable (D-1212)', () => {
    const deroule = (start_at: string) => row('update', 'runsheets', ['rs'], { start_at });
    const pas = (cells: Record<string, TeamValue>) => row('update', 'runsheet_steps', ['pas'], cells);
    expect(judge(owner, deroule('9999-99-99T99:99:99Z'))).toEqual({ code: 'value', table: 'runsheets' });
    expect(judge(owner, deroule('2027-01-10T20:00:00.000Z'))).toBeNull();
    expect(judge({ ...owner, edition: 1 }, deroule('demain'))).toBeNull();
    for (const faux of [{ offset_min: -1 }, { offset_min: 1e9 }, { duration_min: 0.5 }, { ended_at: 'hier' }] as Record<string, TeamValue>[]) expect(judge(owner, pas(faux))).toEqual({ code: 'value', table: 'runsheet_steps' });
    expect(judge(owner, pas({ offset_min: 30, duration_min: 5, ended_at: null }))).toBeNull();
  });
  it('lit l’action en clair : écrite comme un texte long, la ligne est refusée', () => {
    const base = ligneJournal('amount_agreed', 'c1');
    const horsClair = { ...base, cells: [...base.cells.filter((c) => c.column !== 'action'), { column: 'action', large: 'amount_agreed' }] };
    expect(judge(author({}), horsClair)).toEqual({ code: 'unexpected', table: 'events' });
  });
});

describe('phrases du refus', () => {
  it('nomme les rubriques et reste courte', () => {
    expect(refusalMessage(judge(author({ taches: 'edit' }), row('update', 'items', ['c1'], { title: 'x' }), row('update', 'items', ['r1'], { deleted_at: 'd' }))!)).toBe(
      'Ce geste demande la Suppression sur « Risques », et la Modification sur « Budget ». Demandez à la personne responsable du projet.',
    );
  });
});

describe('au nom d’un autre', () => {
  const pilote = author({ pilotage: 'edit', taches: 'edit' });
  const flow = (kind: 'insert' | 'update', id: string, cells: Record<string, TeamValue>) => judge(pilote, kind === 'insert' ? row(kind, 'flows', [id], { id, project_id: P, ...cells }) : change('flows', id, cells));
  const manque = { code: 'right', missing: [{ rubric: 'risques', right: 'edit' }] };
  it('régler un automatisme demande la Modification de ce qu’il écrit', () => {
    expect(flow('insert', 'n', { spec: automatisme({ kind: 'comment', text: 'x' }, { kind: 'create', typeKey: 'task' }) })).toBeNull();
    expect(flow('insert', 'n', { spec: automatisme({ kind: 'state', to: 'fait' }, { kind: 'create', typeKey: 'risk' }) })).toEqual(manque);
    expect(flow('update', 'f1', { spec: automatisme({ kind: 'create', typeKey: 'risk', title: 'Autre' }) })).toEqual(manque);
    expect(judge(author({ pilotage: 'edit' }), row('insert', 'flows', ['n'], { id: 'n', project_id: P, spec: automatisme({ kind: 'comment', text: 'x' }) }))).toMatchObject({ code: 'right' });
    expect(judge(author({ pilotage: 'edit' }), row('insert', 'flows', ['n'], { id: 'n', project_id: P, spec: automatisme({ kind: 'remind', text: 'x' }) }))).toBeNull();
  });
  it('« sinon » compte comme le reste ; préparer un message ne demande que le pilotage', () => {
    const spec = JSON.stringify({ typeKey: 'task', then: [{ kind: 'remind', text: 'x' }], otherwise: [{ kind: 'create', typeKey: 'risk' }] });
    expect(flow('insert', 'n', { spec })).toEqual(manque);
    expect(judge(author({ pilotage: 'edit' }), row('insert', 'flows', ['n'], { id: 'n', project_id: P, spec: automatisme({ kind: 'message', subject: 'x', body: 'x' }) }))).toBeNull();
    expect(flow('insert', 'n', { spec: '{"typeKey":"task","then":[],"otherwise":3}' })).toEqual({ code: 'unexpected', table: 'flows' });
  });
  it('le remettre en service aussi, mais pas l’arrêter', () => {
    expect(flow('update', 'f1', { enabled: 1 })).toEqual(manque);
    expect(flow('update', 'f1', { enabled: 0 })).toBeNull();
    expect(flow('update', 'f1', { name: 'Suite' })).toBeNull();
    const efface = author({ pilotage: 'delete' });
    expect(judge(efface, change('flows', 'f1', { removed_at: 'd' }))).toBeNull();
    expect(judge(efface, change('flows', 'f1', { removed_at: null }))).toEqual(manque);
  });
  it('de même pour les règles, les boutons et les répétitions d’un tableau, selon ses cartes', () => {
    const neuf = (who: LotAuthor, table: string, cells: Record<string, TeamValue>) => judge(who, row('insert', table, ['n'], { id: 'n', project_id: P, ...cells }));
    const regle = (view_key: string, kind: string) => ({ view_key, spec: JSON.stringify({ when: {}, only: [], then: [{ kind }] }) });
    expect(neuf(pilote, 'automation_rules', regle('cartes', 'comment'))).toBeNull();
    expect(neuf(pilote, 'automation_rules', regle('tout', 'comment'))).toEqual(manque);
    expect(neuf(pilote, 'automation_rules', regle('cartes', 'archive'))).toEqual({ code: 'right', missing: [{ rubric: 'taches', right: 'delete' }] });
    expect(neuf(pilote, 'automation_rules', regle('ailleurs', 'comment'))).toMatchObject({ code: 'right' });
    expect(judge(pilote, change('automation_rules', 'r1', { enabled: 0 }))).toBeNull();
    expect(judge(pilote, change('automation_rules', 'r1', { enabled: 1 }))).toMatchObject({ code: 'right' });
    expect(judge(pilote, change('automation_rules', 'r1', { view_key: 'cartes' }))).toEqual({ code: 'unexpected', table: 'automation_rules' });
    const bouton = (target: Record<string, unknown>) => ({ view_key: 'cartes', steps: JSON.stringify({ target, steps: [{ kind: 'done', done: true }] }) });
    expect(neuf(pilote, 'automation_buttons', bouton({ kind: 'card' }))).toBeNull();
    expect(neuf(pilote, 'automation_buttons', bouton({ kind: 'new', template: 'c1', column: 'x' }))).toEqual({ code: 'right', missing: [{ rubric: 'budget', right: 'edit' }] });
    expect(neuf(pilote, 'automation_card_repeats', { template_id: 'c1' })).toEqual({ code: 'right', missing: [{ rubric: 'budget', right: 'edit' }] });
    const serie = (card: string) => judge(pilote, row('insert', 'automation_due_repeats', ['n'], { series: 'n', project_id: P, target_card: card }));
    expect([serie('t1'), serie('r1')]).toEqual([null, manque]);
  });
  it('tout ce qui change un automatisme se juge, sauf l’arrêter, le nommer ou suivre le nouveau nom d’une personne', () => {
    const juge = (cells: Record<string, TeamValue>, table = 'flows', id = 'f1') => judge(pilote, change(table, id, cells));
    for (const cells of [{ enabled: 0, since: '2026-01-01' }, { since: '2000-01-01' }] as Record<string, TeamValue>[]) expect(juge(cells), JSON.stringify(cells)).toEqual(manque);
    expect(juge({ every: 1 }, 'automation_due_repeats', 's1')).toEqual(manque);
    expect(judge(author({ pilotage: 'delete' }), change('flows', 'f1', { removed_at: null }))).toEqual(manque);
    for (const cells of [{ enabled: 0 }, { name: 'Autre', position: 2, updated_at: 'd', updated_by: 'Camille Martin' }, { removed_at: 'd' }] as Record<string, TeamValue>[]) {
      expect(judge(author({ pilotage: 'delete' }), change('flows', 'f1', cells)), JSON.stringify(cells)).toBeNull();
    }
    for (const enabled of [2, '1', -1]) expect(juge({ enabled })).toEqual({ code: 'unexpected', table: 'flows' });
    expect(juge({ paused: 2 }, 'automation_buttons', 'b1')).toEqual({ code: 'unexpected', table: 'automation_buttons' });
    const bouton = (name: string, ...plus: unknown[]) => JSON.stringify({ target: { kind: 'card' }, steps: [{ kind: 'assignee', who: 'person', name }, { kind: 'archive' }, ...plus] });
    expect(juge({ steps: bouton('Dan Leroy') }, 'automation_buttons', 'b1')).toBeNull();
    expect(juge({ steps: bouton('Dan Leroy', { kind: 'archive' }) }, 'automation_buttons', 'b1')).toMatchObject({ code: 'right' });
  });
  it('une ligne retirée ne revient pas par une modification', () => {
    const partie: RightsFacts = { ...facts, seen: () => 'gone' };
    for (const [table, id, cells] of [['flows', 'f1', { name: 'x' }], ['doc_review_reviewers', 'alex', { verdict: 'favorable', inscribed: 0 }], ['labels', 'l1', { name: 'x' }]] as const) {
      expect(judgeLot({ scope: { kind: 'project', id: P, by: BY }, rows: [row('update', table, [id], cells)] }, author({ pilotage: 'delete', documents: 'delete' }), partie), table).toEqual({ code: 'unknown', table });
    }
  });
  it('une ligne dont la création a été refusée n’emporte pas le reste du lot, sauf si rien ne dit ce qu’elle fait', () => {
    const jamais: RightsFacts = { ...facts, seen: () => null };
    const vu = (table: string, id: string) => judgeLot({ scope: { kind: 'project', id: P, by: BY }, rows: [row('update', table, [id], { name: 'x' })] }, author({ pilotage: 'edit', documents: 'edit' }), jamais);
    expect(vu('labels', 'l1')).toBeNull();
    for (const [table, id] of [['flows', 'f1'], ['doc_review_reviewers', 'alex']] as const) expect(vu(table, id)).toEqual({ code: 'unknown', table });
  });
  it('le réglage d’un automatisme s’écrit entier', () => {
    expect(judge(pilote, row('update', 'flows', ['f1'], { enabled: 1 }))).toEqual({ code: 'unexpected', table: 'flows' });
    expect(judge(pilote, row('update', 'automation_rules', ['r1'], { archived_at: null, archived_by: null }))).toEqual({ code: 'unexpected', table: 'automation_rules' });
    const lu = JSON.stringify({ typeKey: 'task', when: {}, only: [], then: [{ kind: 'create', typeKey: 'risk' }], steps: [] });
    expect(judge(pilote, row('insert', 'flows', ['n'], { id: 'n', project_id: P, spec: lu, enabled: 1 }))).toEqual(manque);
  });
  it('une tâche répétée passe à une carte du même type, jamais d’un autre', () => {
    const vers = (target_card: string) => judge(author({ taches: 'edit', risques: 'edit' }), row('update', 'automation_due_repeats', ['s1'], { target_card }));
    expect(vers('t1')).toEqual({ code: 'unexpected', table: 'automation_due_repeats' });
    expect(vers('r1')).toBeNull();
  });
  it('une ligne vidée par une suppression définitive garde son verdict', () => {
    expect(judge(author({ taches: 'edit' }), row('insert', 'board_placements', ['t1', 'cartes'], { item_id: 't1', view_key: null, project_id: P }))).toBeNull();
    const ailleurs: RightsFacts = { ...facts, made: () => false };
    const avance = row('insert', 'automation_due_occurrences', ['o9'], { id: 'o9', project_id: P, series: 's1', card: 't1', next_card: 't2', due_on: null });
    expect(judgeLot({ scope: { kind: 'project', id: P, by: BY }, rows: [avance] }, author({ taches: 'delete' }), ailleurs)).toBeNull();
  });
  it('un tableau ajouté garde ses types, et ses règles les suivent', () => {
    const id = '01a2a717-f948-7010-b96e-413721fb0f9a';
    const cle = `tableau_${id.replaceAll('-', '')}`;
    const tableau = (view_key: string) => row('insert', 'board_extra', [id], { id, project_id: P, view_key, name: 'T', type_keys: '["risk"]' });
    const regle = row('insert', 'automation_rules', ['n'], { id: 'n', project_id: P, view_key: cle, spec: '{"then":[{"kind":"comment"}]}' });
    expect(judge(pilote, tableau(cle))).toBeNull();
    expect(judge(pilote, tableau(cle), regle)).toEqual(manque);
    expect(judge(pilote, tableau('cartes'))).toEqual({ code: 'unexpected', table: 'board_extra' });
  });
  it('un contenu d’automatisme illisible est refusé', () => {
    for (const spec of ['{', '[]', 'null', '{"then":[{}]}', '{"typeKey":"task","then":[null]}', '{"typeKey":"task","then":[{"typeKey":3}]}']) expect(flow('insert', 'n', { spec }), spec).toEqual({ code: 'unexpected', table: 'flows' });
  });
  it('un relecteur donne son visa lui-même ; celui d’une personne hors de l’équipe s’inscrit comme reçu', () => {
    const relit = author({ documents: 'edit' });
    const avis = (who: LotAuthor, id: string, cells: Record<string, TeamValue>) => judge(who, row('update', 'doc_review_reviewers', [id], cells));
    const recu = { verdict: 'favorable', inscribed: 1 };
    expect(avis(relit, 'alex', recu)).toEqual({ code: 'notReviewer' });
    expect(avis(relit, 'alex', { reason: 'x' })).toEqual({ code: 'notReviewer' });
    expect(avis(owner, 'alex', recu)).toBeNull();
    expect(avis(relit, 'moi', { verdict: 'favorable', inscribed: 0 })).toBeNull();
    // Demandé sous un nom qu'il ne porte plus (D-549) : le visa reste le sien.
    expect(avis(relit, 'avant', { verdict: 'favorable', inscribed: 0 })).toBeNull();
    expect(avis(relit, 'dehors', recu)).toBeNull();
    expect(avis(relit, 'dehors', { verdict: 'favorable', inscribed: 0 })).toEqual({ code: 'notReviewer' });
    expect(avis(relit, 'alex', { reviewer_name: 'Camille Martin' })).toEqual({ code: 'unexpected', table: 'doc_review_reviewers' });
    const neuf = (cells: Record<string, TeamValue>) => judge(relit, row('insert', 'doc_review_reviewers', ['n'], { id: 'n', project_id: P, circuit_id: 'v1', reviewer_name: 'Alex\u200b Petit', inscribed: 0, ...cells }));
    expect(neuf({ verdict: null })).toBeNull();
    expect(neuf({ verdict: 'favorable' })).toEqual({ code: 'notReviewer' });
  });
});
