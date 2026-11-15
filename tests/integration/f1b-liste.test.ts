/**
 * F1B étape 4 — la liste juge la signature de chaque entrée sur l'en-tête seul : jamais un corps lu, jamais une clé créée, jamais
 * de déverrouillage. Un fichier d'une personne inconnue reste visible (pour la reconnaître). Écrit dans la même passe que le code.
 */
import { closeSync, ftruncateSync, openSync, readFileSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { listProjectFiles, readHeaderOf } from '../../src/backend/modules/projectfile/list';
import { call, ownFingerprint, ownProject, plant, rewriteHeader, signKit, split, stationState, type SignKit } from './f1b-montage';

let kit: SignKit;
let paulFile = '';
let leaFile = '';
beforeAll(async () => {
  kit = await signKit({ lea: true });
  const dep = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
  paulFile = join(kit.reserved, dep.fileName);
  const own = await ownProject(kit.lea!, 'Projet de Léa');
  const l = await call(kit.lea!.app, 'projectfile.deposit', { projectId: own, plain: true });
  leaFile = join(kit.reserved, l.fileName);
}, 240_000);
afterAll(() => kit?.env.cleanup());

const byName = (list: any, path: string) => list.entries.find((e: any) => path.endsWith(e.fileName));
const listAs = (s: typeof kit.marie) => call(s.app, 'projectfile.list', {});

describe('F1B — l’état de signature de chaque entrée', () => {
  it('chez Paul : ses fichiers sont « mine », ceux de Léa « unknown » mais listés (on peut les reconnaître)', async () => {
    const list = await listAs(kit.paul);
    expect(byName(list, paulFile).signature).toMatchObject({ state: 'mine', nameConfirmed: true, fingerprint: ownFingerprint(kit.paul) });
    const lea = byName(list, leaFile);
    expect(lea.status).toBe('ok');
    expect(lea.signature).toMatchObject({ state: 'unknown', name: 'Léa', nameConfirmed: false });
    expect(lea.signature.short).toMatch(/^[0-9A-F]{4} [0-9A-F]{4} [0-9A-F]{4}$/);
  });
  it('après reconnaissance : « recognized » avec le nom confirmé ici (jamais celui du fichier)', async () => {
    await call(kit.paul.app, 'projectfile.recognize', { filePath: leaFile, name: 'Léa Martin' });
    expect(byName(await listAs(kit.paul), leaFile).signature).toMatchObject({ state: 'recognized', name: 'Léa Martin', nameConfirmed: true });
    await call(kit.paul.app, 'projectfile.retire', { fingerprint: ownFingerprint(kit.lea!) });
    expect(byName(await listAs(kit.paul), leaFile).signature.state).toBe('retired');
    await call(kit.paul.app, 'projectfile.recognize', { filePath: leaFile, name: 'Léa Martin' });
    expect(byName(await listAs(kit.paul), leaFile).signature.state).toBe('recognized');
  });
  it('sans signature (version 1), signature fausse : « unsigned » et « invalid », entrées listées avec leur statut de fichier', async () => {
    const old = plant(kit, '20261001-ancien-aaaaaaaa.posprojet', readFileSync(paulFile));
    rewriteHeader(old, ({ signature: _s, ...h }) => ({ ...h, formatVersion: 1 }), null);
    const fake = plant(kit, '20261001-faux-bbbbbbbb.posprojet', readFileSync(paulFile));
    rewriteHeader(fake, (h) => ({ ...h, createdAt: '2026-09-01T00:00:00.000Z' }), null);
    const list = await listAs(kit.marie);
    expect(byName(list, old)).toMatchObject({ status: 'ok', signature: { state: 'unsigned', fingerprint: null } });
    expect(byName(list, fake)).toMatchObject({ status: 'ok', signature: { state: 'invalid', fingerprint: null } });
  });
  it('un lien, un dossier, des noms réservés ou de programme : ignorés comme avant, signés ou non', async () => {
    const before = (await listAs(kit.marie)).entries.length;
    for (const name of ['CON.posprojet', 'a:b.posprojet']) {
      try {
        plant(kit, name, readFileSync(paulFile));
      } catch (e) {
        // Windows : « CON » est un périphérique (ouverture refusée sans console) et « a:b » désigne un flux de « a » ; sous Linux l'écriture doit réussir.
        if (process.platform !== 'win32') throw e;
      }
    }
    plant(kit, 'x.posprojet.exe', readFileSync(paulFile));
    symlinkSync(paulFile, join(kit.reserved, 'lien.posprojet'));
    const list = await listAs(kit.marie);
    expect(list.entries.length).toBe(before);
    expect(list.entries.map((e: any) => e.fileName)).not.toEqual(expect.arrayContaining(['CON.posprojet', 'lien.posprojet']));
  });
});

describe('F1B — la liste ne lit jamais un corps, ne crée jamais de clé, ne déverrouille jamais', () => {
  it('un corps de 60 Mio derrière un en-tête signé par un inconnu : la liste répond sans le lire', async () => {
    const big = plant(kit, '20261001-gros-cccccccc.posprojet', readFileSync(leaFile));
    const { header } = split(readFileSync(big));
    // Le corps annoncé est énorme et absent : un lecteur de corps échouerait ; la liste n'en lit rien.
    rewriteHeader(big, (h) => ({ ...h, body: { ...header.body, bytes: 60 * 1024 * 1024 } }), kit.lea!);
    const fd = openSync(big, 'r+');
    ftruncateSync(fd, readFileSync(big).indexOf(10) + 1 + 60 * 1024 * 1024);
    closeSync(fd);
    const t0 = Date.now();
    const list = await listAs(kit.marie);
    expect(Date.now() - t0).toBeLessThan(3000);
    expect(byName(list, big).signature.state).toBe('unknown');
  });
  it('lecteur d’en-tête injecté : la liste ne lit que les en-têtes (aucun autre accès au fichier)', async () => {
    let reads = 0;
    const s = kit.marie.app.requireSession();
    const list = await listProjectFiles(s, { secrets: kit.marie.vault, readHeader: (p) => (reads++, readHeaderOf(p)) });
    expect(reads).toBe(list.entries.length);
  });
  it('coffre verrouillé : la liste est servie, ses propres fichiers deviennent « unknown », aucune invite, rien d’écrit', async () => {
    kit.paul.vault.locked = true;
    const writes = kit.paul.vault.writes;
    const before = stationState(kit, kit.paul);
    const list = await listAs(kit.paul);
    expect(byName(list, paulFile).signature.state).toBe('unknown');
    expect(kit.paul.vault.writes).toBe(writes);
    kit.paul.vault.locked = false;
    expect(stationState(kit, kit.paul)).toBe(before);
    expect(byName(await listAs(kit.paul), paulFile).signature.state).toBe('mine');
  });
  it('espace neuf et coffre vide : la liste ne crée aucune clé', async () => {
    const fresh = kit.lea!;
    fresh.vault.inner.delete('projectfile/signing-key');
    const writes = fresh.vault.writes;
    await listAs(fresh);
    expect(fresh.vault.inner.keys()).toEqual([]);
    expect(fresh.vault.writes).toBe(writes);
  });
});
