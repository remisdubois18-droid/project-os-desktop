/**
 * MANDAT-AUTONOMIE, tranche l3-5b (D-291 Q26 ; L3.8-e) — fenêtre « Diffuser… » : ranger l'édition comme nouvelle version du porteur
 * d'un document attendu.
 *
 * - Par défaut (PDF, rien de coché) : rien ne change par rapport à l3-5 ; le porteur d'un autre format est dit « non proposé ».
 * - Word : la case « Ranger comme nouvelle version de « Rapport de comité » (document prévu par la méthode) » est proposée, décochée.
 * - Cochée : avertissement avant d'écrire (règle de j2, D-288 lot 2.4), et la phrase de l3-5 (hors avancement) n'est plus dite.
 * - Étapes : le porteur est relu par `documents.get` **avant** l'export ; archivé, autre format ou non porteur : refus, aucun export.
 *
 * Rendu statique (`react-dom/server`, sans DOM) ; l'état de la fenêtre (format, étape, porteur coché) est donné par un double de
 * `useState` pour les trois premiers appels seulement (ceux de `DiffuseDialog`), le reste étant le `useState` réel.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { ProgressReportSummary } from '../../src/core/contracts/api/reports';

(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const S = vi.hoisted(() => ({ states: [] as unknown[] }));
vi.mock('react', async (importOriginal) => {
  const real = await importOriginal<typeof import('react')>();
  const useState = ((init: unknown) => (S.states.length > 0 ? [S.states.shift(), () => undefined] : real.useState(init))) as typeof real.useState;
  return { ...real, default: { ...real, useState }, useState };
});
vi.mock('../../src/renderer/components/permissions', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  permissionFor: async () => 'yes',
  callIfAllowed: () => Promise.resolve(null),
}));

const { DiffuseDialog } = await import('../../src/renderer/features/reports/DiffuseDialog');
const steps = await import('../../src/renderer/features/reports/diffuse-steps');
const { etapes_2_2_0 } = await import('../../src/core/methods/library/etapes-2.2.0');

/** Méthode à étapes (format 2) : documents attendus, dont le premier porte sur le type « document ». */
const def: MethodDefinition = etapes_2_2_0;
const deliverable = def.deliverables![0]!;
const report: ProgressReportSummary = { id: 'r1', projectId: 'p', reportDate: '2027-01-14', weather: 'watch', weatherNote: 'Comité de janvier', createdAt: '', createdBy: 'Claire', updatedAt: '', updatedBy: 'Claire', rev: 3 };
const carrier = { documentId: 'cr1', ref: 'DOC-3', title: 'Rapport de comité', deliverableLabel: deliverable.label, extension: 'docx' };

const LABEL = 'Ranger comme nouvelle version de « Rapport de comité » (document prévu par la méthode)';
const WARNING =
  'Une nouvelle version de « Rapport de comité » sera enregistrée : si ce document a été validé, il apparaît dans « Documents à examiner » ; si la méthode exige le visa de la version courante, le jalon attendra le visa de cette version.';

/** Fenêtre rendue avec l'état donné : format, étape, porteur coché (`null` : rien de coché). */
function dialog(state: [kind: string, chosen?: typeof carrier | null] | null, carriers: (typeof carrier)[] | 'absent' = [carrier], second?: { known: boolean }): string {
  // `[format]` seul : l'étape et le porteur coché sont ceux de la fenêtre (état initial réel).
  S.states = state ? (state.length === 1 ? [state[0]] : [state[0], { kind: 'choose' }, state[1]]) : [];
  // Relance 1 (B1) : `second`, le point a déjà une édition Word rangée dans le porteur `cr1` (seconde diffusion).
  const props = {
    projectId: 'p',
    projectName: 'Tablettes',
    def,
    report,
    annex: second ? { editions: [{ documentId: 'cr1', versionId: 'cr1-v2', version: 2, fileName: 'Rapport Tablettes 2027-01-14.docx', sha256: 'b'.repeat(64), size: 10, at: '' }], addedPieces: [] } : undefined,
    versionable: new Set<string>(second ? ['cr1'] : []),
    ...(second?.known ? { carrierTitles: new Map([['cr1', 'Rapport de comité']]) } : {}),
    onClose: () => undefined,
  };
  const html = renderToStaticMarkup(createElement(DiffuseDialog, carriers === 'absent' ? props : { ...props, carriers }));
  S.states = [];
  return html.replace(/&quot;/g, '"');
}

/** Double de l'API : `documents.get` rend le porteur (fichier Word, ni archivé ni supprimé) sauf réglage contraire. */
function fakeApi(detail: Record<string, unknown> = {}) {
  const calls: string[] = [];
  const call = (async (method: string) => {
    calls.push(method);
    if (method === 'shell.chooseSaveTarget') return { path: '/sortie/r.docx', replaceConfirmed: false };
    if (method === 'documents.get')
      return { item: { id: 'cr1', ref: 'DOC-3', title: 'Rapport de comité', typeKey: deliverable.typeKey, methodElement: deliverable.id, deletedAt: null }, archived: false, workingPath: '/ws/DOC-3.docx', versions: [{ version: 1, fileName: 'DOC-3.docx' }], ...detail };
    if (method === 'report.exportWord') return { fileName: 'r.docx', written: { path: '/sortie/r.docx', size: 10, sha256: 'b'.repeat(64), replaced: false } };
    if (method === 'documents.importVersion') return { item: { id: 'cr1', ref: 'DOC-3', title: 'Rapport de comité' }, versions: [{ id: 'v1', version: 1, sha256: 'a'.repeat(64) }, { id: 'v2', version: 2, sha256: 'b'.repeat(64) }] };
    if (method === 'report.update') return { ...report, rev: 4 };
    throw new Error(`appel inattendu ${method}`);
  }) as unknown as import('../../src/renderer/features/reports/diffuse-steps').Caller;
  return { call, calls };
}
const run = (api: ReturnType<typeof fakeApi>) =>
  steps.diffuseReport(api.call, { projectId: 'p', projectName: 'Tablettes', report, kind: 'word', typeKey: 'document', documentId: 'cr1', carrier: { def, title: 'Rapport de comité' }, sections: async () => [] });

describe('mandat-l3-5b — « Diffuser… » : ranger l’édition dans le porteur d’un document attendu', () => {
  it('par défaut (PDF) : aucune case ; le porteur Word est dit « non proposé » ; phrases de l3-5 inchangées', () => {
    const page = dialog(null);
    expect(page).not.toContain('data-diffuse-carrier=');
    expect(page).toContain('« Rapport de comité » : non proposé (sans fichier ou autre format).');
    expect(page).toContain('le fichier sera rangé comme nouveau document « Document » du projet.');
    expect(page).toContain('Ce n’est pas un document prévu par la méthode');
    expect(page).not.toContain(WARNING);
  });

  it('Word : la case est proposée, décochée ; rien ne change tant qu’elle n’est pas cochée', () => {
    const page = dialog(['word', null]);
    expect(page).toContain(LABEL);
    expect(page).toMatch(/<input type="checkbox"[^>]*data-diffuse-carrier="cr1"[^>]*>/);
    expect(page).not.toMatch(/<input type="checkbox"[^>]*checked=""/);
    expect(page).not.toContain('non proposé');
    expect(page).toContain('Ce n’est pas un document prévu par la méthode');
    expect(page).not.toContain(WARNING);
  });

  it('Word choisi, état initial réel de la fenêtre : la case n’est pas cochée (défaut de l3-5)', () => {
    const page = dialog(['word']);
    expect(page).toContain(LABEL);
    expect(page).not.toMatch(/<input type="checkbox"[^>]*checked=""/);
    expect(page).toContain('data-diffuse-place="new"');
    expect(page).not.toContain(WARNING);
  });

  it('Word, case cochée : avertissement avant d’écrire ; la phrase « hors avancement » n’est plus dite', () => {
    const page = dialog(['word', carrier]);
    expect(page).toMatch(/<input type="checkbox"(?=[^>]*checked="")[^>]*data-diffuse-carrier="cr1"[^>]*>/);
    expect(page).toContain(WARNING);
    expect(page).toContain('data-diffuse-carrier-warning');
    expect(page).toContain('Format Word (DOCX) : le fichier sera rangé comme nouvelle version de « Rapport de comité » (document prévu par la méthode).');
    expect(page).not.toContain('Ce n’est pas un document prévu par la méthode');
    expect(steps.carrierWarningText('Rapport de comité')).toBe(WARNING);
  });

  it('porteur coché puis format changé (PDF) : la case n’est plus proposée et rien n’est coché', () => {
    const page = dialog(['pdf', carrier]);
    expect(page).not.toContain(WARNING);
    expect(page).toContain('« Rapport de comité » : non proposé (sans fichier ou autre format).');
  });

  it('porteur coché puis retiré de la liste par une relecture (archivé ailleurs) : il reste coché et dit, jamais un retour silencieux au nouveau document', () => {
    const page = dialog(['word', carrier], []);
    expect(page).toMatch(/<input type="checkbox"(?=[^>]*checked="")[^>]*data-diffuse-carrier="cr1"[^>]*>/);
    expect(page).toContain('data-diffuse-place="carrier"');
    expect(page).toContain(WARNING);
    expect(page).not.toContain('nouveau document');
  });

  it('relance 1 (B1) : seconde diffusion au même format, rien de coché — le porteur est repris, case cochée et grisée, avertissement', () => {
    const page = dialog(['word'], [carrier], { known: true });
    expect(page).toMatch(/<input type="checkbox"(?=[^>]*checked="")(?=[^>]*disabled="")[^>]*data-diffuse-carrier-locked="cr1"[^>]*>/);
    expect(page).toContain('Rangée comme nouvelle version de « Rapport de comité » (déjà choisi pour ce point)');
    expect(page).toContain(WARNING);
    expect(page).toContain('data-diffuse-place="carrier"');
    expect(page).not.toContain('Ce n’est pas un document prévu par la méthode');
    expect(page).not.toContain('Une nouvelle version ne change ni l’état du document');
    // Une seule case pour ce porteur (pas de seconde case « Ranger comme nouvelle version… »).
    expect(page).not.toContain(LABEL);
  });

  it('relance 1 (B1) : seconde diffusion sans le droit de ranger une version — nouveau document, et c’est dit', () => {
    const page = dialog(['word'], [], { known: true });
    expect(page).not.toMatch(/<input type="checkbox"/);
    expect(page).toContain('data-diffuse-place="new"');
    expect(page).toContain(steps.carrierWithoutRightText('Rapport de comité'));
    expect(page).not.toContain(WARNING);
    const t = steps.editionTarget({ annex: { editions: [{ documentId: 'cr1', versionId: 'v', version: 2, fileName: 'r.docx', sha256: '', size: 1, at: '' }], addedPieces: [] }, kind: 'word', versionable: new Set(['cr1']), carriers: [], carrierTitles: new Map([['cr1', 'Rapport de comité']]), chosen: null });
    expect(t).toEqual({ documentId: null, carrier: null, locked: false, carrierWithoutRight: 'Rapport de comité' });
  });

  it('relance 1 (B1) : seconde diffusion d’une édition hors porteur — comportement de l3-4b (nouvelle version du même document, sans case)', () => {
    const page = dialog(['word'], [carrier], { known: false });
    expect(page).not.toContain('data-diffuse-carrier-locked');
    expect(page).toContain('data-diffuse-place="version"');
  });

  it('aucun porteur (sans droit, ou aucun lu) : la fenêtre est celle de l3-5', () => {
    expect(dialog(['word', null], [])).toBe(dialog(['word', null], 'absent'));
    expect(dialog(['word', null], [])).not.toContain('Rapport de comité');
  });

  it('étapes : le porteur est relu avant l’export, puis l’édition devient sa nouvelle version, puis elle est rattachée', async () => {
    const api = fakeApi();
    const out = await run(api);
    expect(out).toMatchObject({ kind: 'done', stored: { documentId: 'cr1', version: 2 } });
    expect(api.calls).toEqual(['shell.chooseSaveTarget', 'documents.get', 'report.exportWord', 'documents.importVersion', 'report.update']);
  });

  it.each([
    ['archivé', { archived: true }],
    ['supprimé', { item: { id: 'cr1', ref: 'DOC-3', title: 'Rapport de comité', typeKey: deliverable.typeKey, methodElement: deliverable.id, deletedAt: '2027-01-14T10:00:00Z' } }],
    ['d’un autre format', { workingPath: '/ws/DOC-3.pdf', versions: [{ version: 1, fileName: 'DOC-3.pdf' }] }],
    ['sans fichier', { workingPath: null, versions: [] }],
    ['dont la copie de travail a été modifiée hors de l’application (relance 1)', { workingCopy: 'modified' }],
    ['qui ne porte plus le document attendu', { item: { id: 'cr1', ref: 'DOC-3', title: 'Rapport de comité', typeKey: deliverable.typeKey, methodElement: null, deletedAt: null } }],
  ])('porteur %s au moment de l’envoi : refus avant l’export', async (_what, detail) => {
    const api = fakeApi(detail);
    const out = await run(api);
    expect(out.kind).toBe('failed');
    expect((out as { message: string }).message).toContain('« Rapport de comité » ne peut plus recevoir l’édition');
    expect(api.calls).toEqual(['shell.chooseSaveTarget', 'documents.get']);
  });

  it('porteur devenu illisible au moment de l’envoi : refus avant l’export, sans nommer le document lu', async () => {
    const api = fakeApi();
    const failing = (async (m: string, prm: unknown) => (m === 'documents.get' ? Promise.reject(new Error('Accès refusé.')) : (api.call as (a: string, b: unknown) => Promise<unknown>)(m, prm))) as unknown as typeof api.call;
    const out = await steps.diffuseReport(failing, { projectId: 'p', projectName: 'Tablettes', report, kind: 'word', typeKey: 'document', documentId: 'cr1', carrier: { def, title: 'Rapport de comité' }, sections: async () => [] });
    expect(out.kind).toBe('failed');
    expect((out as { message: string }).message).toContain('Le document coché ne peut plus recevoir l’édition : il n’a pas pu être relu.');
    expect((out as { message: string }).message).not.toContain('Rapport de comité');
    expect(api.calls).not.toContain('report.exportWord');
  });

  it('droits relus à l’envoi : le compte n’a plus le droit — refus avant toute relecture et tout export', async () => {
    const api = fakeApi();
    const out = await steps.diffuseReport(api.call, { projectId: 'p', projectName: 'Tablettes', report, kind: 'word', typeKey: 'document', documentId: 'cr1', carrier: { def, title: 'Rapport de comité', allowed: async () => false }, sections: async () => [] });
    expect(out.kind).toBe('failed');
    expect((out as { message: string }).message).toContain('votre compte n’a plus le droit');
    expect(api.calls).toEqual(['shell.chooseSaveTarget']);
    const ok = fakeApi();
    expect((await steps.diffuseReport(ok.call, { projectId: 'p', projectName: 'Tablettes', report, kind: 'word', typeKey: 'document', documentId: 'cr1', carrier: { def, title: 'Rapport de comité', allowed: async () => true }, sections: async () => [] })).kind).toBe('done');
  });
});
