/** D-535 : accepter ou refuser un lot de changements d'après le droit de son auteur. */
import { describe, expect, it } from 'vitest';
import type { TeamRow, TeamValue } from '../../src/core/contracts/team';
import type { TeamProfileCells } from '../../src/core/team/profiles';
import { judgeLot, projectKey, refusalMessage, type LotAuthor, type ProjectRight, type RightsFacts } from '../../src/core/team/rights/judge';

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
  'labels/l1': { project_id: P },
  'label_assignments/r1,l1': { project_id: P },
  'automation_due_occurrences/o1': { project_id: P, card: 't1', next_card: 't2' },
  'board_archived_cards/t1': { project_id: P },
  'events/e1': { project_id: P, actor_id: 'membre-2' },
  'links/k1': { project_id: P, from_id: 't1', to_id: 'r1' },
  'links/k2': { project_id: P, from_id: 't1', to_id: 'away' },
  'meeting_minutes/n1': { meeting_id: 'm1' },
  'trash/x': {},
};
const facts: RightsFacts = {
  value: (table, key, column) => {
    if (table === 'items') return column === 'project_id' ? (ITEMS[String(key[0])]?.[1] ?? null) : (ITEMS[String(key[0])]?.[0] ?? null);
    return ROWS[`${table}/${key.join(',')}`]?.[column] ?? null;
  },
  itemType: (id) => ITEMS[id]?.[0] ?? null,
  projectMethod: (id) => (id === P ? { key: 'm', version: '1.0.0' } : null),
  typeTraits: () => TYPES,
};

const author = (cells: TeamProfileCells, more: Partial<Pick<ProjectRight, 'owner'> & Pick<LotAuthor, 'personId' | 'admin'>> = {}): LotAuthor => ({
  memberId: ME,
  personId: more.personId ?? 'fiche-1',
  name: 'Camille Martin',
  admin: more.admin ?? false,
  projects: new Map([[HERE, { owner: more.owner ?? false, cells }]]),
});
const row = (kind: TeamRow['kind'], table: string, key: TeamRow['key'], cells: Record<string, TeamValue> = {}): TeamRow => ({ kind, table, key, cells: Object.entries(cells).map(([column, value]) => ({ column, value })) });
const judge = (who: LotAuthor, ...rows: TeamRow[]) => judgeLot({ scope: { kind: 'project', id: P, by: BY }, rows }, who, facts);
const judgeTime = (who: LotAuthor, ...rows: TeamRow[]) => judgeLot({ scope: { kind: 'time', id: P, by: BY }, rows }, who, facts);
const newItem = (id: string, type: string, more: Record<string, TeamValue> = {}) => row('insert', 'items', [id], { id, project_id: P, type_key: type, deleted_at: null, ...more });
const owner = author({}, { owner: true });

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
  it('juge un lien sur ses deux bouts, et le retire avec la Suppression', () => {
    const link = row('insert', 'links', ['k'], { id: 'k', project_id: P, from_id: 't1', to_id: 'r1' });
    expect(judge(edits, link)).toEqual({ code: 'right', missing: [{ rubric: 'risques', right: 'edit' }] });
    expect(judge(author({ taches: 'edit', risques: 'edit' }), link)).toBeNull();
    expect(judge(author({ taches: 'edit', risques: 'edit' }), row('delete', 'links', ['k1']))).toMatchObject({ code: 'right' });
    expect(judge(author({ taches: 'delete' }), row('delete', 'links', ['k2']))).toBeNull();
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
  it('ne laisse déposer en Lecture qu’une trace signée, seule', () => {
    const trace = row('insert', 'events', ['e'], { id: 'e', project_id: P, actor_id: ME });
    expect(judge(author({}), trace)).toBeNull();
    expect(judge(author({}), trace, row('insert', 'automation_runs', ['a'], { id: 'a', project_id: P }))).toEqual({ code: 'readOnly' });
    expect(judge(author({}), row('insert', 'events', ['e'], { id: 'e', project_id: P, actor_id: 'membre-2' }))).toEqual({ code: 'notYours' });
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
  it('traite un texte long comme une valeur inconnue', () => {
    const large = (column: string): TeamRow => ({ kind: 'update', table: 'items', key: ['t1'], cells: [{ column, large: 'a'.repeat(64) }] });
    expect(judge(author({ taches: 'edit' }), large('fields'))).toBeNull();
    expect(judge(author({ taches: 'edit' }), large('deleted_at'))).toMatchObject({ code: 'right' });
    expect(judge(owner, { kind: 'update', table: 'events', key: ['e1'], cells: [{ column: 'data', large: 'a'.repeat(64) }] })).toEqual({ code: 'unexpected', table: 'events' });
  });
  it('refuse un projet qui n’est pas ouvert à la personne', () => {
    expect(judgeLot({ scope: { kind: 'project', id: OTHER, by: BY }, rows: [] }, owner, facts)).toEqual({ code: 'noAccess' });
  });
});

describe('au nom de qui', () => {
  const edits = author({ taches: 'edit' });
  it('ne laisse écrire le Journal et les commentaires qu’en son nom', () => {
    const event = (actor: string) => row('insert', 'events', ['e'], { id: 'e', project_id: P, actor_id: actor });
    expect(judge(edits, event(ME))).toBeNull();
    expect(judge(edits, event('membre-2'))).toEqual({ code: 'notYours' });
    expect(judge(author({}, { admin: true }), event('membre-2'))).toEqual({ code: 'notYours' });
    expect(judge(owner, event('avant-l-equipe'))).toBeNull();
    expect(judge(edits, row('update', 'card_comments', ['mine'], { deleted_at: 'd' }))).toBeNull();
    expect(judge(edits, row('update', 'card_comments', ['theirs'], { text: 'x' }))).toEqual({ code: 'notYours' });
    expect(judge(owner, row('update', 'card_comments', ['theirs'], { deleted_at: 'd' }))).toBeNull();
  });
  it('ne laisse jamais retirer ou réécrire une ligne du Journal', () => {
    expect(judge(owner, row('delete', 'events', ['e1']))).toEqual({ code: 'unexpected', table: 'events' });
    expect(judge(owner, row('update', 'events', ['e1'], { data: '{"a":1}' }))).toEqual({ code: 'unexpected', table: 'events' });
    expect(judge(owner, row('update', 'events', ['e1'], { changes: '[]', data: '{"purged":"x"}' }))).toBeNull();
    expect(judge(edits, row('update', 'events', ['e1'], { changes: '[]', data: '{"purged":"x"}' }))).toEqual({ code: 'owner' });
    expect(judge(owner, row('update', 'meeting_minutes', ['n1'], { html: 'x' }))).toEqual({ code: 'unexpected', table: 'meeting_minutes' });
  });
  it('laisse chacun noter ses temps, et une autre personne les valider', () => {
    const entry = (person: string) => row('insert', 'timesheets_entries', ['t1', person, '2026-01-05'], { project_id: P, quantity: 1 });
    const visa = (person: string) => row('insert', 'timesheets_visas', [P, person, 'a', 'b'], { state: 'approved' });
    expect(judgeTime(edits, entry('fiche-1'))).toBeNull();
    expect(judgeTime(edits, entry('fiche-2'))).toMatchObject({ code: 'right', missing: [{ rubric: 'temps' }] });
    expect(judgeTime(author({ temps: 'edit' }), entry('fiche-2'), visa('fiche-2'))).toBeNull();
    expect(judgeTime(author({ temps: 'delete' }), visa('fiche-1'))).toEqual({ code: 'ownVisa' });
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
  const occurrence = (next: string) => row('insert', 'automation_due_occurrences', ['o'], { id: 'o', project_id: P, card: 't1', next_card: next });
  it('archiver demande la Suppression, avancer une tâche répétée la Modification (D-279)', () => {
    expect(judge(edits, archive)).toEqual({ code: 'right', missing: [{ rubric: 'taches', right: 'delete' }] });
    expect(judge(edits, archive, occurrence('n'), newItem('n', 'task'))).toBeNull();
    // La carte suivante doit être créée par ce lot, et du même type.
    expect(judge(edits, archive, occurrence('t2'))).toMatchObject({ code: 'right' });
    expect(judge(author({ taches: 'edit', autres: 'edit' }), archive, occurrence('n'), newItem('n', 'misc'))).toMatchObject({ code: 'right' });
  });
  it('annuler cette avance la remet en Modification', () => {
    const back = row('delete', 'board_archived_cards', ['t1']);
    expect(judge(edits, back)).toMatchObject({ code: 'right' });
    expect(judge(edits, back, row('update', 'automation_due_occurrences', ['o1'], { undone: 1 }), row('insert', 'board_archived_cards', ['t2'], { item_id: 't2', project_id: P }))).toBeNull();
  });
  it('la suppression définitive demande la Suppression sur tous les éléments, et emporte leurs lignes', () => {
    const everything: TeamProfileCells = { pilotage: 'delete', taches: 'delete', risques: 'delete', decisions: 'delete', budget: 'delete', reunions: 'delete', documents: 'delete', autres: 'delete' };
    const lot = [
      row('insert', 'trash_purges', ['x'], { id: 'x', project_id: P }),
      row('purge', 'items', ['t1']),
      row('purge', 'meeting_minutes', ['n1']),
      row('update', 'events', ['e1'], { changes: '[]', data: '{"purged":"x"}' }),
    ];
    expect(judge(author(everything), ...lot)).toBeNull();
    expect(judge(author({ ...everything, budget: 'edit' }), ...lot)).toEqual({ code: 'right', missing: [{ rubric: 'budget', right: 'delete' }] });
    expect(judge(author(everything), row('purge', 'items', ['t1']))).toEqual({ code: 'unexpected', table: 'items' });
  });
});

describe('portée de l’équipe', () => {
  const team = (who: LotAuthor, r: TeamRow) => judgeLot({ scope: { kind: 'team' }, rows: [r] }, who, facts);
  const admin = author({}, { admin: true });
  const edits = author({ taches: 'edit' });
  it('réserve les méthodes : ajout au responsable d’un projet, retrait à l’administrateur', () => {
    const add = row('insert', 'method_versions', ['m', 2], { method_key: 'm', version: 2 });
    expect(team(owner, add)).toBeNull();
    expect(team(edits, add)).toEqual({ code: 'admin' });
    expect(team(owner, row('delete', 'method_versions', ['m', 2]))).toEqual({ code: 'admin' });
    expect(team(admin, row('delete', 'method_versions', ['m', 2]))).toBeNull();
    expect(team(admin, row('insert', 'items', ['n'], {}))).toEqual({ code: 'unexpected', table: 'items' });
  });
  it('laisse chacun dire ses jours, et la liste des personnes à qui la tient', () => {
    const day = (person: string) => row('insert', 'workcal_person_days', ['d'], { id: 'd', person });
    expect(team(edits, day('Camille Martin'))).toBeNull();
    expect(team(edits, day('Alex Petit'))).toEqual({ code: 'people' });
    expect(team(owner, day('Alex Petit'))).toBeNull();
    expect(team(owner, row('delete', 'people', ['f']))).toEqual({ code: 'admin' });
  });
});

describe('phrases du refus', () => {
  it('nomme les rubriques et reste courte', () => {
    expect(refusalMessage(judge(author({ taches: 'edit' }), row('update', 'items', ['c1'], { title: 'x' }), row('update', 'items', ['r1'], { deleted_at: 'd' }))!)).toBe(
      'Ce geste demande la Suppression sur « Risques », et la Modification sur « Budget ». Demandez à la personne responsable du projet.',
    );
  });
});
