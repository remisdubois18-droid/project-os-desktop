/**
 * Mandat D-288, tranche s24a — encart « Visas » : le rôle du projet que tient chaque relecteur est dit à côté de son visa, dans un
 * élément à part (`visa-reviewer-role`). Rôles non lus (`null`) : l'encart est celui d'avant, au caractère près. Lecture des rôles
 * par l'aperçu des droits (`callIfAllowed`) : sans droit, aucun appel de `phases.overview`, rôles `null` ; une panne ne dit rien.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DocReviewCircuit, DocReviewList, DocReviewReviewer } from '../../src/core/contracts/api/docReviews';
import type { ProjectRoleView } from '../../src/core/contracts/entities';

const mocks = vi.hoisted(() => ({ decisions: new Map<string, string>(), invoked: [] as string[], fail: false }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
vi.mock('../../src/renderer/components/permissions', async (orig) => ({
  ...(await orig<object>()),
  callIfAllowed: async (method: string) => {
    if ((mocks.decisions.get(method) ?? 'no') !== 'yes') return null;
    mocks.invoked.push(method);
    if (mocks.fail) throw new Error('lecture impossible');
    return { roles: [ROLE('rssi', 'RSSI', 'Paul Durand')] };
  },
}));

// Un appel direct (sans l'aperçu des droits) serait vu ici : il ne doit jamais partir.
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: async (method: string) => {
    mocks.invoked.push(`call:${method}`);
    return { roles: [ROLE('rssi', 'RSSI', 'Paul Durand')] };
  },
}));

const { VisaPanelView } = await import('../../src/renderer/features/docreviews/VisaPanelView');
const { loadVisaRoles } = await import('../../src/renderer/features/docreviews/VisaPanel');
type Props = Parameters<typeof VisaPanelView>[0];

function ROLE(key: string, label: string, person: string | null, o: Partial<ProjectRoleView> = {}): ProjectRoleView {
  return { key, label, description: null, person, accountId: null, inMethod: true, phases: [], ...o };
}
const reviewer = (o: Partial<DocReviewReviewer>): DocReviewReviewer => ({
  id: 'r1', position: 0, accountId: null, name: 'Paul Durand', verdict: null, reason: null, inscribed: false, source: null, givenByName: null, givenAt: null, changeCause: null, canGive: false, canInscribe: false, canChange: false, ...o,
});
const circuit = (o: Partial<DocReviewCircuit>): DocReviewCircuit => ({
  id: 'c1', documentId: 'd1', version: 2, versionId: 'v2', dueOn: null, state: 'closed', openedByName: 'Claire', openedAt: '2026-12-12T09:00:00.000Z', endedByName: 'Claire', endedAt: '2026-12-12T10:00:00.000Z', rev: 2, reviewers: [], ...o,
});
const list: DocReviewList = {
  documentId: 'd1',
  team: false,
  circuits: [
    circuit({ id: 'c1', reviewers: [reviewer({ id: 'r-paul', verdict: 'favorable', inscribed: true, source: 'courriel du 12/12', givenByName: 'Claire', givenAt: '2026-12-12T09:30:00.000Z' })] }),
    circuit({ id: 'c2', state: 'open', endedAt: null, endedByName: null, rev: 1, reviewers: [reviewer({ id: 'r-sophie', name: 'Sophie Bernard', canInscribe: true }), reviewer({ id: 'r-claire', position: 1, name: 'Claire' })] }),
  ],
};
const ROLES = [ROLE('rssi', 'RSSI', 'Paul Durand'), ROLE('metier', 'Référent métier', 'Sophie Bernard')];
const props = (o: Partial<Props> = {}): Props => ({
  list, versions: [{ id: 'v1', version: 1 }, { id: 'v2', version: 2 }], currentVersion: 2, canWrite: true, people: null, mode: { kind: 'idle' }, busy: false, error: null, fieldError: null, notice: null, onMode: () => undefined, onSubmit: () => undefined, ...o,
});
const html = (o: Partial<Props> = {}) => renderToStaticMarkup(createElement(VisaPanelView, props(o)));
/** Contenu d'une ligne de relecteur (rendu statique). */
const line = (h: string, id: string) => h.match(new RegExp(`<li[^>]*data-testid="visa-reviewer-${id}"[^>]*>(.*?)</li>`))?.[1] ?? '';

describe('encart « Visas » : le rôle du relecteur est dit sur sa ligne', () => {
  it('rôle « RSSI » sur la ligne de Paul Durand (circuit clos), « Référent métier » sur celle de Sophie Bernard (circuit ouvert), rien pour Claire', () => {
    const h = html({ roles: ROLES });
    // Mandat D-288, j4b (D-298) : visa donné sans relevé (visa d'avant) — le rôle d'aujourd'hui, dit comme tel. Avant : « rôle « RSSI » ».
    expect(line(h, 'r-paul')).toContain('<span class="small doc-visas-detail" data-testid="visa-reviewer-role">rôle d’aujourd’hui : « RSSI »</span>');
    expect(line(h, 'r-paul')).not.toContain('Référent métier');
    expect(line(h, 'r-sophie')).toContain('data-testid="visa-reviewer-role">rôle « Référent métier »</span>');
    expect(line(h, 'r-claire')).not.toContain('visa-reviewer-role');
    // Le texte existant du visa ne change pas : le rôle est un élément à part.
    expect(line(h, 'r-paul')).toMatch(/^<span>Visa de Paul Durand : Favorable, inscrit sur ce poste par Claire \(nom du profil\) le [^<]+, source : courriel du 12\/12<\/span><span class="small doc-visas-detail"/);
    expect(h).not.toContain('(s)');
  });

  it('rôles non lus (null ou absents) : rendu identique à celui d’avant ; aucun rôle trouvé : identique aussi', () => {
    const avant = html();
    expect(avant).not.toContain('visa-reviewer-role');
    expect(html({ roles: null })).toBe(avant);
    expect(html({ roles: [ROLE('rssi', 'RSSI', 'Jean Dupont')] })).toBe(avant);
    expect(html({ roles: [ROLE('rssi', 'RSSI', 'Paul Durand', { inMethod: false })] })).toBe(avant);
  });
});

describe('loadVisaRoles : lecture des rôles par l’aperçu des droits', () => {
  beforeEach(() => {
    mocks.decisions = new Map();
    mocks.invoked = [];
    mocks.fail = false;
  });

  it('sans droit sur phases.overview : aucun appel, rôles null', async () => {
    expect(await loadVisaRoles('p1')).toBeNull();
    expect(mocks.invoked).toEqual([]);
  });

  it('avec le droit : les rôles du projet', async () => {
    mocks.decisions.set('phases.overview', 'yes');
    expect(await loadVisaRoles('p1')).toEqual([ROLE('rssi', 'RSSI', 'Paul Durand')]);
    expect(mocks.invoked).toEqual(['phases.overview']);
  });

  it('panne de la lecture : rôles null, jamais d’erreur (les visas restent montrés)', async () => {
    mocks.decisions.set('phases.overview', 'yes');
    mocks.fail = true;
    expect(await loadVisaRoles('p1')).toBeNull();
  });
});
