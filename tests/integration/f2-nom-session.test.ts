/**
 * F2 étape 4 — nom de session du poste : confirmé au premier geste de partage (sans saisie libre), puis modifiable une seule fois,
 * après un avertissement. Le verrou protège la traçabilité, pas la sécurité (limite dite). Postes simulés : une application par
 * poste, chacune avec ses réglages.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { AppSettingsStore } from '../../src/backend/app/settings';
import { isStationHistory } from '../../src/backend/modules/sync/station';
import { NAME_PHRASES } from '../../src/core/domain/session-name';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const call = (x: BackendApp, m: string, p?: unknown): Promise<any> => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p);
const reject = (p: Promise<unknown>): Promise<any> => p.then(() => null, (e) => e);
const poste = (name: string, dir = name): BackendApp => {
  env ??= testEnv();
  return env.makeApp({ settingsDir: join(env.root, `reglages-${dir}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name });
};
const withSpace = async (app: BackendApp, dir = 'espace'): Promise<void> => {
  await call(app, 'workspace.create', { directory: join(env.root, 'espaces', dir), name: 'Espace' });
};
const nameEvents = (app: BackendApp): any[] => app.requireSession().db.all("SELECT * FROM events WHERE entity_kind = 'profile' ORDER BY seq");

describe('F2 — nom de session : confirmation', () => {
  it('profil neuf : non confirmé, une modification restante, historique vide', async () => {
    const app = poste('Paul');
    expect(await call(app, 'profile.nameStatus', {})).toEqual({ name: 'Paul', confirmed: false, locked: false, changesLeft: 1, history: [] });
  });

  it('avant la confirmation, le nom se change librement, sans limite ni trace (UC-02)', async () => {
    const app = poste('Paul');
    await withSpace(app);
    for (const name of ['Pierre', 'Marie', 'Paul', '  Léa  ']) await call(app, 'profile.update', { name });
    expect((await call(app, 'profile.get', {})).name).toBe('Léa');
    expect(await call(app, 'profile.nameStatus', {})).toMatchObject({ name: 'Léa', confirmed: false, locked: false, changesLeft: 1, history: [] });
    expect(nameEvents(app)).toEqual([]);
  });

  it('profile.confirmName {} enregistre le nom tel qu’il est (corrigé librement avant), sans saisie ; la seconde confirmation ne change rien', async () => {
    const app = poste('Paul');
    await withSpace(app);
    await call(app, 'profile.update', { name: 'Paul Durand' });
    const s = await call(app, 'profile.confirmName', {});
    expect(s).toMatchObject({ name: 'Paul Durand', confirmed: true, locked: false, changesLeft: 1 });
    expect(s.history).toHaveLength(1);
    expect(s.history[0].name).toBe('Paul Durand');
    const again = await call(app, 'profile.confirmName', {});
    expect(again).toEqual(s);
    // Une saisie libre est refusée par le contrat : la confirmation n'a pas de paramètre.
    expect((await reject(call(app, 'profile.confirmName', { name: 'Autre' })))?.code).toBe('VALIDATION');
    expect(nameEvents(app)).toHaveLength(1);
    const ev = nameEvents(app)[0];
    expect(ev).toMatchObject({ action: 'profile.name_confirmed', entity_kind: 'profile', project_id: null });
    expect(JSON.parse(ev.data).summary).toBe('Nom de session confirmé');
    expect(ev.data).not.toContain('Paul Durand');
    expect(JSON.parse(ev.changes)).toEqual([{ field: 'name', before: 'Paul Durand', after: 'Paul Durand' }]);
  });

  it('sans espace ouvert : la confirmation fonctionne, aucun événement', async () => {
    const app = poste('Paul');
    expect(await call(app, 'profile.confirmName', {})).toMatchObject({ confirmed: true });
  });
});

describe('F2 — nom de session : une seule modification', () => {
  it('le même nom après la confirmation ne fait rien et ne consomme rien ; un autre nom sans avertissement est refusé sans rien consommer', async () => {
    const app = poste('Paul');
    await withSpace(app);
    await call(app, 'profile.confirmName', {});
    const before = await call(app, 'profile.nameStatus', {});
    expect(await call(app, 'profile.update', { name: 'Paul' })).toMatchObject({ name: 'Paul' });
    expect(await call(app, 'profile.update', { name: '  Paul ' })).toMatchObject({ name: 'Paul' });
    expect(await call(app, 'profile.nameStatus', {})).toEqual(before);
    const e = await reject(call(app, 'profile.update', { name: 'Pierre' }));
    expect(e).toMatchObject({ code: 'IMMUTABLE', details: { reason: 'name_confirmed' }, message: NAME_PHRASES.name_confirmed });
    const e2 = await reject(call(app, 'profile.update', { name: 'Pierre', acknowledged: false }));
    expect(e2?.details?.reason).toBe('name_confirmed');
    expect(await call(app, 'profile.nameStatus', {})).toEqual(before);
    expect(nameEvents(app)).toHaveLength(1); // la seule confirmation
  });

  it('avec l’avertissement montré : accepté une fois, historique et acteur du poste à jour ; le suivant est refusé avec la phrase exacte', async () => {
    const app = poste('Paul');
    await withSpace(app);
    const project = await call(app, 'projects.create', { name: 'Avant', methodKey: 'builtin.simple' });
    await call(app, 'profile.confirmName', {});
    const p = await call(app, 'profile.update', { name: 'Pierre', acknowledged: true });
    expect(p.name).toBe('Pierre');
    const s = await call(app, 'profile.nameStatus', {});
    expect(s).toMatchObject({ name: 'Pierre', confirmed: true, locked: true, changesLeft: 0 });
    expect(s.history.map((h: any) => h.name)).toEqual(['Paul', 'Pierre']);
    // L'acteur du poste est à jour : les actions suivantes portent le nouveau nom, les précédentes gardent l'ancien (limite écrite).
    const after = await call(app, 'projects.create', { name: 'Après', methodKey: 'builtin.simple' });
    const events = app.requireSession().db.all<any>("SELECT actor_name, project_id, action FROM events WHERE action = 'created' AND entity_kind = 'project'");
    expect(events.find((e) => e.project_id === project.id)!.actor_name).toBe('Paul');
    expect(events.find((e) => e.project_id === after.id)!.actor_name).toBe('Pierre');
    const e = await reject(call(app, 'profile.update', { name: 'Marie', acknowledged: true }));
    expect(e).toMatchObject({ code: 'IMMUTABLE', details: { reason: 'name_locked' }, message: NAME_PHRASES.name_locked });
    expect((await call(app, 'profile.get', {})).name).toBe('Pierre');
    // Le même nom reste sans effet une fois verrouillé.
    expect(await call(app, 'profile.update', { name: 'Pierre' })).toMatchObject({ name: 'Pierre' });
    const named = nameEvents(app);
    expect(named.map((x) => x.action)).toEqual(['profile.name_confirmed', 'profile.name_changed']);
    expect(JSON.parse(named[1].changes)).toEqual([{ field: 'name', before: 'Paul', after: 'Pierre' }]);
    expect(JSON.parse(named[1].data).summary).toBe('Nom de session changé');
    expect(named[1].data).not.toMatch(/Paul|Pierre/);
  });

  it('création d’un second espace avec un nom saisi différent après la confirmation : refusé, rien de consommé', async () => {
    const app = poste('Paul');
    await withSpace(app);
    await call(app, 'profile.confirmName', {});
    const before = await call(app, 'profile.nameStatus', {});
    await call(app, 'workspace.create', { directory: join(env.root, 'espaces', 'second'), name: 'Second' });
    const e = await reject(call(app, 'profile.update', { name: 'Un autre nom saisi' })); // ce que fait l'accueil à la création
    expect(e?.details?.reason).toBe('name_confirmed');
    expect(await call(app, 'profile.nameStatus', {})).toEqual(before);
    expect(await call(app, 'profile.update', { name: 'Paul' })).toMatchObject({ name: 'Paul' }); // le nom inchangé repasse sans rien brûler
  });

  it('nom vide, espaces seuls ou de 121 signes : refusé dans tous les états', async () => {
    const app = poste('Paul');
    for (const confirmed of [false, true]) {
      if (confirmed) await call(app, 'profile.confirmName', {});
      for (const name of ['', '   ', 'x'.repeat(121)]) expect((await reject(call(app, 'profile.update', { name, acknowledged: true })))?.code, `${confirmed}:${name.length}`).toBe('VALIDATION');
    }
    expect((await call(app, 'profile.get', {})).name).toBe('Paul');
  });
});

describe('F2 — nom de session : trace propre au poste, jamais fatale', () => {
  it('les actions profile.* sont des événements propres au poste : jamais dans un fichier du projet ni dans une comparaison', () => {
    for (const action of ['profile.name_confirmed', 'profile.name_changed']) expect(isStationHistory({ action, entity_kind: 'profile' }, new Set())).toBe(true);
  });

  it('un échec de la trace ne fait pas échouer le changement de nom du poste', async () => {
    const app = poste('Paul');
    await withSpace(app);
    await call(app, 'profile.confirmName', {});
    const session = app.requireSession();
    session.record = () => {
      throw new Error('écriture refusée');
    };
    const p = await call(app, 'profile.update', { name: 'Pierre', acknowledged: true });
    expect(p.name).toBe('Pierre');
    expect(await call(app, 'profile.nameStatus', {})).toMatchObject({ name: 'Pierre', locked: true });
    const c = poste('Léa', 'lea');
    await withSpace(c, 'espace-lea');
    c.requireSession().record = () => {
      throw new Error('écriture refusée');
    };
    expect(await call(c, 'profile.confirmName', {})).toMatchObject({ confirmed: true });
  });

  it('espace d’équipe : aucun événement profile.*, le verrou du poste reste ; les comptes ne sont pas touchés', async () => {
    const app = poste('Paul');
    await withSpace(app);
    const owner = (await call(app, 'access.enableTeam', { confirm: true })).currentAccount;
    expect(owner).toBeTruthy();
    const accountsBefore = await call(app, 'access.status', {});
    await call(app, 'profile.confirmName', {});
    await call(app, 'profile.update', { name: 'Pierre', acknowledged: true });
    expect(nameEvents(app)).toEqual([]);
    expect(await call(app, 'profile.nameStatus', {})).toMatchObject({ name: 'Pierre', locked: true });
    expect(JSON.stringify((await call(app, 'access.status', {})).accounts)).toBe(JSON.stringify(accountsBefore.accounts));
  });
});

describe('F2 — nom de session : réouverture et deux postes', () => {
  it('le verrou survit à la réouverture de l’application', async () => {
    const app = poste('Paul');
    await call(app, 'profile.confirmName', {});
    await call(app, 'profile.update', { name: 'Pierre', acknowledged: true });
    app.dispose();
    const again = env.makeApp({ settingsDir: join(env.root, 'reglages-Paul'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Autre' });
    expect(await call(again, 'profile.nameStatus', {})).toMatchObject({ name: 'Pierre', confirmed: true, locked: true, changesLeft: 0 });
    expect((await reject(call(again, 'profile.update', { name: 'Marie', acknowledged: true })))?.details?.reason).toBe('name_locked');
    expect(new AppSettingsStore(join(env.root, 'reglages-Paul')).get().nameHistory.map((h) => h.name)).toEqual(['Paul', 'Pierre']);
  });

  it('deux applications avec leurs propres réglages ne se verrouillent pas l’une l’autre', async () => {
    const a = poste('Paul');
    const b = poste('Marie');
    await call(a, 'profile.confirmName', {});
    await call(a, 'profile.update', { name: 'Pierre', acknowledged: true });
    expect(await call(b, 'profile.nameStatus', {})).toMatchObject({ name: 'Marie', confirmed: false, locked: false, changesLeft: 1 });
    expect((await call(b, 'profile.update', { name: 'Marion' })).name).toBe('Marion');
    mkdirSync(join(env.root, 'x'), { recursive: true });
  });
});
