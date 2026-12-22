/**
 * E1-METHODE-GUIDEE, étape 1 (SM-11 : création en UN appel, `methods.createDraft` avec la définition initiale) ;
 * ici sur le vrai moteur, sans écran (les gestes de l'écran se prouvent à l'e2e). Preuves : `methods.validate` ne trouve aucun
 * problème sur une définition construite ; le brouillon relu est égal en forme canonique à la définition construite, hors clé et
 * version ; un doublon de clé donne `CONFLICT` ; un échec d'écriture ne laisse ni brouillon, ni archive (une seule transaction) ;
 * rejeu du couple sur un second poste qui possède déjà la même clé (CONSTAT E1, écrit dans la sortie).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { canonicalJson } from '../../src/core/domain/canonical';
import { slugify } from '../../src/core/domain/text';
import { buildGuidedDraft, emptyAnswers, validateAnswers, type GuidedAnswers, type StagePlan } from '../../src/core/studio/guided';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => {
  env?.cleanup();
});

/** Clé que l'écran calcule (`uniqueMethodKey` de CreateDialogs : `user.` + nom, suffixe `_2`… si prise). */
function screenKey(name: string, taken: readonly string[]): string {
  const base = `user.${slugify(name)}`;
  let key = base;
  for (let i = 2; taken.includes(key); i++) key = `${base}_${i}`;
  return key;
}

const FREE: StagePlan = { kind: 'free' };
function answers(partial: Partial<GuidedAnswers>): GuidedAnswers {
  return { ...emptyAnswers(), name: 'Suivi des travaux', genres: ['action', 'decision', 'document'], views: ['list', 'kanban', 'calendar'], ...partial };
}
const CASES: [string, GuidedAnswers][] = [
  ['étapes fixes, décisions, documents', answers({})],
  ['tableau libre', answers({ genres: ['action', 'reunion'], views: ['kanban'], kinds: { action: { stages: FREE } } })],
  ['risques et noms libres', answers({ genres: ['autre', 'risque', 'document'], otherNames: ['Contrat'], documentNames: ['Compte rendu', 'Rapport'], views: ['list', 'timeline'] })],
];

describe('brouillon créé par l’assistant sur le vrai moteur', () => {
  it.each(CASES)('%s : aucun problème de validation, brouillon relu égal à la définition construite', async (_label, a) => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    expect(validateAnswers(a)).toEqual([]);
    const built = buildGuidedDraft(a);
    expect((await app.call('methods.validate', { definition: built })).issues).toEqual([]);

    const methods = await app.call('methods.list', { includeDrafts: true });
    const key = screenKey(a.name, methods.map((m) => m.key));
    const version = '1.0.0';
    const created = await app.call('methods.createDraft', { key, version, name: a.name.trim() });
    // Clé et version rendues telles que l'écran les a calculées.
    expect([created.key, created.version, created.status]).toEqual([key, version, 'draft']);
    const written = await app.call('methods.updateDraft', { key, version, definition: { ...built, key, version } });
    const read = await app.call('methods.get', { key, version });
    expect(read.checksum).toBe(written.checksum);
    // STU-05 : même contenu, enregistré au format 2 (celui qui se signe).
    expect(canonicalJson({ ...read.definition, key: '', version: '' })).toBe(canonicalJson({ ...built, key: '', version: '', formatVersion: 2 }));
    expect(read.definition.key).toBe(key);
    expect(read.definition.version).toBe(version);
    // Le brouillon se lit et se revalide comme n'importe quel brouillon fait à la main.
    expect((await app.call('methods.validate', { definition: read.definition })).issues).toEqual([]);
  });

  it('un doublon de clé donne CONFLICT (comme « Nouvelle méthode »), la clé suivante est libre', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    await app.call('methods.createDraft', { key: 'user.suivi_des_travaux', version: '1.0.0', name: 'Suivi des travaux' });
    await expect(app.call('methods.createDraft', { key: 'user.suivi_des_travaux', version: '1.0.0', name: 'Suivi des travaux' })).rejects.toMatchObject({ code: 'CONFLICT' });
    const methods = await app.call('methods.list', { includeDrafts: true });
    const next = screenKey('Suivi des travaux', methods.map((m) => m.key));
    expect(next).toBe('user.suivi_des_travaux_2');
    await expect(app.call('methods.createDraft', { key: next, version: '1.0.0', name: 'Suivi des travaux' })).resolves.toMatchObject({ key: next });
  });

  it('une définition mal formée est refusée à l’écriture : ni brouillon, ni archive, ni événement (SM-11, un seul appel)', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const bad = { ...buildGuidedDraft(answers({})), views: [{ key: 'v', label: 'V', kind: 'inconnue', typeKeys: ['action'] }] } as unknown;
    const db = app.requireSession().db;
    const before = db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'method'`)!.n;
    await expect(app.call('methods.createDraft', { key: 'user.echec', version: '1.0.0', name: 'Échec', definition: bad as never })).rejects.toBeTruthy();
    expect((await app.call('methods.list', { includeDrafts: true })).some((m) => m.key === 'user.echec')).toBe(false);
    expect(db.all('SELECT 1 FROM method_draft_archive')).toEqual([]);
    expect(db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'method'`)!.n).toBe(before);
  });
});
