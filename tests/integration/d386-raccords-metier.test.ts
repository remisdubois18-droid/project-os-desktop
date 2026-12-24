/**
 * D-386 (audit du 2026-12-16, chantier F3 « raccords métier ») — par l'API réelle du produit, sur les deux méthodes fournies :
 * - FUN-N27 : une date de fin avant la date de début est refusée sur la fiche du projet, la mise en production (bascule, garantie), le
 *   marché et la campagne de recette, avec le même message clair que l'échéance d'une action ;
 * - FUN-N19 : les impacts d'une demande de changement approuvée sont réglés par la méthode par phases (bloc `modules.changes`) ;
 * - FUN-N21 : le champ libre « Participants » de la réunion n'existe plus ; le passage depuis la version précédente l'annonce ;
 * - FUN-N30 : la réouverture d'un projet figure au registre des décisions, avec son motif, entre les deux clôtures ;
 * - FUN-N22 : la recherche trouve le texte de la fiche du projet, un champ texte court d'un élément et un participant de réunion.
 * Valeurs attendues écrites à la main.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { resolveChangesConfig } from '../../src/core/changes/config';
import { phasesMethod } from '../../src/core/methods/builtin/phases';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace fictif' });
});
afterEach(() => env.cleanup());

const refusal = async (p: Promise<unknown>): Promise<string> => {
  try {
    await p;
  } catch (e) {
    const err = e as { code?: string; details?: unknown };
    expect(err.code).toBe('VALIDATION');
    return (Array.isArray(err.details) ? (err.details as { message: string }[]) : []).map((i) => i.message).join(' | ');
  }
  throw new Error('écriture acceptée alors qu’elle devait être refusée');
};

describe('D-386 — versions courantes', () => {
  it('simple 1.16.0 et par phases 1.14.0 (mots-finaux) sont proposées aux projets neufs', async () => {
    expect((await app.call('projects.create', { name: 'S', methodKey: 'builtin.simple' })).methodVersion).toBe('1.16.0');
    expect((await app.call('projects.create', { name: 'P', methodKey: 'builtin.phases' })).methodVersion).toBe('1.14.0');
  });
});

describe('FUN-N27 — dates incohérentes refusées', () => {
  for (const key of ['builtin.simple', 'builtin.phases'] as const) {
    it(`${key} : fiche du projet (création et enregistrement) et mise en production`, async () => {
      expect(await refusal(app.call('projects.create', { name: 'Dates', methodKey: key, fields: { date_debut: '2027-03-01', date_fin: '2027-01-15' } }))).toBe(
        'La date de fin prévue ne peut pas précéder la date de début.',
      );
      const p = await app.call('projects.create', { name: 'Dates', methodKey: key, fields: { date_debut: '2027-03-01', date_fin: '2027-06-30' } });
      expect(await refusal(app.call('projects.update', { id: p.id, rev: p.rev, fields: { date_fin: '2027-01-15' } }))).toBe('La date de fin prévue ne peut pas précéder la date de début.');
      // Un renommage seul reste possible (aucun champ ne change).
      await app.call('projects.update', { id: p.id, rev: p.rev, name: 'Dates renommé' });

      expect(
        await refusal(app.call('items.create', { projectId: p.id, typeKey: 'mise_en_production', title: 'Bascule', fields: { debut: '2027-05-22', fin_garantie: '2027-05-01' } })),
      ).toBe('La fin de la période de garantie ne peut pas précéder la date de bascule.');
      expect(await refusal(app.call('items.create', { projectId: p.id, typeKey: 'mise_en_production', title: 'Bascule', fields: { debut: '2027-05-22', fin: '2027-05-20' } }))).toContain(
        'La fin de la bascule ne peut pas précéder la date de bascule.',
      );
      const mep = await app.call('items.create', { projectId: p.id, typeKey: 'mise_en_production', title: 'Bascule', fields: { debut: '2027-05-22', fin: '2027-05-23', fin_garantie: '2027-06-30' } });
      expect(mep.fields).toMatchObject({ fin_garantie: '2027-06-30' });
    });
  }

  it('fiche déjà incohérente reçue d’une ancienne version : ses autres champs restent modifiables, une nouvelle incohérence est refusée', async () => {
    const p0 = await app.call('projects.create', { name: 'Ancien', methodKey: 'builtin.simple', methodVersion: '1.10.0', fields: { date_debut: '2027-03-01', date_fin: '2027-01-15' } });
    const { project: p1 } = await app.call('projects.migrate', { id: p0.id, rev: p0.rev, toVersion: '1.12.0' });
    const p2 = await app.call('projects.update', { id: p1.id, rev: p1.rev, name: 'Ancien renommé', fields: { contexte: 'Repris après migration' } });
    expect(p2.fields).toMatchObject({ contexte: 'Repris après migration', date_fin: '2027-01-15' });
    const p3 = await app.call('projects.update', { id: p2.id, rev: p2.rev, fields: { date_fin: '2027-06-30' } });
    expect(await refusal(app.call('projects.update', { id: p3.id, rev: p3.rev, fields: { date_fin: '2027-01-15' } }))).toBe('La date de fin prévue ne peut pas précéder la date de début.');
  });

  it('par phases : marché et campagne de recette', async () => {
    const p = await app.call('projects.create', { name: 'Achats', methodKey: 'builtin.phases' });
    expect(await refusal(app.call('items.create', { projectId: p.id, typeKey: 'marche', title: 'Marché', fields: { date_debut: '2027-01-01', date_fin: '2026-12-31' } }))).toContain(
      'La date de fin du marché ne peut pas précéder sa date de début.',
    );
    expect(await refusal(app.call('items.create', { projectId: p.id, typeKey: 'campagne', title: 'Recette', fields: { debut: '2027-02-10', fin: '2027-02-01' } }))).toBe(
      'La fin de la campagne ne peut pas précéder son début.',
    );
  });
});

describe('FUN-N19 — impacts des changements réglés par la méthode par phases', () => {
  it('le bloc « changes » désigne les deux champs d’impact', () => {
    const r = resolveChangesConfig(phasesMethod);
    expect(r.issues).toEqual([]);
    expect(r.source).toBe('method');
    expect(r.config?.types).toEqual([{ typeKey: 'changement', delayField: 'impact_delai', costField: 'impact_cout', urgencyField: 'urgence', deciderField: 'decideur', dueField: 'reponse_avant' }]);
  });
});

describe('FUN-N21 — une seule liste de participants', () => {
  it('le champ libre a disparu des deux méthodes ; le passage l’annonce', async () => {
    for (const def of [simpleMethod, phasesMethod]) expect(def.objectTypes.find((t) => t.key === 'reunion')?.fields.map((f) => f.key)).not.toContain('participants');
    const p = await app.call('projects.create', { name: 'Ancien', methodKey: 'builtin.simple', methodVersion: '1.10.0' });
    await app.call('items.create', { projectId: p.id, typeKey: 'reunion', title: 'Comité', fields: { date_reunion: '2027-01-10', participants: 'Sophie Lemoine' } });
    const plan = await app.call('projects.migrationPlan', { id: p.id, toVersion: '1.12.0' });
    expect(plan.blocking).toEqual([]);
    expect(plan.dataLoss).toMatchObject([{ ref: 'R-1', field: 'participants', value: 'Sophie Lemoine' }]);
  });
});

describe('FUN-N30 — réouverture au registre des décisions', () => {
  it('clôture, réouverture motivée, clôture : trois lignes, la réouverture entre les deux', async () => {
    const p = await app.call('projects.create', { name: 'Clôtures', methodKey: 'builtin.simple' });
    const rev = async () => (await app.call('projects.get', { id: p.id })).project.rev;
    await app.call('projects.close', { id: p.id, rev: await rev(), kind: 'approved', comment: 'Premier bilan.' });
    await app.call('projects.reopen', { id: p.id, rev: await rev(), reason: 'Bascule non terminée : la garantie reste à suivre.' });
    await app.call('projects.close', { id: p.id, rev: await rev(), kind: 'approved_with_reserves', comment: 'Second bilan.', reserves: 'Garantie à suivre.' });
    const reg = await app.call('decisions.register', { projectId: p.id });
    const lines = [...reg.entries].sort((a, b) => (a.at ?? '').localeCompare(b.at ?? '')).map((e) => [e.sourceLabel, e.outcomeLabel, e.reason]);
    expect(lines).toEqual([
      ['Clôture', 'Validé', 'Premier bilan.'],
      ['Réouverture', 'Projet rouvert', 'Bascule non terminée : la garantie reste à suivre.'],
      ['Clôture', 'Validé avec réserves', 'Second bilan.'],
    ]);
    expect(reg.entries.find((e) => e.source === 'reopening')?.target).toEqual({ kind: 'tab', tab: 'sheet', anchor: null });
  });
});

describe('FUN-N22 — recherche élargie', () => {
  it('texte de la fiche, champ texte court d’un élément, participant de réunion', async () => {
    const p = await app.call('projects.create', { name: 'Téléphonie', methodKey: 'builtin.simple', fields: { objectifs: 'Remplacer avant la fin de maintenance' } });
    await app.call('items.create', { projectId: p.id, typeKey: 'mise_en_production', title: 'MEP', fields: { changement: 'Nouvel autocommutateur' } });
    const r = await app.call('items.create', { projectId: p.id, typeKey: 'reunion', title: 'Comité de lancement', fields: { date_reunion: '2027-01-10' } });
    await app.call('meetings.addParticipant', { meetingId: r.id, name: 'Sophie Lemoine', attendance: 'present' });
    const found = async (query: string) => (await app.call('search.run', { query })).hits.map((h) => `${h.kind}:${h.title}`);
    expect(await found('fin de maintenance')).toContain('project:Téléphonie');
    expect(await found('autocommutateur')).toContain('card:MEP');
    expect(await found('Sophie Lemoine')).toContain('meeting:Comité de lancement');
  });
});
