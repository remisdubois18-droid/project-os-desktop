/**
 * Mandat D-288, tranche j4b (S04-c ; D-297, D-298, D-301) — écrans, rendu statique (`renderToStaticMarkup`), lectures simulées.
 * - Encart « Visas » : rôle au moment du visa et délégation (« rôle « Suppléant » au moment du visa ; par délégation de Marie Martin
 *   (« Responsable du budget »), absence du 10/12 au 20/12 ; visa du 19/12, inscrit le 21/12 ») ; visa sans relevé : « rôle
 *   d'aujourd'hui : … » ; relecteur sans visa : son rôle d'aujourd'hui, comme avant.
 * - Inscription d'un visa reçu : champ « Date du visa reçu » (aujourd'hui par défaut), refus dit sans fermer le formulaire ; paramètres
 *   envoyés (date seulement si elle n'est pas aujourd'hui ; relevé calculé par la règle unique).
 * - « Documents à fournir » : « Fourni (version 2) — visé par Luc Petit pour Marie Martin, absence du 10/12 au 20/12 » ; refus dit avec
 *   l'endroit où agir.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DocReviewCircuit, DocReviewList, DocReviewReviewer } from '../../src/core/contracts/api/docReviews';
import type { Item, ProjectRoleAbsence, ProjectRoleView } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { evidenceFactsOf } from '../../src/core/domain/obligations';
import { phasesMethod } from '../../src/core/methods/builtin';

type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const mocks = vi.hoisted(() => ({ queries: [] as unknown[], n: 0 }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: () => ({ data: mocks.queries.length ? mocks.queries[mocks.n++ % mocks.queries.length] : undefined, loading: false, error: null, reload: () => undefined }),
}));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, info: () => undefined, error: () => undefined }) }));

const { VisaPanelView } = await import('../../src/renderer/features/docreviews/VisaPanelView');
const { checkVisaDraft, emptyVisaDraft, receivedOnHint, reviewerRoleText, visaParams } = await import('../../src/renderer/features/docreviews/visa-model');
const { ExpectedDocuments, whereToProvide } = await import('../../src/renderer/features/projects/ExpectedDocuments');
type Props = Parameters<typeof VisaPanelView>[0];

beforeEach(() => {
  mocks.queries = [];
  mocks.n = 0;
});

const ABSENCE: ProjectRoleAbsence = {
  id: 'abs1',
  from: '2026-12-10',
  to: '2026-12-20',
  holder: { person: 'Marie Martin', accountId: null },
  delegates: [{ roleKey: 'suppleant', label: 'Suppléant', person: 'Luc Petit', accountId: null }],
};
function ROLE(key: string, label: string, person: string | null, o: Partial<ProjectRoleView> = {}): ProjectRoleView {
  return { key, label, description: null, person, accountId: null, inMethod: true, phases: [], ...o };
}
const ROLES = (suppleant = 'Luc Petit') => [ROLE('resp_budget', 'Responsable du budget', 'Marie Martin', { absences: [{ ...ABSENCE, state: 'past' }] }), ROLE('suppleant', 'Suppléant', suppleant)];
const LUC_RELEVE = {
  roles: [{ key: 'suppleant', label: 'Suppléant' }],
  delegations: [{ roleKey: 'resp_budget', label: 'Responsable du budget', holder: 'Marie Martin', from: '2026-12-10', to: '2026-12-20', asKey: 'suppleant', asLabel: 'Suppléant' }],
};
const reviewer = (o: Partial<DocReviewReviewer>): DocReviewReviewer => ({
  id: 'r1', position: 0, accountId: null, name: 'Luc Petit', verdict: null, reason: null, inscribed: false, source: null, givenByName: null, givenAt: null, changeCause: null, canGive: false, canInscribe: false, canChange: false, ...o,
});
const circuit = (o: Partial<DocReviewCircuit>): DocReviewCircuit => ({
  id: 'c1', documentId: 'd1', version: 2, versionId: 'v2', dueOn: null, state: 'open', openedByName: 'Claire', openedAt: new Date(2026, 11, 5, 9).toISOString(), endedByName: null, endedAt: null, rev: 1, reviewers: [], ...o,
});
const INSCRIT_21 = new Date(2026, 11, 21, 10).toISOString();
const luc = (o: Partial<DocReviewReviewer> = {}) =>
  reviewer({ id: 'r-luc', verdict: 'favorable', inscribed: true, source: 'courriel du 19/12', givenByName: 'Claire', givenAt: INSCRIT_21, receivedOn: '2026-12-19', givenAs: LUC_RELEVE, ...o });
const list = (...reviewers: DocReviewReviewer[]): DocReviewList => ({ documentId: 'd1', team: false, circuits: [circuit({ reviewers })] });
const props = (o: Partial<Props> = {}): Props => ({
  list: list(luc()), versions: [{ id: 'v1', version: 1 }, { id: 'v2', version: 2 }], currentVersion: 2, canWrite: true, people: null, mode: { kind: 'idle' }, busy: false, error: null, fieldError: null, notice: null, onMode: () => undefined, onSubmit: () => undefined, ...o,
});
const html = (o: Partial<Props> = {}) => renderToStaticMarkup(createElement(VisaPanelView, props(o)));
const roleLine = (h: string, id: string) => h.match(new RegExp(`data-testid="visa-reviewer-${id}"[^>]*>.*?data-testid="visa-reviewer-role">([^<]*)</span>`))?.[1] ?? null;

describe('encart « Visas » : rôle au moment du visa (D-298), délégation (D-297), deux dates (D-301)', () => {
  it('visa reçu de Luc : rôle au moment du visa, délégation et deux dates, dans l’élément du rôle', () => {
    expect(roleLine(html({ roles: ROLES() }), 'r-luc')).toBe(
      'rôle « Suppléant » au moment du visa ; par délégation de Marie Martin (« Responsable du budget »), absence du 10/12 au 20/12 ; visa du 19/12, inscrit le 21/12',
    );
  });

  it('un mois plus tard, « Suppléant » passé à Paul : l’encart dit toujours ce que Luc tenait ; rôles non lus : pareil', () => {
    const attendu = roleLine(html({ roles: ROLES() }), 'r-luc');
    expect(roleLine(html({ roles: ROLES('Paul Durand') }), 'r-luc')).toBe(attendu);
    expect(roleLine(html({ roles: null }), 'r-luc')).toBe(attendu);
  });

  it('visa sans relevé (d’avant cette tranche) : « rôle d’aujourd’hui : … », dit comme tel ; relecteur sans visa : son rôle, comme avant', () => {
    const ancien = reviewer({ id: 'r-ancien', name: 'Luc Petit', verdict: 'favorable', inscribed: true, source: 'papier', givenByName: 'Claire', givenAt: INSCRIT_21 });
    const attente = reviewer({ id: 'r-attente', position: 1, name: 'Marie Martin' });
    const h = html({ roles: ROLES(), list: list(ancien, attente) });
    expect(roleLine(h, 'r-ancien')).toBe('rôle d’aujourd’hui : « Suppléant »');
    expect(roleLine(h, 'r-attente')).toBe('rôle « Responsable du budget »');
    expect(h).not.toContain('(s)');
    expect(h).not.toContain('absente');
  });

  it('formulaire d’inscription : champ « Date du visa reçu », aujourd’hui par défaut ; refus dit dans le formulaire resté ouvert', () => {
    const draft = emptyVisaDraft(undefined, '2026-12-21');
    expect(draft.receivedOn).toBe('2026-12-21');
    // Relance 2, R1 : visa reçu inscrit le jour même (21/12, aucune date déclarée) : le champ part du jour local de l'inscription.
    const memeJour = luc({ receivedOn: undefined });
    expect(emptyVisaDraft(memeJour, '2026-12-22').receivedOn).toBe('2026-12-21');
    expect(receivedOnHint(memeJour)).toBe('date du visa reçu : 21/12/2026');
    // Visa posé par un compte : aucune date de visa reçu.
    expect(emptyVisaDraft(luc({ receivedOn: undefined, inscribed: false, accountId: 'acc' }), '2026-12-22').receivedOn).toBe('2026-12-22');
    expect(receivedOnHint(luc({ receivedOn: undefined, inscribed: false }))).toBeNull();
    // Relance 1, R2 : changer un visa reçu daté du 19/12 part de sa date déclarée (corriger la source ne le sort pas de l'absence).
    expect(emptyVisaDraft(luc(), '2026-12-22').receivedOn).toBe('2026-12-19');
    expect(receivedOnHint(luc())).toBe('date du visa reçu : 19/12/2026');
    const change = html({ list: list(luc({ canChange: true })), mode: { kind: 'visa', action: 'change', reviewerId: 'r-luc', draft: emptyVisaDraft(luc(), '2026-12-22') } });
    expect(change).toMatch(/<input id="visa-received-on" type="date" data-testid="visa-received-on"[^>]* value="2026-12-19"\/>/);
    expect(change).toContain('Gardée telle quelle (date du visa reçu : 19/12/2026)');
    // Changement sans toucher la date : elle est renvoyée telle quelle.
    expect(visaParams('change', 'r-luc', { ...emptyVisaDraft(luc(), '2026-12-22'), cause: 'faute dans la source', source: 'courriel du 19/12 (Luc Petit)' }, true, { today: '2026-12-22' })).toMatchObject({ receivedOn: '2026-12-19' });
    const open = list(reviewer({ id: 'r-luc', canInscribe: true }));
    const h = html({ list: open, mode: { kind: 'visa', action: 'inscribe', reviewerId: 'r-luc', draft } });
    expect(h).toContain('id="visa-received-on-label"');
    expect(h).toContain('Date du visa reçu');
    expect(h).toMatch(/<input id="visa-received-on" type="date" data-testid="visa-received-on"[^>]* value="2026-12-21"\/>/);
    const issue = checkVisaDraft('inscribe', { ...draft, source: 'courriel', receivedOn: '2026-12-22' }, false, { today: '2026-12-21', openedOn: '2026-12-05' });
    expect(issue).toEqual({ path: 'receivedOn', message: 'La date du visa reçu (22/12/2026) est dans le futur : saisissez le jour où le visa a été donné.' });
    const refused = html({ list: open, mode: { kind: 'visa', action: 'inscribe', reviewerId: 'r-luc', draft: { ...draft, receivedOn: '2026-12-22' } }, fieldError: issue });
    expect(refused).toContain('data-testid="visa-form"');
    expect(refused).toContain('est dans le futur');
    // Visa posé dans Project OS (relecteur avec compte) : aucune date déclarée.
    expect(html({ list: list(reviewer({ id: 'r-luc', accountId: 'acc', canGive: true })), mode: { kind: 'visa', action: 'give', reviewerId: 'r-luc', draft: emptyVisaDraft() } })).not.toContain('visa-received-on');
  });

  it('paramètres envoyés : date déclarée seulement si ce n’est pas aujourd’hui ; jamais le rôle (calculé par le service, relance 1 R1)', () => {
    const draft = { ...emptyVisaDraft(undefined, '2026-12-21'), source: 'courriel du 19/12', receivedOn: '2026-12-19' };
    expect(visaParams('inscribe', 'r-luc', draft, true, { today: '2026-12-21' })).toEqual({ reviewerId: 'r-luc', verdict: 'favorable', source: 'courriel du 19/12', receivedOn: '2026-12-19' });
    expect(visaParams('inscribe', 'r-luc', { ...draft, receivedOn: '2026-12-21' }, true, { today: '2026-12-21' })).toEqual({ reviewerId: 'r-luc', verdict: 'favorable', source: 'courriel du 19/12' });
    expect(visaParams('give', 'r-luc', emptyVisaDraft(), false, { today: '2026-12-21' })).toEqual({ reviewerId: 'r-luc', verdict: 'favorable' });
    expect(reviewerRoleText(luc({ givenAs: undefined, receivedOn: undefined }), null)).toBeNull();
  });
});

describe('« Documents à fournir » : la note de délégation, par l’aide unique', () => {
  function methode(): MethodDefinition {
    const d: Souple = structuredClone(phasesMethod);
    d.key = 'user.j4b';
    d.formatVersion = 2;
    d.projectRoles = [{ key: 'resp_budget', label: 'Responsable du budget' }, { key: 'suppleant', label: 'Suppléant' }];
    d.objectTypes.push({ key: 'delib', label: 'Délibération', pluralLabel: 'Délibérations', refPrefix: 'DEL', traits: ['document'], workflow: d.objectTypes[0].workflow, fields: [] });
    const point = { id: 'pt_arbitrage', label: 'Arbitrage budgétaire', level: 'required', deciderRole: 'resp_budget', approval: 'reserved', delegateRoles: ['suppleant'], checks: [] };
    d.phases = d.phases.map((ph: Souple, i: number) => (i === 0 ? { ...ph, points: [point] } : ph));
    d.deliverables = [{ id: 'doc_delib', label: 'Délibération budgétaire', phase: d.phases[0].key, point: 'pt_arbitrage', typeKey: 'delib', obligation: 'required', evidence: { level: 'visa', visaRoles: ['resp_budget'] } }];
    return d as MethodDefinition;
  }
  const render = (r: Partial<DocReviewReviewer>) => {
    const def = methode();
    const done = def.workflows.find((w) => w.key === def.objectTypes[0]!.workflow)!.states.find((s) => s.category === 'done')!.key;
    const it = { id: 'd1', ref: 'DEL-1', title: 'Délibération budgétaire', typeKey: 'delib', methodElement: 'doc_delib', state: done, deletedAt: null, rev: 3, fields: {} } as unknown as Item;
    const facts = evidenceFactsOf({ versions: [{}, {}], currentVersion: 2, lastValidatedVersion: 2 }, [{ version: 2, state: 'open', reviewers: [luc(r)] }]);
    mocks.queries = [{ expected: undefined, roles: ROLES() }, { documents: new Map([['d1', facts]]), details: new Map() }, new Map()];
    const ctx = { project: { id: 'p1', rev: 1, status: 'active' }, method: { definition: def }, items: [it], openItem: () => undefined } as Souple;
    return renderToStaticMarkup(createElement(ExpectedDocuments, { ctx, phaseKey: def.phases[0]!.key }));
  };

  it('visa de Luc daté du 19/12, inscrit le 21/12 : « Fourni (version 2) — visé par Luc Petit pour Marie Martin, absence du 10/12 au 20/12 »', () => {
    const h = render({});
    expect(h).toContain('data-expected-document="provided"');
    expect(h).toContain('Fourni (version 2)<span data-evidence-notes="true"> — visé par Luc Petit pour Marie Martin, absence du 10/12 au 20/12</span>');
  });

  it('visa de Luc daté du 21/12 : à fournir, refus dit et endroit où agir', () => {
    const h = render({ receivedOn: undefined });
    expect(h).toContain('data-expected-document="missing"');
    expect(h).toContain('visa de Luc Petit (« Suppléant ») du 21/12, hors de l’absence de Marie Martin (du 10/12 au 20/12) : il ne vaut pas pour « Responsable du budget »');
    expect(h).toContain(whereToProvide(['delegation']));
    expect(whereToProvide(['delegation'])).toBe('vérifiez l’absence du titulaire et ses délégataires prévus dans « Rôles du projet », ou demandez le visa du titulaire');
  });
});
