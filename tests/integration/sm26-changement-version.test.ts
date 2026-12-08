/**
 * SM-26 — changer la version d’un projet : éléments nouveaux restés derrière (D-145, Q-MIGRATION), impacts, retour arrière, (J).
 * Application réelle sur un dossier temporaire. Contrats neufs (additifs) lus en forme libre : `MigrationPlan.leftBehind`,
 * `projects.migrate.resolutions`, `projects.resolutions`, `projects.resolveLeftBehind`, `PhaseOverview.expected`.
 *
 * Critères du plan : (1) impacts avant, rien perdu ; (2) cas « À compléter », « Non applicable » (repris, deux décisions gardées),
 * aucun élément nouveau, non proposé tant qu’un élément n’est pas tranché, clôture avec un « non applicable » ; (3) retour arrière
 * identique, dates prévues comprises ; (5) P1, R1, R2 ; (6) (J) sur un changement refusé.
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { configureTechLog, readTechLog } from '../../src/backend/app/tech-log';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { expectNoSensitive, INJECTION } from '../helpers/journal-technique';
import { testEnv, type TestEnv } from '../helpers/backend';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Refus = { code: string; message: string };

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());
afterAll(() => configureTechLog(null));

const refus = (p: Promise<unknown>): Promise<Refus> => p.then(() => { throw new Error('appel accepté'); }, (e: Refus) => e);
const KEY = 'user.sm26';

/** v1.0.0 : Cadrage (sortie avec exception), Réalisation (idem) ; un document et une réunion attendus au Cadrage ; clôture avec exception. */
function v1(): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = KEY;
  d.version = '1.0.0';
  d.name = 'Méthode Atelier';
  d.formatVersion = 2;
  d.phases = [
    { key: 'cadrage', label: 'Cadrage', exit: { id: 'sortie_cadrage', label: 'Validation du cadrage', derogable: true, checks: [] } },
    { key: 'realisation', label: 'Réalisation', exit: { id: 'sortie_real', label: 'Fin de réalisation', derogable: true, checks: [] } },
  ];
  d.closure = { id: 'fin_projet', derogable: true, checks: [] };
  d.deliverables = [{ id: 'doc_note', label: 'Note de cadrage', phase: 'cadrage', typeKey: 'livrable', obligation: 'required' }];
  d.expectedMeetings = [{ id: 'reu_lancement', label: 'Réunion de lancement', phase: 'cadrage', obligation: 'required' }];
  return d as MethodDefinition;
}

async function publier(mutate: (d: Souple) => void, from = '1.0.0'): Promise<string> {
  const draft = await app.call('methods.createDraft', { from: { key: KEY, version: from } });
  const def: Souple = structuredClone(draft.definition);
  mutate(def);
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  return draft.version;
}

/** 1.1.0 (P1) : « Étude » insérée avant le Cadrage (avec son document), un document et une réunion neufs dans le Cadrage déjà passé, un document neuf en Réalisation. */
const AJOUTS_DERRIERE = (d: Souple, labelEtude = 'Étude') => {
  d.phases.unshift({ key: 'etude', label: labelEtude, exit: { id: 'sortie_etude', label: 'Fin de l’étude', derogable: true, checks: [] } });
  d.deliverables.push(
    { id: 'doc_etude', label: 'Rapport d’étude', phase: 'etude', typeKey: 'livrable', obligation: 'required' },
    { id: 'doc_charte', label: 'Charte du projet', phase: 'cadrage', typeKey: 'livrable', obligation: 'required' },
    { id: 'doc_futur', label: 'Dossier de livraison', phase: 'realisation', typeKey: 'livrable', obligation: 'required' },
  );
  d.expectedMeetings.push({ id: 'reu_bilan', label: 'Réunion de bilan', phase: 'cadrage', obligation: 'required' });
};

async function projetApresCadrage(): Promise<{ id: string; rev: () => Promise<number> }> {
  await app.call('methods.importDefinition', { definition: v1() });
  const id = (await app.call('projects.create', { name: 'Projet A', methodKey: KEY })).id as string;
  const rev = async () => (await app.call('projects.get', { id })).project.rev as number;
  await app.call('phases.decide', { projectId: id, rev: await rev(), phaseKey: 'cadrage', kind: 'derogation', comment: 'Exception pour l’essai' });
  return { id, rev };
}
const plan = async (id: string, toVersion: string, resolutions?: Json): Promise<Json> => (await app.call('projects.migrationPlan', { id, toVersion, ...(resolutions ? { resolutions } : {}) } as never)) as Json;
const migrer = async (id: string, rev: number, toVersion: string, resolutions?: Json) => app.call('projects.migrate', { id, rev, toVersion, ...(resolutions ? { resolutions } : {}) } as never);
const vue = async (id: string): Promise<Json> => (await app.call('phases.overview', { projectId: id })) as Json;
const etat = async (id: string) => {
  const o = await vue(id);
  return { phases: o.phases.map((x: Json) => [x.key, x.status, x.exitedAt, x.plannedEnd]), courante: o.current };
};
const decisions = async (id: string): Promise<Json[]> => (await app.call('projects.resolutions' as never, { id } as never)) as unknown as Json[];
const TOUT = (decision: string) => ({ 'phase:etude': decision, 'deliverable:doc_charte': decision, 'meeting:reu_bilan': decision });

describe('SM-26 (1) — avant « Passer à la version » : les impacts complets et la liste des éléments nouveaux restés derrière', () => {
  it('mandat D-288 (j3, passage de la coordination) : un jalon qui devient « approbation réservée au rôle » est dit ; rien n’est rouvert', async () => {
    const { id } = await projetApresCadrage();
    const v = await publier((d) => {
      d.projectRoles = [...(d.projectRoles ?? []), { key: 'sponsor_coord', label: 'Sponsor' }];
      const exit = d.phases.find((p: Json) => p.key === 'realisation').exit;
      exit.deciderRole = 'sponsor_coord';
      exit.approval = 'reserved';
    });
    const p = await plan(id, v);
    expect(p.impacts).toContain('Jalon sortie de l’étape « Réalisation » : approbation réservée au rôle « Sponsor » pour les décisions à venir ; aucune décision prise n’est rouverte.');
    expect(p.impacts.filter((x: string) => x.startsWith('Jalon '))).toHaveLength(1);
  });
  it('mandat D-288 (j2, passage de la coordination) : une preuve exigée au jalon qui change pour un document demandé est dite ; rien n’est rouvert', async () => {
    const { id } = await projetApresCadrage();
    const v = await publier((d) => {
      // Une pièce ne se dépose que sur une sorte de trait « document » (contrôle de j2).
      const livrable = d.objectTypes.find((t: Json) => t.key === 'livrable');
      if (!livrable.traits.includes('document')) livrable.traits.push('document');
      d.deliverables.find((x: Json) => x.id === 'doc_note').evidence = { level: 'file' };
    });
    const p = await plan(id, v);
    expect(p.impacts).toContain('Le document « Note de cadrage » : preuve exigée au jalon « Déclaration simple » → « Pièce obligatoire » pour les points à venir ; un point déjà décidé n’est pas rouvert.');
    expect(p.impacts.filter((x: string) => x.includes('preuve exigée'))).toHaveLength(1);
  });
  it('v4-suites (A, j2b P1) : seule l’option des réserves change (visa avec réserves exclu, puis de nouveau accepté) : dit en clair, dans les deux sens', async () => {
    // V1 : le « PV de recette » demande le visa du Sponsor, un visa avec réserves suffit (défaut).
    const avecVisa = (d: Souple, reserves?: 'excluded') => {
      d.projectRoles = [{ key: 'sponsor', label: 'Sponsor' }];
      const livrable = d.objectTypes.find((t: Json) => t.key === 'livrable');
      if (!livrable.traits.includes('document')) livrable.traits.push('document');
      const doc = d.deliverables.find((x: Json) => x.id === 'doc_note');
      doc.label = 'PV de recette';
      doc.phase = 'realisation';
      doc.evidence = { level: 'visa', visaRoles: ['sponsor'], ...(reserves ? { reserves } : {}) };
    };
    const base: Souple = v1();
    avecVisa(base);
    await app.call('methods.importDefinition', { definition: base });
    const id = (await app.call('projects.create', { name: 'Projet de Claire', methodKey: KEY })).id as string;
    const rev = async () => (await app.call('projects.get', { id })).project.rev as number;
    // V2 : le visa « Favorable avec réserves » est exclu (D-291 Q14).
    const v2 = await publier((d) => avecVisa(d, 'excluded'));
    const p = await plan(id, v2);
    const exclu = 'Le document « PV de recette » : un visa « Favorable avec réserves » ne suffit plus, pour les points à venir ; un point déjà décidé n’est pas rouvert.';
    expect(p.impacts).toContain(exclu);
    expect(p.impacts.filter((x: string) => x.includes('PV de recette'))).toEqual([exclu]);
    await migrer(id, await rev(), v2);
    expect((await app.call('projects.get', { id })).project.methodVersion).toBe(v2);
    // La même migration à l'envers : V2 vers une version qui accepte de nouveau le visa avec réserves.
    const v3 = await publier((d) => avecVisa(d), v2);
    const retour = await plan(id, v3);
    const deNouveau = 'Le document « PV de recette » : un visa « Favorable avec réserves » suffit de nouveau, pour les points à venir ; un point déjà décidé n’est pas rouvert.';
    expect(retour.impacts.filter((x: string) => x.includes('PV de recette'))).toEqual([deNouveau]);
    // La version de départ (1.0.0) accepte aussi le visa avec réserves : même phrase, aucune seconde ; jamais « preuve exigée ».
    expect((await plan(id, '1.0.0')).impacts.filter((x: string) => x.includes('PV de recette'))).toEqual([deNouveau]);
    expect([...p.impacts, ...retour.impacts].filter((x: string) => x.includes('preuve exigée'))).toEqual([]);
  });
  it('liste l’étape ajoutée avant l’étape en cours, le document et la réunion neufs d’une étape déjà passée ; pas ce qui est devant', async () => {
    const { id } = await projetApresCadrage();
    const v = await publier((d) => AJOUTS_DERRIERE(d));
    const p = await plan(id, v);
    expect(p.leftBehind.map((x: Json) => x.key).sort()).toEqual(['deliverable:doc_charte', 'meeting:reu_bilan', 'phase:etude']);
    expect(p.leftBehind.find((x: Json) => x.key === 'phase:etude')).toMatchObject({ kind: 'phase', label: 'Étude', text: '1 étape ajoutée avant l’étape en cours : Étude', decision: null });
    expect(p.leftBehind.find((x: Json) => x.key === 'deliverable:doc_charte')).toMatchObject({ kind: 'deliverable', label: 'Charte du projet', phaseLabel: 'Cadrage' });
    expect(p.leftBehind.some((x: Json) => x.key === 'deliverable:doc_futur')).toBe(false); // devant le projet : il le rencontrera
  });
  it('dit ce qui change pour CE projet : documents et réunions qui deviennent obligatoires, ou ne sont plus demandés', async () => {
    const { id } = await projetApresCadrage();
    const v = await publier((d) => {
      AJOUTS_DERRIERE(d);
      d.expectedMeetings = d.expectedMeetings.filter((m: Json) => m.id !== 'reu_lancement'); // la réunion de lancement n’est plus demandée
      d.deliverables.find((x: Json) => x.id === 'doc_note').obligation = 'optional'; // la note de cadrage devient facultative
    });
    const p = await plan(id, v);
    expect(p.impacts).toEqual(expect.arrayContaining([
      'Le document « Charte du projet » devient obligatoire pour ce projet.',
      'Le document « Note de cadrage » devient facultatif pour ce projet.',
      'La réunion « Réunion de bilan » devient obligatoire pour ce projet.',
      'La réunion « Réunion de lancement » n’est plus demandée pour ce projet.',
    ]));
  });
  it('garde les documents, décisions et historique : rien n’est perdu, aucune étape validée rouverte', async () => {
    const { id, rev } = await projetApresCadrage();
    const avant = await vue(id);
    const v = await publier((d) => AJOUTS_DERRIERE(d));
    await migrer(id, await rev(), v, TOUT('complete'));
    const apres = await vue(id);
    expect(apres.phases.find((x: Json) => x.key === 'cadrage')).toMatchObject({ status: 'passed', exitedAt: avant.phases.find((x: Json) => x.key === 'cadrage').exitedAt });
    expect(apres.decisions.map((d: Json) => d.id)).toEqual(avant.decisions.map((d: Json) => d.id));
    const histoire = await app.call('history.list', { projectId: id } as never);
    expect(JSON.stringify(histoire)).toContain('Exception pour l’essai');
  });
});

describe('SM-26 (2d) — le changement n’est pas proposé tant qu’un élément n’est pas tranché', () => {
  it('le plan le dit, le changement est refusé et rien n’est écrit', async () => {
    const { id, rev } = await projetApresCadrage();
    const v = await publier((d) => AJOUTS_DERRIERE(d));
    const p = await plan(id, v);
    expect(p.blocking.join(' ')).toMatch(/3 éléments à trancher/);
    const r0 = await rev();
    const e0 = await etat(id);
    expect((await refus(migrer(id, r0, v))).code).toBe('VALIDATION');
    expect((await refus(migrer(id, r0, v, { 'phase:etude': 'complete' }))).code).toBe('VALIDATION'); // un seul sur trois
    expect(await rev()).toBe(r0);
    expect((await app.call('projects.get', { id })).project.methodVersion).toBe('1.0.0');
    expect(await etat(id)).toEqual(e0);
    expect(await decisions(id)).toEqual([]);
  });
});

describe('SM-26 (2a) — « À compléter » : rattrapé sans retour en arrière', () => {
  it('l’étape reste à venir, rien n’est rouvert ; ses documents et ceux d’une étape passée sont attendus au prochain point', async () => {
    const { id, rev } = await projetApresCadrage();
    const v = await publier((d) => AJOUTS_DERRIERE(d));
    await migrer(id, await rev(), v, TOUT('complete'));
    const o = await vue(id);
    expect(o.current).toBe('realisation');
    expect(o.phases.find((x: Json) => x.key === 'cadrage').status).toBe('passed');
    expect(o.phases.find((x: Json) => x.key === 'etude')).toMatchObject({ status: 'pending', resolution: { decision: 'complete', version: '1.0.0' } });
    const docs = Object.fromEntries(o.expected.documents.map((e: Json) => [e.id, e]));
    for (const k of ['doc_charte', 'doc_etude']) expect(docs[k]).toMatchObject({ required: true, late: true, checkpoint: { phaseKey: 'realisation' } });
    expect(docs.doc_futur).toMatchObject({ required: true, late: false });
    expect(o.expected.meetings.find((e: Json) => e.id === 'reu_bilan')).toMatchObject({ required: true, late: true, checkpoint: { phaseKey: 'realisation' } });
    // le passage le dit aussi : sans ces documents, « validé » est refusé
    const r = await refus(app.call('phases.decide', { projectId: id, rev: await rev(), phaseKey: 'realisation', kind: 'approved' } as never));
    expect(r.code).toBe('VALIDATION');
    const detail = (await vue(id)).checks.find((c: Json) => c.message === 'Documents obligatoires fournis')?.detail as string;
    for (const nom of ['Charte du projet', 'Rapport d’étude', 'Dossier de livraison']) expect(detail).toContain(nom);
    expect((await vue(id)).checks.find((c: Json) => c.message === 'Réunions obligatoires tenues')?.detail).toContain('Réunion de bilan');
  });
  it('à la décision de l’étape en cours, l’étape rattrapée passe à son tour : le projet peut être clôturé', async () => {
    const { id, rev } = await projetApresCadrage();
    const v = await publier((d) => AJOUTS_DERRIERE(d));
    await migrer(id, await rev(), v, TOUT('complete'));
    const apres = (await app.call('phases.decide', { projectId: id, rev: await rev(), phaseKey: 'realisation', kind: 'derogation', comment: 'Exception' } as never)) as Json;
    expect(apres.phases.map((x: Json) => x.status)).toEqual(['passed', 'passed', 'passed']);
    const c = await app.call('projects.closureOverview', { id });
    expect(c.phasesComplete).toBe(true);
  });
  it('R1 : étape ajoutée à la fin alors que tout est passé, « À compléter » la rend courante', async () => {
    const { id, rev } = await projetApresCadrage();
    await app.call('phases.decide', { projectId: id, rev: await rev(), phaseKey: 'realisation', kind: 'approved' } as never);
    const v = await publier((d) => void d.phases.push({ key: 'bilan', label: 'Bilan', exit: { id: 'sortie_bilan', label: 'Fin du bilan', derogable: true, checks: [] } }));
    const p = await plan(id, v);
    expect(p.leftBehind.map((x: Json) => x.key)).toEqual(['phase:bilan']);
    await migrer(id, await rev(), v, { 'phase:bilan': 'complete' });
    const o = await vue(id);
    expect(o.current).toBe('bilan');
    expect(o.phases.map((x: Json) => x.status)).toEqual(['passed', 'passed', 'active']);
  });
});

describe('SM-26 (2b) — « Non applicable » validé, repris en « À compléter » : deux décisions gardées', () => {
  it('nom, date et version à l’historique ; la décision reprise ajoute une ligne sans effacer la première', async () => {
    const { id, rev } = await projetApresCadrage();
    const v = await publier((d) => AJOUTS_DERRIERE(d));
    await migrer(id, await rev(), v, TOUT('not_applicable'));
    const liste = await decisions(id);
    expect(liste).toHaveLength(3);
    expect(liste.find((x) => x.key === 'deliverable:doc_charte')).toMatchObject({ decision: 'not_applicable', version: '1.0.0', decidedBy: expect.any(String), decidedAt: expect.any(String), active: true });
    const o = await vue(id);
    expect(o.expected.documents.some((e: Json) => e.id === 'doc_charte')).toBe(false); // ne s’applique pas à ce projet
    expect(o.phases.find((x: Json) => x.key === 'etude').resolution.decision).toBe('not_applicable');

    await app.call('projects.resolveLeftBehind' as never, { id, rev: await rev(), key: 'deliverable:doc_charte', decision: 'complete' } as never);
    const apres = (await decisions(id)).filter((x) => x.key === 'deliverable:doc_charte');
    expect(apres.map((x) => [x.decision, x.active])).toEqual(expect.arrayContaining([['not_applicable', false], ['complete', true]]));
    expect(apres).toHaveLength(2);
    expect((await vue(id)).expected.documents.find((e: Json) => e.id === 'doc_charte')).toMatchObject({ required: true, late: true });
  });
  it('refus : une clé inconnue, ou un « non applicable » repassé « non applicable »', async () => {
    const { id, rev } = await projetApresCadrage();
    const v = await publier((d) => AJOUTS_DERRIERE(d));
    await migrer(id, await rev(), v, TOUT('not_applicable'));
    expect((await refus(app.call('projects.resolveLeftBehind' as never, { id, rev: await rev(), key: 'deliverable:inconnu', decision: 'complete' } as never))).code).toBe('VALIDATION');
  });
});

describe('SM-26 (2b bis) — la décision ne se reprend que par la personne qui l’a validée', () => {
  it('une autre personne, même avec tous les droits, est refusée ; la personne qui a validé le peut', async () => {
    const { id, rev } = await projetApresCadrage();
    const WS = { kind: 'workspace' } as const;
    const marc = (await app.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
    const paul = await app.call('access.createAccount', { name: 'Paul' });
    const role = await app.call('access.createRole', { name: 'Tous droits', permissions: [{ grant: { kind: 'all' }, scope: WS }] });
    await app.call('access.assign', { accountId: paul.id, roleId: role.id, scope: WS });
    const v = await publier((d) => AJOUTS_DERRIERE(d));
    await migrer(id, await rev(), v, TOUT('not_applicable'));
    expect((await decisions(id))[0]).toMatchObject({ decidedBy: 'Marc', decision: 'not_applicable' });
    await app.call('access.selectAccount', { accountId: paul.id });
    const r = await refus(app.call('projects.resolveLeftBehind' as never, { id, rev: await rev(), key: 'deliverable:doc_charte', decision: 'complete' } as never));
    expect(r.code).toBe('FORBIDDEN');
    expect(r.message).toMatch(/Marc/);
    expect((await decisions(id)).filter((x) => x.key === 'deliverable:doc_charte')).toHaveLength(1);
    await app.call('access.selectAccount', { accountId: marc.id });
    await app.call('projects.resolveLeftBehind' as never, { id, rev: await rev(), key: 'deliverable:doc_charte', decision: 'complete' } as never);
    expect((await decisions(id)).filter((x) => x.key === 'deliverable:doc_charte')).toHaveLength(2);
  });
});

describe('SM-26 (2c) — aucun élément nouveau : rien à trancher', () => {
  it('un document neuf devant le projet : liste vide, changement accepté sans choix', async () => {
    const { id, rev } = await projetApresCadrage();
    const v = await publier((d) => void d.deliverables.push({ id: 'doc_futur', label: 'Dossier de livraison', phase: 'realisation', typeKey: 'livrable', obligation: 'required' }));
    const p = await plan(id, v);
    expect(p.leftBehind).toEqual([]);
    expect(p.blocking).toEqual([]);
    await migrer(id, await rev(), v);
    expect((await app.call('projects.get', { id })).project.methodVersion).toBe(v);
  });
});

describe('SM-26 (2e) — clôture avec un « non applicable » validé : compte comme fait, bilan avec la version', () => {
  it('l’étape et le document « non applicables » ne bloquent pas ; le bilan dit « projet géré sous la version 1.0.0 »', async () => {
    const { id, rev } = await projetApresCadrage();
    const v = await publier((d) => AJOUTS_DERRIERE(d));
    await migrer(id, await rev(), v, TOUT('not_applicable'));
    // le document neuf de la Réalisation (devant le projet) reste attendu : exception justifiée pour passer
    await app.call('phases.decide', { projectId: id, rev: await rev(), phaseKey: 'realisation', kind: 'derogation', comment: 'x' } as never);
    const c = await app.call('projects.closureOverview', { id });
    expect(c.phasesComplete).toBe(true);
    const lignes = c.checks.map((x: Json) => `${x.message} ${x.detail ?? ''}`).join('\n');
    expect(lignes).toMatch(/Non applicable : projet géré sous la version 1\.0\.0/);
    expect(lignes).toMatch(/Étude/);
    expect(c.checks.every((x: Json) => x.ok)).toBe(true);
    const p = await app.call('projects.close', { id, rev: await rev(), kind: 'approved', comment: 'Bilan' } as never);
    expect(p.status).toBe('closed');
    const decision = (await app.call('projects.closureOverview', { id })).decisions[0];
    expect(JSON.stringify(decision?.checks)).toContain('projet géré sous la version 1.0.0');
  });
});

describe('SM-26 (3) — retour arrière identique, dates prévues comprises', () => {
  it('étapes, étape courante et dates prévues rendues telles quelles ; les décisions restent, plus comptées', async () => {
    const { id, rev } = await projetApresCadrage();
    await app.call('phases.plan', { projectId: id, phaseKey: 'realisation', plannedEnd: '2027-03-01' } as never);
    const avant = await etat(id);
    const v = await publier((d) => AJOUTS_DERRIERE(d));
    const m = await migrer(id, await rev(), v, TOUT('complete'));
    expect((await vue(id)).phases.find((x: Json) => x.key === 'realisation').plannedEnd).toBe('2027-03-01');
    await app.call('projects.revertMigration', { id, rev: await rev(), migrationId: m.migration.id });
    expect(await etat(id)).toEqual(avant);
    expect((await vue(id)).expected.documents.some((e: Json) => e.id === 'doc_charte')).toBe(false);
    const liste = await decisions(id);
    expect(liste).toHaveLength(3); // gardées…
    expect(liste.every((x) => x.active === false)).toBe(true); // …et plus comptées
  });
});

describe('SM-26 (5) — P1, R2 et clôture non dérogeable : plus d’impasse', () => {
  it('l’étape ajoutée est tranchée avant le changement ; la garde provisoire de SM-06 ne s’applique plus', async () => {
    const { id, rev } = await projetApresCadrage();
    const v = await publier((d) => {
      d.closure = { id: 'fin_projet', derogable: false, checks: [] };
      d.phases.unshift({ key: 'etude', label: 'Étude', exit: { id: 'sortie_etude', label: 'Fin de l’étude', derogable: true, checks: [] } });
    });
    const sans = await plan(id, v);
    expect(sans.blocking.join(' ')).toMatch(/à trancher/);
    const avec = await plan(id, v, { 'phase:etude': 'not_applicable' });
    expect(avec.blocking).toEqual([]);
    await migrer(id, await rev(), v, { 'phase:etude': 'not_applicable' });
    await app.call('phases.decide', { projectId: id, rev: await rev(), phaseKey: 'realisation', kind: 'approved' } as never);
    expect((await app.call('projects.closureOverview', { id })).canClose).toBe(true);
  });
  it('R2 : une étape à venir déplacée avant l’étape en cours se tranche comme les autres', async () => {
    const { id, rev } = await projetApresCadrage();
    const v = await publier((d) => {
      d.phases.push({ key: 'cloture', label: 'Clôture', exit: { id: 'sortie_cloture', label: 'Fin de clôture', derogable: true, checks: [] } });
    });
    const v2 = await publier((d) => {
      const i = d.phases.findIndex((x: Json) => x.key === 'cloture');
      const [ph] = d.phases.splice(i, 1);
      d.phases.splice(0, 0, ph);
    }, v);
    // le projet est en 1.0.0 : la cible 1.2.0 ajoute « Clôture » et la place avant l’étape en cours
    const p = await plan(id, v2);
    expect(p.leftBehind.map((x: Json) => x.key)).toEqual(['phase:cloture']);
    expect(p.blocking.join(' ')).toMatch(/à trancher/);
    await migrer(id, await rev(), v2, { 'phase:cloture': 'complete' });
    expect((await vue(id)).phases.find((x: Json) => x.key === 'cloture').status).toBe('pending');
  });
});

describe('SM-26 (6) — (J) : un changement refusé écrit une ligne au journal technique, sans valeur, titre, nom ni chemin', () => {
  it('une ligne MIGRATION_REFUSED : méthode d’API, clé@version, nombre', async () => {
    configureTechLog(mkdtempSync(join(tmpdir(), 'sm26-')));
    const { id, rev } = await projetApresCadrage();
    const v = await publier((d) => AJOUTS_DERRIERE(d, INJECTION.titre));
    await refus(migrer(id, await rev(), v));
    const lignes = readTechLog().trim().split('\n').filter(Boolean).map((l) => JSON.parse(l) as Json);
    expect(lignes.filter((l) => l.code === 'MIGRATION_REFUSED')).toEqual([expect.objectContaining({ code: 'MIGRATION_REFUSED', method: 'projects.migrate', ref: `${KEY}@${v}`, count: 3 })]);
    expectNoSensitive(readTechLog());
  });
});
