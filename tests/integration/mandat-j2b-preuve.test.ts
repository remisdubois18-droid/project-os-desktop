/**
 * Mandat D-288, tranche j2b (vague 4) — sur l'application réelle (dossier temporaire, poste seul D-289).
 *
 * (a) D-291, Q14 : l'auteur d'une méthode exclut le visa « Favorable avec réserves » pour le « PV de recette » (visas du Sponsor sur
 *     la version courante). Claire, cheffe de projet, inscrit le visa reçu de Marie Martin « avec réserves » : le jalon est refusé et
 *     le manque est dit ; seule l'exception justifiée reste possible. Le visa est changé en « Favorable » (BAO-21, ancien visa gardé) :
 *     le jalon passe et la version est gardée avec la décision. Même scénario sans le membre (méthode 1.0.0) : le jalon passe, comme
 *     avant. `reserves` au niveau « version » : la méthode est refusée. La comparaison des versions dit « preuve exigée modifiée ».
 * (b) D-291, Q23 : la Note de cadrage de doc-b3 a 13 sections « à rédiger » ; une V2 où deux sections sont rédigées en a 11 ; le
 *     nombre ne bloque pas le jalon.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { NativeDocument, NativeEditBlock } from '../../src/core/contracts/api/documents';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { DeliverableEvidence } from '../../src/core/contracts/method-v2';
import { sectionsToWriteOf } from '../../src/core/documents/sources';
import { diffMethods } from '../../src/core/domain/method-diff';
import { phasesMethod } from '../../src/core/methods/builtin';
import { services_2_2_0 } from '../../src/core/methods/library/services-2.2.0';
import { createDeliverable } from '../../src/renderer/features/documents/create-deliverable-steps';
import type { StepCall } from '../../src/renderer/features/documents/example-model-steps';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Refus = { code: string; message: string; details?: unknown };

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
});
afterEach(() => env.cleanup());

const KEY = 'user.j2b_reserves';
const CHECK = 'Documents obligatoires fournis';
const refus = (x: Promise<unknown>): Promise<Refus> => x.then(() => { throw new Error('appel accepté'); }, (e: Refus) => e);
const VISA: DeliverableEvidence = { level: 'visa', visaRoles: ['sponsor'] };
const EXCLU: DeliverableEvidence = { ...VISA, reserves: 'excluded' };

function methode(evidence: DeliverableEvidence | undefined, version = '1.0.0'): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = KEY;
  d.version = version;
  d.name = 'Méthode de recette';
  d.formatVersion = 2;
  d.projectRoles = [{ key: 'sponsor', label: 'Sponsor' }];
  d.workflows.push({
    key: 'pv',
    label: 'Cycle des procès-verbaux',
    initial: 'brouillon',
    states: [
      { key: 'brouillon', label: 'Brouillon', category: 'todo' },
      { key: 'a_valider', label: 'À valider', category: 'active' },
      { key: 'valide', label: 'Validé', category: 'done' },
    ],
  });
  d.objectTypes.push({ key: 'pv', label: 'Procès-verbal', pluralLabel: 'Procès-verbaux', refPrefix: 'PV', traits: ['document'], workflow: 'pv', fields: [] });
  d.phases = [
    { key: 'recette', label: 'Recette', exit: { id: 'go_mep', label: 'Go MEP', derogable: true, checks: [] } },
    { key: 'exploitation', label: 'Exploitation', exit: { id: 'fin', label: 'Fin', checks: [] } },
  ];
  d.deliverables = [{ id: 'doc_pv', label: 'PV de recette', phase: 'recette', typeKey: 'pv', obligation: 'required', ...(evidence ? { evidence } : {}) }];
  return d as MethodDefinition;
}

const item = async (id: string): Promise<Json> => (await app.call('items.get', { id })) as Json;
const etat = async (id: string, to: string) => app.call('items.transition', { id, rev: (await item(id)).rev, to });
const rev = async (id: string) => (await app.call('projects.get', { id })).project.rev as number;
const docCheck = async (id: string): Promise<Json> => ((await app.call('phases.overview', { projectId: id })) as Json).checks.find((c: Json) => c.message === CHECK);
const sortir = async (id: string, kind = 'approved', comment?: string) => app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey: 'recette', kind, ...(comment ? { comment } : {}) } as never);
const proofEvent = (projectId: string): Json | undefined => {
  const row = app.requireSession().db.get<{ data: string }>(`SELECT data FROM events WHERE project_id = ? AND action = 'milestone_proof' ORDER BY seq DESC LIMIT 1`, projectId);
  return row ? (JSON.parse(row.data) as Json) : undefined;
};
const decisions = (projectId: string) => app.requireSession().db.all<{ kind: string }>('SELECT kind FROM milestone_decisions WHERE project_id = ? ORDER BY rowid', projectId).map((r) => r.kind);

/** Claire prépare le Go MEP : PV de recette en version 2, validé, visa reçu de Marie Martin (Sponsor) sur la version 2. */
/** Projet et premier fichier du PV, produit par un modèle (génération sur l'élément qui porte le document). */
async function pvGenere(evidence: DeliverableEvidence | undefined): Promise<{ id: string; pv: Json }> {
  await app.call('methods.importDefinition', { definition: methode(evidence) });
  const id = (await app.call('projects.create', { name: 'Portail usagers fictif', methodKey: KEY })).id;
  const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Modele-PV.docx'), p('Procès-verbal de recette'), 'PV'), name: 'PV', methodKey: KEY, typeKey: 'pv' });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  const pv = (await app.call('items.create', { projectId: id, typeKey: 'pv', title: 'PV de recette', methodElement: 'doc_pv' } as never)) as Json;
  await app.call('documents.generate', { projectId: id, templateId: t.id, documentId: pv.id });
  return { id, pv };
}

async function goMep(evidence: DeliverableEvidence | undefined, verdict: 'favorable' | 'favorable_with_reserves' | 'unfavorable') {
  const { id, pv } = await pvGenere(evidence);
  await app.call('phases.assignRole', { projectId: id, roleKey: 'sponsor', person: 'Marie Martin' });
  const v2 = (await app.call('documents.importVersion', { documentId: pv.id, sourcePath: writeDocx(join(env.root, 'PV2.docx'), p('Procès-verbal de recette, corrigé'), 'PV') })).versions.find((v) => v.version === 2)!;
  await etat(pv.id, 'valide');
  const list = await app.call('docReview.open', { documentId: pv.id, versionId: v2.id, version: 2, reviewers: [{ accountId: null, name: 'Marie Martin' }] });
  const reviewerId = list.circuits[0]!.reviewers[0]!.id;
  await app.call('docReview.inscribeVisa', { reviewerId, verdict, ...(verdict === 'favorable' ? {} : { reason: 'Deux anomalies mineures à corriger' }), source: 'courriel du 7 décembre' });
  return { id, pv, reviewerId };
}

describe('j2b (a) — « Un visa « Favorable avec réserves » ne suffit pas » (D-291, Q14)', () => {
  it('visa avec réserves : jalon refusé, manque dit ; changé en « Favorable » : le jalon passe, version gardée, ancien visa dans l’historique', async () => {
    const w = await goMep(EXCLU, 'favorable_with_reserves');
    const check = await docCheck(w.id);
    expect(check).toMatchObject({ ok: false });
    expect(check.detail).toBe('0 sur 1 fourni. Manquant : « PV de recette » (visa de Marie Martin (« Sponsor ») avec réserves sur la version 2 : la méthode demande un visa favorable sans réserve).');
    expect((await refus(sortir(w.id))).code).toBe('VALIDATION');
    expect(decisions(w.id)).toEqual([]);

    await app.call('docReview.changeVisa', { reviewerId: w.reviewerId, verdict: 'favorable', cause: 'Anomalies corrigées, confirmé par Marie Martin', source: 'courriel du 9 décembre' });
    expect(await docCheck(w.id)).toMatchObject({ ok: true, detail: '1 sur 1 fourni.' });
    await sortir(w.id);
    expect(decisions(w.id)).toEqual(['approved']);
    expect(proofEvent(w.id)!.evidence).toEqual([{ deliverableId: 'doc_pv', label: 'PV de recette', level: 'visa', documentId: w.pv.id, version: 2 }]);
    // BAO-21 : l'ancien visa et la cause du changement restent dans l'historique du document.
    const changed = app.requireSession().db.all<{ action: string; data: string }>(`SELECT action, data FROM events WHERE entity_id = ? OR data LIKE ? ORDER BY seq`, w.pv.id, `%${w.reviewerId}%`);
    expect(changed.some((e) => e.data.includes('favorable_with_reserves') && e.data.includes('Anomalies corrigées'))).toBe(true);
  });

  it('seule l’exception justifiée reste possible tant que le visa porte des réserves', async () => {
    const w = await goMep(EXCLU, 'favorable_with_reserves');
    await sortir(w.id, 'derogation', 'Go MEP accordé par le comité, réserves suivies');
    expect(decisions(w.id)).toEqual(['derogation']);
  });

  it('« Défavorable » ne fait jamais preuve, avec ou sans l’option', async () => {
    const w = await goMep(EXCLU, 'unfavorable');
    expect((await docCheck(w.id)).detail).toContain('visa défavorable de Marie Martin');
  });

  it('méthode sans le membre (comportement d’avant) : le visa avec réserves suffit, le jalon passe', async () => {
    const w = await goMep(VISA, 'favorable_with_reserves');
    expect(await docCheck(w.id)).toMatchObject({ ok: true, detail: '1 sur 1 fourni.' });
    await sortir(w.id);
    expect(proofEvent(w.id)!.evidence[0]).toMatchObject({ level: 'visa', version: 2 });
  });

  it('« reserves » au niveau « version » : la méthode est refusée, avec un message qui nomme le document', async () => {
    const r = await refus(app.call('methods.importDefinition', { definition: methode({ level: 'version', reserves: 'excluded' }) }));
    expect(r.code).toBe('VALIDATION');
    expect(JSON.stringify(r)).toContain('Le document « PV de recette » règle le visa « Favorable avec réserves » sans exiger de visa');
  });

  it('aperçu de migration (MigrationPanel : comparaison des versions lues par methods.get) : « preuve exigée modifiée » ; le projet migré exige alors un visa sans réserve', async () => {
    const w = await goMep(VISA, 'favorable_with_reserves');
    expect(await docCheck(w.id)).toMatchObject({ ok: true });
    await app.call('methods.importDefinition', { definition: methode(EXCLU, '1.1.0') });
    // Le projet resté en 1.0.0 ne change pas.
    expect((await app.call('projects.get', { id: w.id })).project.methodVersion).toBe('1.0.0');
    expect(await docCheck(w.id)).toMatchObject({ ok: true });
    // Ce que l'écran de migration compare : les deux définitions publiées, lues par l'API.
    const before = (await app.call('methods.get', { key: KEY, version: '1.0.0' })).definition;
    const after = (await app.call('methods.get', { key: KEY, version: '1.1.0' })).definition;
    expect(JSON.stringify(diffMethods(before, after))).toContain('preuve exigée modifiée');
    await app.call('projects.migrate', { id: w.id, rev: await rev(w.id), toVersion: '1.1.0' } as never);
    expect((await app.call('projects.get', { id: w.id })).project.methodVersion).toBe('1.1.0');
    expect((await docCheck(w.id)).detail).toContain('avec réserves sur la version 2 : la méthode demande un visa favorable sans réserve');
  });
});

/* ------------------------------------------------------------------ (b) Sections « à rédiger » */

const stepCall = ((m: string, x: unknown) => app.call(m as never, x as never)) as StepCall;
const after = (doc: NativeDocument, heading: string) => doc.blocks.findIndex((b) => b.kind === 'heading' && b.text === heading) + 1;

describe('j2b (b) — sections « à rédiger » de la Note de cadrage (D-291, Q23)', () => {
  it('13 sections en version 1 ; deux rédigées en version 2 : 11 ; le jalon passe quand même (rien ne bloque)', async () => {
    const def: Souple = structuredClone(services_2_2_0);
    def.key = 'user.services_j2b';
    def.name = 'Services (preuve)';
    def.deliverables.find((d: Json) => d.id === 'doc_fiche_service').evidence = { level: 'version' };
    await app.call('methods.importDefinition', { definition: def });
    const id = (await app.call('projects.create', { name: 'Messagerie fictive', code: 'SVC', methodKey: def.key, fields: { chef_projet: 'Claire Exemple' } })).id;
    const r = await createDeliverable(stepCall, { libraryKey: 'generique.note_cadrage', def, docTypeKey: 'document', writeRefusal: null });
    expect(r).toMatchObject({ ok: true });
    if (!r.ok) return;
    const fiche = (await app.call('items.create', { projectId: id, typeKey: 'document', title: 'Note de cadrage', methodElement: 'doc_fiche_service' } as never)) as Json;
    await app.call('documents.generate', { projectId: id, templateId: r.templateId, documentId: fiche.id });
    const doc = await app.call('documents.readNative', { documentId: fiche.id });
    expect(sectionsToWriteOf(doc)).toBe(13);

    const edits: NativeEditBlock[] = doc.blocks.map((_, i) => ({ kind: 'keep', from: i }));
    for (const [heading, text] of [['Contexte', 'Remplacer le relais de messagerie fictif.'], ['Besoin et objectifs', 'Un relais maintenu, sans coupure.']] as const) {
      const i = after(doc, heading);
      edits[i] = { kind: 'text', text, from: i };
    }
    await app.call('documents.saveNativeVersion', { documentId: fiche.id, baseVersion: 1, blocks: edits });
    expect(sectionsToWriteOf(await app.call('documents.readNative', { documentId: fiche.id }))).toBe(11);
    // La version 1 garde ses 13 sections (lecture d'une version désignée).
    const v1 = (await app.call('documents.get', { documentId: fiche.id })).versions.find((v) => v.version === 1)!;
    expect(sectionsToWriteOf(await app.call('documents.readNative', { documentId: fiche.id, versionId: v1.id }))).toBe(13);

    // M7 : le passage n'est pas bloqué par les sections ; la version 2 validée fait preuve.
    await app.call('items.transition', { id: fiche.id, rev: (await item(fiche.id)).rev, to: 'valide' });
    const check = ((await app.call('phases.overview', { projectId: id })) as Json).checks.find((c: Json) => c.message === CHECK);
    expect(check).toMatchObject({ ok: true });
    expect(JSON.stringify(check)).not.toContain('rédiger');
  });

  it('panne : version altérée sur le disque — la lecture échoue, aucun nombre (jamais 0) ; le reste ne change pas', async () => {
    const { id, pv } = await pvGenere({ level: 'file' });
    const got = await app.call('documents.get', { documentId: pv.id });
    const { writeFileSync } = await import('node:fs');
    writeFileSync(got.versions[0]!.absolutePath, 'altéré');
    const read = await app.call('documents.readNative', { documentId: pv.id }).then((d) => sectionsToWriteOf(d), () => null);
    expect(read).toBeNull();
    await etat(pv.id, 'valide');
    expect(await docCheck(id)).toMatchObject({ ok: true });
  });
});
