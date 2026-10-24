/**
 * stu-T3a — Méthodes prêtes à l'emploi dans un espace réel : ajout sur demande (rien d'office), espace de clés `pret.`
 * réservé (écran, extension, pack), origine au Journal, projet réel avec chaque méthode (actions, risques, budget, charge,
 * réunions, documents, jalon), et partage en équipe avec un point : bibliothèque locale plus ancienne acceptée au rejeu,
 * méthode falsifiée refusée.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { METHOD_LIBRARY, type MethodLibraryEntry } from '../../src/core/methods/library';
import { buildPack, serializePack } from '../../src/core/studio/pack';
import { checksumOf } from '../../src/backend/util/hash';
import { starterItems } from '../../src/core/studio/starter-items';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  env?.cleanup();
});

async function workspace(): Promise<BackendApp> {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  return app;
}

const etapes = METHOD_LIBRARY.find((e) => e.definition.key === 'pret.etapes')!.definition;

describe('stu-T3a : ajout sur demande et réservation de `pret.`', () => {
  it('rien d’office ; ajout tracé « méthode prête à l’emploi ajoutée » ; second ajout sans effet ; méthodes fournies inchangées', async () => {
    const app = await workspace();
    const before = (await app.call('methods.list')).map((m) => `${m.key}@${m.version}`).sort();
    expect(before.some((id) => id.startsWith('pret.'))).toBe(false);
    const added = await app.call('methods.importDefinition', { definition: etapes });
    expect(added.created).toBe(true);
    expect(added.warnings).toBeUndefined();
    expect(added.record).toMatchObject({ key: 'pret.etapes', version: '1.0.0', status: 'published', origin: 'imported' });
    const event = (await app.call('history.list', { entityId: 'pret.etapes@1.0.0' })).find((e) => e.entityKind === 'method');
    expect(event?.action).toBe('library_added');
    expect((await app.call('methods.importDefinition', { definition: etapes })).created).toBe(false);
    const after = (await app.call('methods.list')).map((m) => `${m.key}@${m.version}`).sort();
    expect(after).toEqual([...before, 'pret.etapes@1.0.0'].sort());
  });

  it('réservation : brouillon `pret.x` refusé ; copie d’une méthode prête → nouvelle clé `user.` ; définition modifiée ou inconnue refusée', async () => {
    const app = await workspace();
    await expect(app.call('methods.createDraft', { key: 'pret.maison', name: 'Maison' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('« pret. » est réservé') });
    await app.call('methods.importDefinition', { definition: etapes });
    const copy = await app.call('methods.createDraft', { from: { key: 'pret.etapes', version: '1.0.0' } });
    expect(copy.key.startsWith('user.')).toBe(true);
    expect(copy.version).toBe('1.0.0');
    await expect(app.call('methods.importDefinition', { definition: { ...etapes, version: '1.1.0' } })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining('n’en fait pas partie'),
    });
    const forged = { ...etapes, name: 'Étapes contrôlées (modifiée)' };
    await expect(app.call('methods.importDefinition', { definition: forged })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('ne correspond pas') });
  });

  it('pack falsifié : aperçu « réservé » (une extension le refuse aussi), import refusé, clé cible `pret.` refusée', async () => {
    const app = await workspace();
    const forged = { ...etapes, description: `${etapes.description} Ajout.` };
    const file = join(env.root, 'faux.json');
    writeFileSync(file, serializePack(buildPack(forged, { author: '', exportedAt: '2026-10-24T00:00:00.000Z', software: { name: 'Project OS', version: '0' } }, checksumOf)));
    const preview = await app.call('studio.readPack', { path: file });
    expect(preview.install).toBe('reserved');
    expect(preview.suggestedKey).toBe('user.etapes');
    await expect(app.call('studio.importPack', { path: file, checksum: preview.checksum })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('studio.importPack', { path: file, checksum: preview.checksum, targetKey: 'pret.autre' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const ok = await app.call('studio.importPack', { path: file, checksum: preview.checksum, targetKey: 'user.etapes' });
    expect(ok.record.key).toBe('user.etapes');
  });

  it('version dépréciée puis remise en service', async () => {
    const app = await workspace();
    await app.call('methods.importDefinition', { definition: etapes });
    await app.call('methods.deprecate', { key: 'pret.etapes', version: '1.0.0', reason: 'Essai' });
    expect((await app.call('methods.importDefinition', { definition: etapes })).created).toBe(false);
    expect((await app.call('methods.get', { key: 'pret.etapes', version: '1.0.0' })).status).toBe('deprecated');
    expect((await app.call('methods.reinstate', { key: 'pret.etapes', version: '1.0.0' })).status).toBe('published');
  });
});

/** Valeur d'exemple valide pour un champ (première option, nombre, texte, date). */
function sample(def: MethodDefinition, typeKey: string): Record<string, unknown> {
  const type = def.objectTypes.find((t) => t.key === typeKey)!;
  const out: Record<string, unknown> = {};
  for (const f of type.fields) {
    if (f.formula || f.type === 'reference') continue;
    if (f.type === 'enum') out[f.key] = f.options![0]!.key;
    else if (f.type === 'number') out[f.key] = 3;
    else if (f.type === 'date') out[f.key] = f.key.includes('fin') || f.key.includes('echeance') ? '2026-11-20' : '2026-11-02';
    else if (f.type === 'person') out[f.key] = 'Alex Durand';
    else if (f.type === 'text' || f.type === 'longtext') out[f.key] = 'Exemple';
  }
  return out;
}

describe('stu-T3a : chaque méthode pilote un projet réel', () => {
  for (const entry of METHOD_LIBRARY) {
    it(`${entry.definition.name} : actions avec charge, risque coté, ligne budgétaire, réunion typée, document, jalon`, async () => {
      const app = await workspace();
      const def = entry.definition;
      await app.call('methods.importDefinition', { definition: def });
      const project = await app.call('projects.create', { name: 'Essai', methodKey: def.key, fields: { enveloppe_budgetaire: 10000 } });
      const byTrait = (trait: string) => def.objectTypes.find((t) => t.traits.includes(trait as never))!.key;
      for (const trait of ['action', 'risk', 'cost', 'document', 'decision']) {
        await app.call('items.create', { projectId: project.id, typeKey: byTrait(trait), title: `Élément ${trait}`, fields: sample(def, byTrait(trait)) as never });
      }
      const meetingTypes = (def.modules!.meetings as { meetingTypes: { key: string }[] }).meetingTypes;
      const meeting = await app.call('meetings.schedule', { projectId: project.id, title: 'Réunion', date: '2026-11-03', meetingType: meetingTypes[1]!.key });
      expect(meeting.meeting).toBeDefined();

      const risks = await app.call('risks.register', { projectId: project.id, scope: 'open' });
      expect(risks.configured).toBe(true);
      expect(risks.rows.length).toBe(1);
      const budget = await app.call('finance.budget', { projectId: project.id });
      expect(budget.configured).toBe(true);
      expect(budget.issues).toEqual([]);
      const workload = await app.call('finance.workload', { projectId: project.id });
      expect(JSON.stringify(workload)).toContain('Alex Durand');

      // Premier jalon : contrôlé ; s'il n'est pas rempli, pas de validation directe mais dérogation possible.
      const overview = await app.call('phases.overview', { projectId: project.id });
      expect(overview.current).toBe(def.phases[0]!.key);
      expect(overview.checks.length).toBe(def.phases[0]!.exit!.checks.length);
      const rev = (await app.call('projects.get', { id: project.id })).project.rev;
      if (!overview.canApprove) {
        await expect(app.call('phases.decide', { projectId: project.id, rev, phaseKey: def.phases[0]!.key, kind: 'approved' })).rejects.toMatchObject({ code: 'VALIDATION' });
        expect(overview.derogable).toBe(true);
        const after = await app.call('phases.decide', { projectId: project.id, rev, phaseKey: def.phases[0]!.key, kind: 'derogation', comment: 'Essai de dérogation' });
        expect(after.current).toBe(def.phases[1]!.key);
      }
      // Les éléments de départ de la méthode se créent tous (oracle de stu-C1 sur le contenu réel).
      for (const item of starterItems(def)) {
        if (def.objectTypes.find((t) => t.key === item.typeKey)!.traits.includes('meeting')) {
          await app.call('meetings.schedule', { projectId: project.id, typeKey: item.typeKey, title: item.title, date: '2026-11-04', meetingType: item.meetingType! });
        } else {
          await app.call('items.create', { projectId: project.id, typeKey: item.typeKey, title: item.title, fields: (item.fields ?? {}) as never, ...(item.phase !== undefined ? { phase: item.phase } : {}) });
        }
      }
    });
  }
});

describe('stu-T3a : partage en équipe par le point', () => {
  const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';

  async function team() {
    env = testEnv();
    const app = (name: string) => env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name });
    const a = app('Camille');
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    // B travaille sous un autre compte (un jeton par compte) : lecture et écriture sur l'espace.
    const lou = await a.call('access.createAccount', { name: 'Lou' });
    const rw = await a.call('access.createRole', {
      name: 'Lecture et écriture',
      permissions: [
        { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
        { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
      ],
    });
    await a.call('access.assign', { accountId: lou.id, roleId: rw.id, scope: { kind: 'workspace' } });
    const archive = join(env.root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    const pointDir = join(env.root, 'point');
    await openPointWorkspace(p, pointDir, archive);
    authority = new PointAuthority(p, pointDir);
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await a.call('sync.register');
    const token = (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token;
    const b = app('B');
    await b.call('sync.join', { url, profile: 'poste', token, directory: join(env.root, 'espaces', 'B') });
    await b.call('access.selectAccount', { accountId: lou.id });
    return { a, b, p };
  }

  it('ajout sur A reçu par B ; projet créé sur B accepté par le point', async () => {
    const { a, b } = await team();
    await a.call('methods.importDefinition', { definition: etapes });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    await b.call('sync.syncNow');
    expect((await b.call('methods.get', { key: 'pret.etapes', version: '1.0.0' })).status).toBe('published');
    await b.call('projects.create', { name: 'Sur B', methodKey: 'pret.etapes' });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
  });

  it('point à la bibliothèque plus ancienne : entrée inconnue acceptée au rejeu ; entrée connue falsifiée refusée', async () => {
    const { a } = await team();
    const library = METHOD_LIBRARY as MethodLibraryEntry[];
    // Poste plus récent : la bibliothèque de A a une entrée que celle du point n'a pas (même processus : on la retire avant le rejeu).
    const nouvelle: MethodDefinition = { ...structuredClone(etapes), key: 'pret.nouvelle', name: 'Nouvelle' };
    library.push({ definition: nouvelle, idea: 'Essai' });
    try {
      await a.call('methods.importDefinition', { definition: nouvelle });
    } finally {
      library.pop();
    }
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });

    // Entrée connue du point avec un autre contenu : refusée au rejeu.
    const falsifiee: MethodDefinition = { ...structuredClone(etapes), description: 'Contenu différent.' };
    const index = library.findIndex((e) => e.definition.key === 'pret.etapes');
    const original = library[index]!;
    library[index] = { definition: falsifiee, idea: 'Essai' };
    try {
      await a.call('methods.importDefinition', { definition: falsifiee });
    } finally {
      library[index] = original;
    }
    expect(await a.call('sync.syncNow')).toMatchObject({ refused: 1 });
  });
});
