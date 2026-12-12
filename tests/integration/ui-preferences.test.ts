/**
 * Chantier U, lot U3 (ADR-U1 v3) : module `ui` sur l'application backend réelle. Espace individuel (clé `local`),
 * portées et formats contrôlés, retour au modèle, adoption d'un modèle fourni en une seule transaction, modèles
 * d'équipe (révision, Journal, retrait), espace d'équipe (clé du compte ; la disposition `local` reste reprenable).
 * (Les essais du mode équipe — comptes, rôles, droits, postes, point — ont été retirés avec le mode équipe, D-313.)
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { providedMenu } from '../../src/core/ui/templates';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const menu = (label: string) => ({ ...providedMenu('complet', { team: false }), groups: [{ key: 'g', label, entries: ['studio', 'shell:projects'] }] });

describe('préférences d’interface (module ui)', () => {
  it('espace individuel : clé `local`, rien d’enregistré au départ, écriture, lecture, retour au modèle', async () => {
    expect(await app.call('ui.getPreferences')).toEqual({ accountKey: 'local', writesTo: 'workspace', entries: [], localAvailable: false });
    const r = await app.call('ui.setPreferences', { scope: 'menu', data: menu('Mon groupe') });
    expect(r).toMatchObject({ scope: 'menu', rev: 1 });
    expect((await app.call('ui.setPreferences', { scope: 'menu', data: menu('Renommé') })).rev).toBe(2);
    const got = await app.call('ui.getPreferences');
    expect(got.entries).toHaveLength(1);
    expect(got.entries[0]).toMatchObject({ scope: 'menu', savedOn: 'workspace', rev: 2 });
    expect(got.entries[0]!.data).toMatchObject({ groups: [{ label: 'Renommé' }] });
    await app.call('ui.resetPreferences', { scope: 'menu' });
    expect((await app.call('ui.getPreferences')).entries).toEqual([]);
  });

  it('portée et format contrôlés ; une préférence n’écrit aucun événement au Journal', async () => {
    await expect(app.call('ui.setPreferences', { scope: 'home', data: menu('X') })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('ui.setPreferences', { scope: 'dashboard:-x', data: menu('X') } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    const before = await app.call('history.list', { limit: 1000 });
    await app.call('ui.setPreferences', { scope: 'menu', data: menu('Sans trace') });
    expect((await app.call('history.list', { limit: 1000 })).length).toBe(before.length);
  });

  it('adopter un modèle fourni écrit menu et « Mon travail » ensemble', async () => {
    expect(await app.call('ui.adoptTemplate', { from: 'essentiel' })).toEqual({ scopes: ['menu', 'home'] });
    const got = await app.call('ui.getPreferences');
    expect(got.entries.map((e) => e.scope)).toEqual(['home', 'menu']);
    expect(got.entries.find((e) => e.scope === 'menu')!.data).toMatchObject({ base: 'essentiel' });
  });

  it('modèles : fournis toujours proposés ; espace neuf, non antérieur au module', async () => {
    const t = await app.call('ui.listTemplates');
    expect(t.templates.map((x) => x.ref)).toEqual(['personne-seule', 'essentiel', 'complet']);
    expect(t.existedBeforeUi).toBe(false);
  });

  it('modèle d’équipe : publication au Journal, adoption, contrôle de révision, retrait sans toucher aux dispositions', async () => {
    const pub = await app.call('ui.publishTeamTemplate', { name: 'Modèle du service', data: { menu: menu('Service') } });
    expect(pub).toMatchObject({ kind: 'team', name: 'Modèle du service', rev: 1 });
    const journal = await app.call('history.list', { limit: 10 });
    expect(journal.some((e) => e.entityKind === 'ui_template' && e.action === 'ui.template.published')).toBe(true);
    expect(await app.call('ui.adoptTemplate', { from: pub.ref })).toEqual({ scopes: ['menu'] });
    const id = pub.ref.slice('team:'.length);
    await expect(app.call('ui.publishTeamTemplate', { id, rev: 9, name: 'Autre', data: { menu: menu('X') } })).rejects.toMatchObject({ code: 'CONFLICT' });
    await app.call('ui.retireTeamTemplate', { id, rev: 1, reason: 'Remplacé' });
    expect((await app.call('ui.listTemplates')).templates.map((x) => x.ref)).toEqual(['personne-seule', 'essentiel', 'complet']);
    expect((await app.call('ui.getPreferences')).entries[0]!.data).toMatchObject({ base: pub.ref });
    await expect(app.call('ui.adoptTemplate', { from: pub.ref })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

});

/**
 * Garde-fous du serveur (MC73-UA-1, UA-2, UA-9) : chacun de ces essais échoue si le garde-fou est retiré.
 */
describe('préférences d’interface : garde-fous', () => {
  const big = () => ({ ...menu('X'), groups: Array.from({ length: 40 }, (_, i) => ({ key: `g${i}`, label: 'É'.repeat(80), entries: Array.from({ length: 200 }, (__, j) => `rubrique.${i}.${j}`) })) });

  it('document de plus de 64 Kio refusé', async () => {
    await expect(app.call('ui.setPreferences', { scope: 'menu', data: big() })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('64 Kio') });
  });

});

describe('préférences d’interface : écriture « poste » (§4.3)', () => {
  it('une écriture « poste » est refusée quand ce poste enregistre dans l’espace (MC73-UA-9)', async () => {
    await expect(app.call('ui.setStationPreferences', { scope: 'menu', data: menu('Inutile') })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});
