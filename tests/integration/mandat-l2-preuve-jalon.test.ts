/**
 * Mandat D-288, lot 2 point 4 — preuve exigée au jalon (L2.4-a à L2.4-i), sur l'application réelle (dossier temporaire).
 *
 * Méthode d'essai au format 2 : une sorte « Procès-verbal » de trait `document` (Brouillon → À valider → Validé, « Abandonné »), un
 * rôle de projet « Sponsor », une étape « Cadrage » dont la sortie demande le document attendu « PV de recette ». Chaque essai règle
 * la preuve exigée (`evidence`) : absente (déclaration simple, comportement d'avant), pièce, version identifiée, visas nominatifs sur
 * la version courante ou sur la version validée. La pièce est produite par un modèle (génération sur l'élément qui porte le document)
 * et les versions suivantes par import ; les visas par le circuit BAO-21 (comptes d'un espace d'équipe simulé sur un poste, ou visa
 * reçu inscrit sur un poste seul).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { DeliverableEvidence } from '../../src/core/contracts/method-v2';
import { phasesMethod } from '../../src/core/methods/builtin';
import { INCOMPLETE_CHECK } from '../../src/core/domain/phases';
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

const KEY = 'user.preuve_jalon';
const CHECK = 'Documents obligatoires fournis';
const refus = (x: Promise<unknown>): Promise<Refus> => x.then(() => { throw new Error('appel accepté'); }, (e: Refus) => e);

function methode(evidence: DeliverableEvidence | undefined, version = '1.0.0', tweak?: (d: Souple) => void): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = KEY;
  d.version = version;
  d.name = 'Méthode à preuve';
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
      { key: 'abandonne', label: 'Abandonné', category: 'cancelled' },
    ],
  });
  d.objectTypes.push({ key: 'pv', label: 'Procès-verbal', pluralLabel: 'Procès-verbaux', refPrefix: 'PV', traits: ['document'], workflow: 'pv', fields: [] });
  d.phases = [
    { key: 'cadrage', label: 'Cadrage', exit: { id: 'sortie_cadrage', label: 'Validation du cadrage', derogable: true, checks: [] } },
    { key: 'realisation', label: 'Réalisation', exit: { id: 'sortie_real', label: 'Fin de réalisation', checks: [] } },
  ];
  d.deliverables = [{ id: 'doc_pv', label: 'PV de recette', phase: 'cadrage', typeKey: 'pv', obligation: 'required', ...(evidence ? { evidence } : {}) }];
  tweak?.(d);
  return d as MethodDefinition;
}

async function projet(evidence: DeliverableEvidence | undefined, tweak?: (d: Souple) => void): Promise<{ id: string; templateId: string }> {
  await app.call('methods.importDefinition', { definition: methode(evidence, '1.0.0', tweak) });
  const id = (await app.call('projects.create', { name: 'Recette réseau école', methodKey: KEY })).id;
  const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Modele-PV.docx'), p('Procès-verbal de recette'), 'PV'), name: 'PV', methodKey: KEY, typeKey: 'pv' });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  return { id, templateId: t.id };
}
const item = async (id: string): Promise<Json> => (await app.call('items.get', { id })) as Json;
const porteur = async (projectId: string): Promise<Json> => (await app.call('items.create', { projectId, typeKey: 'pv', title: 'PV de recette', methodElement: 'doc_pv' } as never)) as Json;
const etat = async (id: string, to: string): Promise<Json> => {
  const it = await item(id);
  return (await app.call('items.transition', { id, rev: it.rev, to })) as Json;
};
const generer = (projectId: string, templateId: string, documentId: string) => app.call('documents.generate', { projectId, templateId, documentId });
let n = 0;
const nouvelleVersion = (documentId: string) => app.call('documents.importVersion', { documentId, sourcePath: writeDocx(join(env.root, `V${++n}.docx`), p(`Procès-verbal corrigé ${n}`), 'PV') });
const rev = async (id: string) => (await app.call('projects.get', { id })).project.rev as number;
const vue = async (id: string): Promise<Json> => (await app.call('phases.overview', { projectId: id })) as Json;
const docCheck = async (id: string): Promise<Json> => (await vue(id)).checks.find((c: Json) => c.message === CHECK);
const sortir = async (id: string, kind = 'approved', comment?: string) => app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey: 'cadrage', kind, ...(comment ? { comment } : {}) } as never);
const decisionEvent = (projectId: string): Json | undefined => {
  const row = app.requireSession().db.get<{ data: string }>(`SELECT data FROM events WHERE project_id = ? AND action = 'milestone_decided' ORDER BY seq DESC LIMIT 1`, projectId);
  return row ? (JSON.parse(row.data) as Json) : undefined;
};
/** Ligne d'historique de la version qui fait preuve (genre `document_proof`, module Documents ; relecture de j2, D-267). */
const proofEvent = (projectId: string): Json | undefined => {
  const row = app.requireSession().db.get<{ data: string; entity_kind: string }>(`SELECT data, entity_kind FROM events WHERE project_id = ? AND action = 'milestone_proof' ORDER BY seq DESC LIMIT 1`, projectId);
  return row ? { ...(JSON.parse(row.data) as Json), entityKind: row.entity_kind } : undefined;
};
const decisions = (projectId: string) => Number(app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM milestone_decisions WHERE project_id = ?', projectId)!.n);

describe('L2.4-b et L2.4-i — sans réglage de preuve : la déclaration simple, comme avant', () => {
  it('un PV « Validé » sans aucun fichier suffit ; le texte du prérequis est celui d’avant ; la décision ne porte pas de preuve', async () => {
    const { id } = await projet(undefined);
    expect(await docCheck(id)).toMatchObject({ ok: false, detail: '0 sur 1 fourni. Manquant : « PV de recette ».' });
    const pv = await porteur(id);
    await etat(pv.id, 'valide');
    expect(await docCheck(id)).toMatchObject({ ok: true, detail: '1 sur 1 fourni.' });
    await sortir(id);
    const data = decisionEvent(id)!;
    expect(data.evidence).toBeUndefined();
    expect(data.summary).toBe('Jalon « Validation du cadrage » : validé');
    expect(proofEvent(id)).toBeUndefined();
  });

  it('une nouvelle version de la méthode qui exige une pièce ne change pas un projet resté sur la version publiée avant', async () => {
    const { id } = await projet(undefined);
    const pv = await porteur(id);
    await etat(pv.id, 'valide');
    await app.call('methods.importDefinition', { definition: methode({ level: 'file' }, '1.1.0') });
    const p = (await app.call('projects.get', { id })).project;
    expect(p.methodVersion).toBe('1.0.0');
    expect(await docCheck(id)).toMatchObject({ ok: true, detail: '1 sur 1 fourni.' });
  });
});

describe('L2.4-a — la preuve se règle dans la méthode ; la validation refuse un réglage incohérent', () => {
  it('rôle inconnu, visa sans rôle, sorte sans fichier : refus à l’import, avec un message qui nomme le document', async () => {
    const roleInconnu = methode({ level: 'visa', visaRoles: ['comite'] });
    expect((await refus(app.call('methods.importDefinition', { definition: roleInconnu }))).code).toBe('VALIDATION');
    const sansRole = methode({ level: 'visa', visaRoles: [] });
    const r = await refus(app.call('methods.importDefinition', { definition: sansRole }));
    expect(JSON.stringify(r)).toContain('nommez au moins un rôle de projet');
    const sorteSansFichier: Souple = methode({ level: 'file' });
    sorteSansFichier.deliverables[0].typeKey = 'livrable';
    expect(JSON.stringify(await refus(app.call('methods.importDefinition', { definition: sorteSansFichier })))).toContain('ne porte pas de fichier');
    const visasSansNiveau = methode({ level: 'version', visaRoles: ['sponsor'] });
    expect((await refus(app.call('methods.importDefinition', { definition: visasSansNiveau }))).code).toBe('VALIDATION');
    // Relecture de j2 (M3) : un rôle cité deux fois est refusé à l'import, avec le message qui le dit.
    const doublon = await refus(app.call('methods.importDefinition', { definition: methode({ level: 'visa', visaRoles: ['sponsor', 'sponsor'] }) }));
    expect(doublon.code).toBe('VALIDATION');
    expect(JSON.stringify(doublon)).toContain('cite deux fois le même rôle de visa');
  });
});

describe('L2.4-c — pièce obligatoire', () => {
  it('« Validé » sans fichier ne suffit plus : refus qui dit « aucun fichier déposé » ; après génération, passage permis et version gardée', async () => {
    const { id, templateId } = await projet({ level: 'file' });
    const pv = await porteur(id);
    await etat(pv.id, 'valide');
    expect(await docCheck(id)).toMatchObject({ ok: false, detail: '0 sur 1 fourni. Manquant : « PV de recette » (aucun fichier déposé).' });
    const r = await refus(sortir(id));
    expect(r.code).toBe('VALIDATION');
    expect(JSON.stringify(r.details)).toContain(CHECK);
    expect(decisions(id)).toBe(0);
    await generer(id, templateId, pv.id);
    expect(await docCheck(id)).toMatchObject({ ok: true, detail: '1 sur 1 fourni.' });
    await sortir(id);
    const data = decisionEvent(id)!;
    // La ligne de la décision dit quel document a fait preuve ; le numéro de version (fait du module Documents) est sur une ligne à part.
    expect(data.evidence).toEqual([{ deliverableId: 'doc_pv', label: 'PV de recette', level: 'file', documentId: pv.id }]);
    expect(data.summary).toBe('Jalon « Validation du cadrage » : validé — preuve : « PV de recette »');
    const preuve = proofEvent(id)!;
    expect(preuve).toMatchObject({ entityKind: 'document_proof', decisionId: data.decisionId, title: 'Validation du cadrage', summary: 'Preuve gardée avec la décision : « PV de recette » version 1' });
    expect(preuve.evidence).toEqual([{ deliverableId: 'doc_pv', label: 'PV de recette', level: 'file', documentId: pv.id, version: 1 }]);
  });

  it('un fichier sans l’état « fait » ne suffit pas non plus : les deux manques sont dits', async () => {
    const { id, templateId } = await projet({ level: 'file' });
    const pv = await porteur(id);
    expect((await docCheck(id)).detail).toBe('0 sur 1 fourni. Manquant : « PV de recette » (aucun fichier déposé ; pas encore à un état « fait »).');
    await generer(id, templateId, pv.id);
    expect((await docCheck(id)).detail).toBe('0 sur 1 fourni. Manquant : « PV de recette » (pas encore à un état « fait »).');
  });
});

describe('L2.4-d — version identifiée', () => {
  it('la version validée fait preuve ; une version plus récente à examiner bloque ; validée à son tour, c’est elle qui est gardée', async () => {
    const { id, templateId } = await projet({ level: 'version' });
    const pv = await porteur(id);
    await generer(id, templateId, pv.id);
    await etat(pv.id, 'valide');
    expect(await docCheck(id)).toMatchObject({ ok: true });
    await nouvelleVersion(pv.id);
    expect((await docCheck(id)).detail).toBe('0 sur 1 fourni. Manquant : « PV de recette » (version 2 à examiner, la version validée est la 1).');
    await etat(pv.id, 'a_valider');
    await etat(pv.id, 'valide');
    expect(await docCheck(id)).toMatchObject({ ok: true });
    await sortir(id);
    expect(proofEvent(id)!.evidence).toEqual([{ deliverableId: 'doc_pv', label: 'PV de recette', level: 'version', documentId: pv.id, version: 2 }]);
  });

  it('passé à « Validé » avant tout fichier : aucune version validée, la ligne le dit', async () => {
    const { id, templateId } = await projet({ level: 'version' });
    const pv = await porteur(id);
    await etat(pv.id, 'valide');
    await generer(id, templateId, pv.id);
    expect((await docCheck(id)).detail).toBe('0 sur 1 fourni. Manquant : « PV de recette » (aucune version validée : passé à « fait » avant le dépôt du fichier).');
  });
});

/** Espace d'équipe simulé sur un poste : Paul (chef de projet, administrateur), Lucie (Sponsor, avec son compte). */
async function equipe(evidence: DeliverableEvidence) {
  const base = await projet(evidence);
  const paul = (await app.call('access.enableTeam', { confirm: true, accountName: 'Paul' })).currentAccount!;
  const lucie = await app.call('access.createAccount', { name: 'Lucie' });
  await app.call('access.shareProject', { projectId: base.id, accountId: lucie.id, level: 'write' });
  await app.call('phases.assignRole', { projectId: base.id, roleKey: 'sponsor', person: 'Lucie', accountId: lucie.id });
  /** Compte homonyme de la personne attribuée : le compte attribué est renommé, puis un autre compte prend le nom « Lucie ». */
  const homonymeDeLucie = async () => {
    const l = (await app.call('access.accounts')).find((a) => a.id === lucie.id)!;
    await app.call('access.updateAccount', { id: lucie.id, rev: l.rev, name: 'Lucie Martin' });
    const h = await app.call('access.createAccount', { name: 'Lucie' });
    await app.call('access.shareProject', { projectId: base.id, accountId: h.id, level: 'write' });
    return h;
  };
  const as = (a: { id: string }) => app.call('access.selectAccount', { accountId: a.id });
  const pv = await porteur(base.id);
  await generer(base.id, base.templateId, pv.id);
  const v1 = (await app.call('documents.get', { documentId: pv.id })).versions[0]!;
  const circuit = async (version: { id: string; version: number }, reviewers = [{ accountId: lucie.id, name: 'Lucie' }]) =>
    (await app.call('docReview.open', { documentId: pv.id, versionId: version.id, version: version.version, reviewers })).circuits[0]!;
  return { ...base, paul, lucie, homonymeDeLucie, as, pv, v1, circuit };
}

describe('L2.4-e, L2.4-f, L2.4-g — visas nominatifs, sur la version courante', () => {
  it('viser V1, créer V2 : le visa de V1 reste sur V1 ; le jalon attend le visa de V2 ; V2 visée, passage permis avec la version 2', async () => {
    const w = await equipe({ level: 'visa', visaRoles: ['sponsor'] });
    await etat(w.pv.id, 'valide');
    expect((await docCheck(w.id)).detail).toBe('0 sur 1 fourni. Manquant : « PV de recette » (visa de Lucie (« Sponsor ») manquant sur la version 1).');
    const c1 = await w.circuit(w.v1);
    await w.as(w.lucie);
    await app.call('docReview.giveVisa', { reviewerId: c1.reviewers[0]!.id, verdict: 'favorable' });
    await w.as(w.paul);
    expect(await docCheck(w.id)).toMatchObject({ ok: true, detail: '1 sur 1 fourni.' });

    const v2 = (await nouvelleVersion(w.pv.id)).versions.find((v) => v.version === 2)!;
    // L2.4-f : le circuit et son visa restent attachés à la version 1.
    const list = await app.call('docReview.list', { documentId: w.pv.id });
    expect(list.circuits.map((c) => [c.version, c.reviewers.map((r) => r.verdict)])).toEqual([[1, ['favorable']]]);
    // L2.4-g : la méthode exige le visa de la version courante.
    expect((await docCheck(w.id)).detail).toBe(
      '0 sur 1 fourni. Manquant : « PV de recette » (version 2 à examiner, la version validée est la 1 ; visa de Lucie (« Sponsor ») manquant sur la version 2, visé en version 1 seulement).',
    );
    expect((await refus(sortir(w.id))).code).toBe('VALIDATION');

    await app.call('docReview.close', { circuitId: c1.id });
    const c2 = await w.circuit(v2);
    await w.as(w.lucie);
    await app.call('docReview.giveVisa', { reviewerId: c2.reviewers[0]!.id, verdict: 'favorable_with_reserves', reason: 'Annexe à joindre' });
    await w.as(w.paul);
    // Visas = version identifiée + visas (L2.4-e) : la V2 visée doit aussi être validée (repassée à « Validé »).
    expect((await docCheck(w.id)).detail).toBe('0 sur 1 fourni. Manquant : « PV de recette » (version 2 à examiner, la version validée est la 1).');
    await etat(w.pv.id, 'a_valider');
    await etat(w.pv.id, 'valide');
    expect(await docCheck(w.id)).toMatchObject({ ok: true });
    await sortir(w.id);
    expect(proofEvent(w.id)!.evidence).toEqual([{ deliverableId: 'doc_pv', label: 'PV de recette', level: 'visa', documentId: w.pv.id, version: 2 }]);
    // Le visa de V1 n'a pas bougé : toujours sur la version 1.
    const after = await app.call('docReview.list', { documentId: w.pv.id });
    expect(after.circuits.map((c) => [c.version, c.state, c.reviewers.map((r) => r.verdict)])).toEqual([[2, 'open', ['favorable_with_reserves']], [1, 'closed', ['favorable']]]);
  });

  it('le visa d’un compte homonyme ne compte pas (comparaison des comptes, jamais des noms) ; un visa défavorable est dit', async () => {
    const w = await equipe({ level: 'visa', visaRoles: ['sponsor'] });
    const homonyme = await w.homonymeDeLucie();
    await etat(w.pv.id, 'valide');
    const c1 = await w.circuit(w.v1, [{ accountId: homonyme.id, name: 'Lucie' }, { accountId: w.lucie.id, name: 'Lucie Martin' }]);
    await w.as(homonyme);
    await app.call('docReview.giveVisa', { reviewerId: c1.reviewers[0]!.id, verdict: 'favorable' });
    await w.as(w.paul);
    expect(await docCheck(w.id)).toMatchObject({ ok: false });
    await w.as(w.lucie);
    await app.call('docReview.giveVisa', { reviewerId: c1.reviewers[1]!.id, verdict: 'unfavorable', reason: 'Tests incomplets' });
    await w.as(w.paul);
    expect((await docCheck(w.id)).detail).toBe('0 sur 1 fourni. Manquant : « PV de recette » (visa défavorable de Lucie (« Sponsor ») sur la version 1).');
  });

  it('rôle non attribué : la ligne dit de nommer la personne ; le circuit seul ne valide rien (aucune transition)', async () => {
    const w = await equipe({ level: 'visa', visaRoles: ['sponsor'] });
    await app.call('phases.assignRole', { projectId: w.id, roleKey: 'sponsor', person: null });
    await etat(w.pv.id, 'valide');
    expect((await docCheck(w.id)).detail).toBe('0 sur 1 fourni. Manquant : « PV de recette » (rôle « Sponsor » non attribué).');
    const before = await item(w.pv.id);
    expect(before.state).toBe('valide');
  });
});

describe('L2.4-g — visas sur la version validée', () => {
  it('V1 visée et validée suffit, même après l’arrivée d’une V2 (choix de l’auteur de la méthode)', async () => {
    const w = await equipe({ level: 'visa', visaRoles: ['sponsor'], visaOf: 'validated' });
    const c1 = await w.circuit(w.v1);
    await w.as(w.lucie);
    await app.call('docReview.giveVisa', { reviewerId: c1.reviewers[0]!.id, verdict: 'favorable' });
    await w.as(w.paul);
    await etat(w.pv.id, 'valide');
    await nouvelleVersion(w.pv.id);
    expect(await docCheck(w.id)).toMatchObject({ ok: true });
    await sortir(w.id);
    expect(proofEvent(w.id)!.evidence[0]).toMatchObject({ level: 'visa', version: 1 });
  });
});

describe('panne : version concurrente arrivée entre la lecture et la décision', () => {
  it('le jalon lu « fourni » sur V1 visée ; une V2 arrive par un autre compte ; la décision est refusée et rien n’est écrit', async () => {
    const w = await equipe({ level: 'visa', visaRoles: ['sponsor'] });
    const c1 = await w.circuit(w.v1);
    await w.as(w.lucie);
    await app.call('docReview.giveVisa', { reviewerId: c1.reviewers[0]!.id, verdict: 'favorable' });
    await w.as(w.paul);
    await etat(w.pv.id, 'valide');
    const lu = await vue(w.id);
    expect(lu.canApprove).toBe(true);
    const r = await rev(w.id);
    await w.as(w.lucie);
    await nouvelleVersion(w.pv.id);
    await w.as(w.paul);
    const refusal = await refus(app.call('phases.decide', { projectId: w.id, rev: r, phaseKey: 'cadrage', kind: 'approved' }));
    expect(refusal.code).toBe('VALIDATION');
    expect(decisions(w.id)).toBe(0);
    // L'exception justifiée reste possible (la méthode la permet), décision humaine motivée ; aucune preuve n'est gardée pour un document non fourni.
    await sortir(w.id, 'derogation', 'Recette faite sur la V1, la V2 ne corrige qu’une coquille');
    const data = decisionEvent(w.id)!;
    expect(data.kind).toBe('derogation');
    expect(data.evidence).toBeUndefined();
    expect(proofEvent(w.id)).toBeUndefined();
  });
});

describe('accès limité (D-60 (14), D-267) : un compte qui ne lit pas la pièce ne la voit pas, mais voit que la preuve manque', () => {
  it('Nina lit une autre pièce du projet : prérequis non rempli, phrase « Vérification incomplète » sans nom ni version ; pièce et visas refusés', async () => {
    const w = await equipe({ level: 'visa', visaRoles: ['sponsor'] });
    const autre = await porteur(w.id);
    await etat(w.pv.id, 'valide');
    const c1 = await w.circuit(w.v1);
    await w.as(w.lucie);
    await app.call('docReview.giveVisa', { reviewerId: c1.reviewers[0]!.id, verdict: 'unfavorable', reason: 'Motif réservé' });
    await w.as(w.paul);
    const read = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });
    const WS = { kind: 'workspace' } as const;
    const nina = await app.call('access.createAccount', { name: 'Nina' });
    const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
    const role = await app.call('access.createRole', { name: 'Lecture limitée', permissions: [group('projects'), group('milestones'), read(autre.id)] });
    await app.call('access.assign', { accountId: nina.id, roleId: role.id, scope: WS });
    await w.as(nina);
    const check = await docCheck(w.id);
    expect(check.ok).toBe(false);
    expect(check.detail).toBe(`0 sur 1 fourni. ${INCOMPLETE_CHECK}`);
    const text = JSON.stringify(await vue(w.id));
    for (const secret of ['défavorable', 'Motif réservé', 'version 1', w.pv.id]) expect(text).not.toContain(secret);
    expect((await refus(app.call('documents.get', { documentId: w.pv.id }))).code).toBe('FORBIDDEN');
    expect((await refus(app.call('docReview.list', { documentId: w.pv.id }))).code).toBe('FORBIDDEN');
  });
});

describe('accès limité : la preuve gardée avec la décision ne se lit pas par un compte qui ne lit pas la pièce', () => {
  it('la ligne d’historique de la décision cite l’élément qui fait preuve : rendue neutre pour Nina, entière pour Paul', async () => {
    const w = await equipe({ level: 'visa', visaRoles: ['sponsor'] });
    const autre = await porteur(w.id);
    await etat(w.pv.id, 'valide');
    const c1 = await w.circuit(w.v1);
    await w.as(w.lucie);
    await app.call('docReview.giveVisa', { reviewerId: c1.reviewers[0]!.id, verdict: 'favorable' });
    await w.as(w.paul);
    await sortir(w.id);
    const WS = { kind: 'workspace' } as const;
    const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
    const nina = await app.call('access.createAccount', { name: 'Nina' });
    const role = await app.call('access.createRole', { name: 'Lecture limitée', permissions: [group('projects'), group('milestones'), { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: autre.id } }] });
    await app.call('access.assign', { accountId: nina.id, roleId: role.id, scope: WS });
    const pourPaul = (await app.call('history.list', { projectId: w.id })).filter((e) => e.action === 'milestone_decided' || e.action === 'milestone_proof');
    expect(JSON.stringify(pourPaul)).toContain('preuve : « PV de recette »');
    expect(JSON.stringify(pourPaul)).toContain('« PV de recette » version 1');
    await w.as(nina);
    let lu: unknown[] = [];
    try {
      lu = await app.call('history.list', { projectId: w.id });
    } catch {
      lu = [];
    }
    const texte = JSON.stringify(lu);
    expect(texte).not.toContain(w.pv.id);
    expect(texte).not.toContain('PV de recette » version 1');
  });
});

describe('poste seul (D-289, Q4 : V1 sans serveur) — visa reçu inscrit pour une personne sans compte', () => {
  it('rôle attribué par son nom ; visa reçu de cette personne, inscrit avec sa source, sur la version courante : preuve faite', async () => {
    const { id, templateId } = await projet({ level: 'visa', visaRoles: ['sponsor'] });
    await app.call('phases.assignRole', { projectId: id, roleKey: 'sponsor', person: 'Dominique Durand' });
    const pv = await porteur(id);
    await generer(id, templateId, pv.id);
    await etat(pv.id, 'valide');
    const v1 = (await app.call('documents.get', { documentId: pv.id })).versions[0]!;
    const list = await app.call('docReview.open', { documentId: pv.id, versionId: v1.id, version: 1, reviewers: [{ accountId: null, name: 'Dominique  Durand ' }] });
    expect(list.team).toBe(false);
    expect((await docCheck(id)).ok).toBe(false);
    await app.call('docReview.inscribeVisa', { reviewerId: list.circuits[0]!.reviewers[0]!.id, verdict: 'favorable', source: 'courriel du 7 décembre' });
    expect(await docCheck(id)).toMatchObject({ ok: true });
  });
});

describe('relecture de j2 — visas = version identifiée + visas (L2.4-e ; contrat : chaque niveau ajoute une exigence)', () => {
  it('visas sur la version courante : passé à « Validé » avant le fichier, puis visé : pas de preuve tant que la version n’est pas validée', async () => {
    const { id, templateId } = await projet({ level: 'visa', visaRoles: ['sponsor'] });
    await app.call('phases.assignRole', { projectId: id, roleKey: 'sponsor', person: 'Dominique Durand' });
    const pv = await porteur(id);
    await etat(pv.id, 'valide');
    await generer(id, templateId, pv.id);
    const v1 = (await app.call('documents.get', { documentId: pv.id })).versions[0]!;
    const c1 = await app.call('docReview.open', { documentId: pv.id, versionId: v1.id, version: 1, reviewers: [{ accountId: null, name: 'Dominique Durand' }] });
    await app.call('docReview.inscribeVisa', { reviewerId: c1.circuits[0]!.reviewers[0]!.id, verdict: 'favorable', source: 'courriel du 7 décembre' });
    expect(await docCheck(id)).toMatchObject({ ok: false, detail: '0 sur 1 fourni. Manquant : « PV de recette » (aucune version validée : passé à « fait » avant le dépôt du fichier).' });
    await etat(pv.id, 'a_valider');
    await etat(pv.id, 'valide');
    expect(await docCheck(id)).toMatchObject({ ok: true, detail: '1 sur 1 fourni.' });
  });
});

describe('relecture de j2 — la preuve gardée avec la décision d’un point et avec la clôture (M1, M2)', () => {
  it('décision d’un point qui demande le document : données « evidence » et « preuve : … version 1 » dans le résumé', async () => {
    const { id, templateId } = await projet({ level: 'file' }, (d) => {
      d.phases[0].points = [{ id: 'pt_recette', label: 'Recette prononcée', level: 'required', derogable: true, checks: [] }];
      d.deliverables[0].point = 'pt_recette';
    });
    const pv = await porteur(id);
    await etat(pv.id, 'valide');
    const point = async () => app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey: 'cadrage', pointKey: 'pt_recette', kind: 'approved' } as never);
    expect((await refus(point())).code).toBe('VALIDATION');
    await generer(id, templateId, pv.id);
    await point();
    const data = decisionEvent(id)!;
    expect(data.pointKey).toBe('pt_recette');
    expect(data.evidence).toEqual([{ deliverableId: 'doc_pv', label: 'PV de recette', level: 'file', documentId: pv.id }]);
    expect(data.summary).toBe('Point « Recette prononcée » : validé — preuve : « PV de recette »');
    expect(proofEvent(id)).toMatchObject({ decisionId: data.decisionId, title: 'Recette prononcée', evidence: [{ documentId: pv.id, version: 1 }], summary: 'Preuve gardée avec la décision : « PV de recette » version 1' });
  });

  it('clôture d’un projet dont le document est contrôlé à la fin : données « evidence » et résumé « preuve : … »', async () => {
    const { id, templateId } = await projet({ level: 'version' }, (d) => {
      d.closure = { id: 'fin_projet', derogable: true, checks: [] };
      d.deliverables[0].phase = null;
    });
    await sortir(id);
    await app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey: 'realisation', kind: 'approved' } as never);
    const pv = await porteur(id);
    await generer(id, templateId, pv.id);
    const fermer = async () => app.call('projects.close', { id, rev: await rev(id), kind: 'approved', comment: 'Objectifs atteints' });
    expect((await refus(fermer())).code).toBe('VALIDATION');
    await etat(pv.id, 'valide');
    await fermer();
    const row = app.requireSession().db.get<{ data: string }>(`SELECT data FROM events WHERE project_id = ? AND action = 'closed' ORDER BY seq DESC LIMIT 1`, id)!;
    const data = JSON.parse(row.data) as Json;
    expect(data.evidence).toEqual([{ deliverableId: 'doc_pv', label: 'PV de recette', level: 'version', documentId: pv.id }]);
    expect(data.summary).toBe('Projet clôturé (validé) — bilan : « Objectifs atteints » — preuve : « PV de recette »');
    expect(proofEvent(id)).toMatchObject({ title: 'Clôture du projet', evidence: [{ documentId: pv.id, version: 1 }], summary: 'Preuve gardée avec la décision : « PV de recette » version 1' });
  });
});

describe('accès limité (D-267, L2.4-e) : un compte qui lit les éléments du projet, pas le module Documents', () => {
  it('Olga : prérequis non rempli, raison de l’écran (« pièce non vérifiable »), ni verdict, ni personne, ni version ; texte gardé avec la décision neutre', async () => {
    const w = await equipe({ level: 'visa', visaRoles: ['sponsor'] });
    await etat(w.pv.id, 'valide');
    const c1 = await w.circuit(w.v1);
    await w.as(w.lucie);
    await app.call('docReview.giveVisa', { reviewerId: c1.reviewers[0]!.id, verdict: 'unfavorable', reason: 'Motif réservé' });
    await w.as(w.paul);
    const ENTIER = '0 sur 1 fourni. Manquant : « PV de recette » (visa défavorable de Lucie (« Sponsor ») sur la version 1).';
    expect((await docCheck(w.id)).detail).toBe(ENTIER);
    const WS = { kind: 'workspace' } as const;
    const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
    const olga = await app.call('access.createAccount', { name: 'Olga' });
    const role = await app.call('access.createRole', { name: 'Éléments sans documents', permissions: [group('projects'), group('milestones'), group('items')] });
    await app.call('access.assign', { accountId: olga.id, roleId: role.id, scope: WS });
    await w.as(olga);
    expect((await item(w.pv.id)).state).toBe('valide');
    expect((await refus(app.call('documents.get', { documentId: w.pv.id }))).code).toBe('FORBIDDEN');
    expect((await refus(app.call('docReview.list', { documentId: w.pv.id }))).code).toBe('FORBIDDEN');
    const check = await docCheck(w.id);
    expect(check.ok).toBe(false);
    expect(check.detail).toBe('0 sur 1 fourni. Manquant : « PV de recette » (pièce non vérifiable avec vos droits ou sur ce poste).');
    const lue = JSON.stringify((await vue(w.id)).checks);
    for (const secret of ['défavorable', 'Motif réservé', 'version 1', 'Lucie']) expect(lue).not.toContain(secret);

    // Exception justifiée décidée par Paul : le texte gardé avec la décision ne dit que la preuve exigée, pour tous.
    await w.as(w.paul);
    await sortir(w.id, 'derogation', 'Recette faite, visa à régulariser');
    const RECORD = '0 sur 1 fourni. Manquant : « PV de recette » (preuve exigée : visas nominatifs).';
    const gardes = (v: Json) => v.decisions.flatMap((d: Json) => d.checks).filter((c: Json) => c.message === CHECK);
    expect(gardes(await vue(w.id)).map((c: Json) => c.detail)).toEqual([RECORD]);
    await w.as(olga);
    const pourOlga = await vue(w.id);
    expect(gardes(pourOlga).map((c: Json) => c.detail)).toEqual([RECORD]);
    const decisionsLues = JSON.stringify(pourOlga.decisions);
    for (const secret of ['défavorable', 'Motif réservé', 'version 1']) expect(decisionsLues).not.toContain(secret);
  });
});

describe('accès limité (D-267) : la version qui fait preuve ne se lit qu’avec le module Documents', () => {
  it('Olga lit les éléments et l’historique, pas le module Documents : la décision et le document cités, jamais le numéro de version', async () => {
    const w = await equipe({ level: 'visa', visaRoles: ['sponsor'] });
    await etat(w.pv.id, 'valide');
    const c1 = await w.circuit(w.v1);
    await w.as(w.lucie);
    await app.call('docReview.giveVisa', { reviewerId: c1.reviewers[0]!.id, verdict: 'favorable' });
    await w.as(w.paul);
    await sortir(w.id);
    const WS = { kind: 'workspace' } as const;
    const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
    const olga = await app.call('access.createAccount', { name: 'Olga' });
    const role = await app.call('access.createRole', { name: 'Éléments et historique', permissions: [group('projects'), group('milestones'), group('items'), group('history')] });
    await app.call('access.assign', { accountId: olga.id, roleId: role.id, scope: WS });
    const pourPaul = JSON.stringify(await app.call('history.list', { projectId: w.id }));
    expect(pourPaul).toContain('Preuve gardée avec la décision : « PV de recette » version 1');
    await w.as(olga);
    const lu = await app.call('history.list', { projectId: w.id });
    const decision = lu.find((e) => e.action === 'milestone_decided')!;
    expect((decision.data as Json).summary).toBe('Jalon « Validation du cadrage » : validé — preuve : « PV de recette »');
    expect(lu.some((e) => e.action === 'milestone_proof')).toBe(false);
    expect(JSON.stringify(decision)).not.toContain('version');
    // Limite hors tranche (constat pour la coordination) : les lignes du module Documents rattachées à l'élément (« Version 1 générée »,
    // « Visa posé (version 1) ») suivent la lecture de l'élément (`elementEvents`, `filterHistoryEvents` de `access`) et restent rendues
    // à Olga, alors que `documents.get` et `docReview.list` lui sont refusés.
  });
});
