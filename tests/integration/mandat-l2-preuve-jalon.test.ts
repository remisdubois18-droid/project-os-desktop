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
import { evidenceFactsOf } from '../../src/core/domain/obligations';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { DeliverableEvidence } from '../../src/core/contracts/method-v2';
import { phasesMethod } from '../../src/core/methods/builtin';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

type Json = Record<string, any>;
type Souple = any;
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
    expect((await docCheck(id)).detail).toBe('0 sur 1 fourni. Manquant : « PV de recette » (aucun fichier déposé ; pas encore à un statut « fait »).');
    await generer(id, templateId, pv.id);
    expect((await docCheck(id)).detail).toBe('0 sur 1 fourni. Manquant : « PV de recette » (pas encore à un statut « fait »).');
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

describe('poste seul (D-289, Q4 : V1 sans serveur) — visa reçu inscrit pour une personne sans compte', () => {
  it('rôle attribué par son nom ; visa reçu de cette personne, inscrit avec sa source, sur la version courante : preuve faite', async () => {
    const { id, templateId } = await projet({ level: 'visa', visaRoles: ['sponsor'] });
    await app.call('phases.assignRole', { projectId: id, roleKey: 'sponsor', person: 'Dominique Durand' });
    const pv = await porteur(id);
    await generer(id, templateId, pv.id);
    await etat(pv.id, 'valide');
    const v1 = (await app.call('documents.get', { documentId: pv.id })).versions[0]!;
    const list = await app.call('docReview.open', { documentId: pv.id, versionId: v1.id, version: 1, reviewers: [{ accountId: null, name: 'Dominique  Durand ' }] });
    expect((await docCheck(id)).ok).toBe(false);
    await app.call('docReview.inscribeVisa', { reviewerId: list.circuits[0]!.reviewers[0]!.id, verdict: 'favorable', source: 'courriel du 7 décembre' });
    expect(await docCheck(id)).toMatchObject({ ok: true });
    // Renommée ensuite, elle garde son visa et son rôle (D-549).
    const { people } = await app.call('people.list');
    await app.call('people.rename', { id: people.find((p) => p.name === 'Dominique Durand')!.id, name: 'Dominique Petit' });
    expect(await docCheck(id)).toMatchObject({ ok: true });
    const relu = await app.call('docReview.list', { documentId: pv.id });
    expect(evidenceFactsOf(await app.call('documents.get', { documentId: pv.id }), relu.circuits).circuits![0]!.reviewers[0]!.otherNames).toEqual(['Dominique Petit']);
    expect(relu.circuits[0]!.reviewers[0]).toMatchObject({ name: 'Dominique  Durand', otherNames: ['Dominique Petit'] });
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

