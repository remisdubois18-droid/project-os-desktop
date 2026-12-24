/** Adaptateurs du renvoi (D-589), cœur pur : requêtes exactes, refus dits, adresses fermées. */
import { describe, expect, it } from 'vitest';
import { PROVIDED_DESCRIPTORS } from '../../src/core/connectors/descriptors/index';
import { WRITEBACK_ADAPTERS, recordCells, requestUrl, sameLabels, writebackAdapterOf, type ColumnChange, type WriteKind } from '../../src/core/connectors/writeback';

const ch = (column: string, kind: WriteKind, text: string, over: Partial<ColumnChange> = {}): ColumnChange => ({ column, kind, text, before: '', ref: null, ...over });
const ctx = (params: Record<string, string> = {}, filters: Record<string, string> = {}) => ({ params, filters });
const of = (id: string) => writebackAdapterOf(id)!;

describe('registre', () => {
  it('chaque adaptateur sert un descripteur fourni, dont il connaît les colonnes ; GLPI n’a pas d’adaptateur', () => {
    for (const a of WRITEBACK_ADAPTERS)
      for (const id of a.descriptors) {
        const labels = PROVIDED_DESCRIPTORS.find((d) => d.id === id)!.records.columns.map((c) => c.label);
        for (const c of [...a.columns.map((x) => x.column), ...Object.keys(a.notOffered)]) expect(labels, `${id} : ${c}`).toContain(c);
      }
    expect(PROVIDED_DESCRIPTORS.filter((d) => d.id.includes('glpi')).every((d) => writebackAdapterOf(d.id) === null)).toBe(true);
  });
});

describe('adresses', () => {
  it('segments encodés, jamais « .. » ni vide', () => {
    expect(requestUrl('https://outil.test/api', { method: 'GET', path: ['projects', 'a/b', 'x?y'] })).toBe('https://outil.test/api/projects/a%2Fb/x%3Fy');
    for (const bad of ['..', '.', '']) expect(requestUrl('https://outil.test', { method: 'GET', path: ['a', bad] })).toBeNull();
  });
});

describe('requêtes', () => {
  it('Jira : champs puis transition offerte, sans formulaire de préférence ; absente, refusée', () => {
    const changes = [ch('Titre', 'text', 'T'), ch('Statut', 'status', 'Livré', { ref: '12' })];
    const offered = { transitions: [{ id: '4', hasScreen: true, to: { name: 'Livré' } }, { id: '5', hasScreen: false, to: { name: 'Livré' } }, { id: '6', isAvailable: false, to: { name: 'Livré' } }] };
    const p = of('jira-cloud-issues').update(ctx(), '7', {}, changes, offered);
    expect(p.steps.map((s) => [s.request.method, s.request.path.slice(3).join('/'), s.request.body])).toEqual([['PUT', 'issue/7', { fields: { summary: 'T' } }], ['POST', 'issue/7/transitions', { transition: { id: '5' } }]]);
    expect(of('jira-cloud-issues').update(ctx(), '7', {}, changes, { transitions: [] })).toMatchObject({ steps: [{ columns: ['Titre'] }], refused: [{ column: 'Statut' }] });
  });
  it('OpenProject et Azure : rien ne part sans la révision relue', () => {
    const c = [ch('Titre', 'text', 'T')];
    expect(of('openproject-work-packages').update(ctx(), '1', {}, c, null)).toMatchObject({ steps: [], refused: [{ column: 'Titre' }] });
    expect(of('openproject-work-packages').update(ctx(), '1', { lockVersion: 4 }, c, null).steps[0]!.request.body).toEqual({ lockVersion: 4, subject: 'T' });
    const azure = of('azure-devops-server-work-items');
    expect(azure.update(ctx({ project: 'P' }), '1', {}, c, null).steps).toEqual([]);
    expect(azure.update(ctx({ project: 'P' }, { 'api-version': '6.0' }), '1', { rev: 9 }, c, null).steps[0]!.request).toMatchObject({
      contentType: 'application/json-patch+json', query: { 'api-version': '6.0' }, body: [{ op: 'test', path: '/rev', value: 9 }, { op: 'add', path: '/fields/System.Title', value: 'T' }],
    });
  });
  it('GitLab : étiquettes ajoutées et retirées une à une, jamais remplacées en bloc', () => {
    const p = of('gitlab-project-issues').update(ctx({ project: 'g/p' }), '1', { lock_version: 2 }, [ch('Étiquettes', 'labels', 'a; c', { before: 'a; b' })], null);
    expect(p.steps[0]!.request.body).toEqual({ add_labels: 'c', remove_labels: 'b', lock_version: 2 });
  });
  it('Trello : l’heure de l’échéance est gardée ; date vidée', () => {
    const t = of('trello-board-cards');
    const due = (raw: unknown, text: string) => (t.update(ctx(), 'abcdefgh', raw, [ch('Échéance', 'date', text)], null).steps[0]!.request.body as { due: unknown }).due;
    expect(due({ due: '2026-10-01T08:30:00.000Z' }, '2026-10-02')).toBe('2026-10-02T08:30:00.000Z');
    expect(due({ due: null }, '2026-10-02')).toBe('2026-10-02T12:00:00.000Z');
    expect(due({ due: null }, '')).toBeNull();
  });
  it('GitHub : un nom qui n’est pas un identifiant de compte n’est jamais envoyé', () => {
    expect(of('github-repo-issues').update(ctx({ owner: 'o', repo: 'r' }), '1', { assignees: [] }, [ch('Responsable', 'login', 'Camille Essai')], null)).toMatchObject({ steps: [], refused: [{ column: 'Responsable' }] });
  });
});

it('enregistrement écarté par la lecture (carte archivée) : pas de cellules ; étiquettes comparées sans ordre', () => {
  const trello = PROVIDED_DESCRIPTORS.find((d) => d.id === 'trello-board-cards')!;
  expect(recordCells(trello, { id: 'a', name: 'x', closed: true })).toBeNull();
  expect(recordCells(trello, { id: 'a', name: 'x', closed: false })!.cells.get('Titre')).toBe('x');
  expect(sameLabels('a; b', 'b;a')).toBe(true);
  expect(sameLabels('a; b', 'a')).toBe(false);
});
