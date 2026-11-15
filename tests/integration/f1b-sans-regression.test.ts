/**
 * F1B — non-régressions prouvées par essais nommés (aucune fonction livrée pour elles) : UC-02 (une personne seule qui ne partage rien
 * ne voit rien de nouveau et n'a aucune clé), UC-25 et UC-27 (les documents ne voyagent pas), UC-36 (aucun compte, aucun code d'équipe,
 * aucune règle de droit modifiés), SEC-REPLAY-NOYAU et SEC-REPLAY-IDENTIFIANTS (la signature n'allège aucune garde de F1A),
 * SEC-OUVERTURE-PROGRAMMES (un nom de programme n'est jamais ouvert, signé ou non). Écrit dans la même passe que le code.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cell, forge, setCell, setForgeSigner, table } from './f1a-montage';
import { call, failure, ownFingerprint, ownProject, plant, signKit, spaceFingerprint, stationState, type SignKit } from './f1b-montage';

let kit: SignKit;
let paulFile = '';
beforeAll(async () => {
  kit = await signKit({ lea: true });
  setForgeSigner(kit.paul.vault.inner);
  await call(kit.paul.app, 'projectfile.createSigner', {});
  paulFile = join(kit.reserved, (await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true })).fileName);
  await call(kit.marie.app, 'projectfile.recognize', { filePath: paulFile, name: 'Paul' });
}, 240_000);
afterAll(() => kit?.env.cleanup());

describe('UC-02 — une personne seule qui ne partage rien', () => {
  it('ouvrir la rubrique, lire la liste, regarder l’aperçu d’un don : aucune clé, aucune ligne, aucun événement de signature', async () => {
    const solo = kit.lea!;
    const own = await ownProject(solo, 'Mon projet');
    await call(solo.app, 'projectfile.list', {});
    await call(solo.app, 'projectfile.givePreview', { projectId: own });
    await call(solo.app, 'projectfile.signers', {});
    await call(solo.app, 'projectfile.refreshOwn', {});
    expect(solo.vault.inner.keys()).toEqual([]);
    expect(solo.vault.writes).toBe(0);
    expect(solo.app.requireSession().db.all("SELECT 1 FROM events WHERE entity_kind = 'project_signer_out'")).toEqual([]);
    expect(solo.app.requireSession().db.all('SELECT 1 FROM project_signers')).toEqual([]);
  });
});

describe('UC-25, UC-27 — les documents ne voyagent pas', () => {
  it('le fichier signé ne contient aucun octet de document, seulement l’inventaire ; la signature n’y change rien', async () => {
    const bytes = readFileSync(paulFile).toString('utf8');
    expect(bytes).not.toContain('Plan version un');
    expect(bytes).not.toContain('Plan version deux');
    expect(bytes).not.toContain('cartons, scotch');
    expect(JSON.parse(bytes.split('\n')[1]!).files.length).toBeGreaterThan(0); // l'inventaire est là
  });
});

describe('UC-36 — aucun compte, aucun code d’équipe, aucune règle de droit modifiés', () => {
  it('reconnaître, ne plus reconnaître, signer et remettre à jour ne touchent à aucune table d’accès', async () => {
    const db = kit.marie.app.requireSession().db;
    const access = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'access_%' ORDER BY name").map((t) => t.name);
    const snap = () => JSON.stringify(access.map((t) => db.all(`SELECT * FROM "${t}" ORDER BY rowid`)));
    const before = snap();
    await call(kit.marie.app, 'projectfile.retire', { fingerprint: ownFingerprint(kit.paul)! });
    await call(kit.marie.app, 'projectfile.recognize', { filePath: paulFile, name: 'Paul' });
    await call(kit.marie.app, 'projectfile.deposit', { projectId: await ownProject(kit.marie, 'Autre'), plain: true });
    await call(kit.marie.app, 'projectfile.refreshOwn', {});
    expect(snap()).toBe(before);
    expect(access.length).toBeGreaterThan(0);
  });
});

describe('SEC-REPLAY-NOYAU, SEC-REPLAY-IDENTIFIANTS — la signature n’allège aucune garde', () => {
  it('un fichier signé par une personne reconnue qui désigne une ligne d’un autre projet de ce poste est refusé, rien n’est écrit', async () => {
    const mine = await call(kit.marie.app, 'projects.create', { name: 'Chez Marie', code: 'CHM', methodKey: 'exemple.demenagement' });
    const item = await call(kit.marie.app, 'items.create', { projectId: mine.id, typeKey: 'action', title: 'Acheter du papier' });
    const path = plant(kit, '20261030-identifiants-aaaaaaaa.posprojet', forge(readFileSync(paulFile), (body) => {
      const t = table(body, 'items');
      setCell(t, 0, 'id', item.id);
      void cell;
    }));
    const before = stationState(kit, kit.marie);
    const e = await failure(call(kit.marie.app, 'projectfile.inspect', { filePath: path }));
    expect(['hostile', 'altered']).toContain(e.details.reason);
    expect(e.message).not.toContain('Acheter du papier');
    expect(stationState(kit, kit.marie)).toBe(before);
  });
  it('un genre d’événement du poste ou une clé « __proto__ » dans le corps d’un fichier signé : refusé en entier', async () => {
    const text = readFileSync(paulFile, 'utf8');
    const header = text.slice(0, text.indexOf('\n'));
    const body = text.slice(text.indexOf('\n') + 1).replace('{"meta"', '{"__proto__":{"x":1},"meta"');
    const { signature: _drop, ...rest } = JSON.parse(header);
    void _drop;
    const sha = (await import('node:crypto')).createHash('sha256').update(body).digest('hex');
    const { resign } = await import('./f1b-montage');
    const path = join(kit.reserved, '20261030-proto-bbbbbbbb.posprojet');
    writeFileSync(path, `${JSON.stringify(resign({ ...rest, body: { bytes: Buffer.byteLength(body), sha256: sha } }, kit.paul))}\n${body}`);
    const e = await failure(call(kit.marie.app, 'projectfile.inspect', { filePath: path }));
    expect(e.details.reason).toBe('hostile');
  });
});

describe('SEC-OUVERTURE-PROGRAMMES — un nom de programme n’est jamais ouvert', () => {
  it('un fichier signé nommé comme un programme n’est ni listé ni proposé', async () => {
    const before = (await call(kit.marie.app, 'projectfile.list', {})).entries.length;
    for (const name of ['setup.exe.posprojet', 'run.bat.posprojet', 'CON.posprojet', 'a:b.posprojet']) {
      try {
        plant(kit, name, readFileSync(paulFile));
      } catch (e) {
        // Windows : « CON » est un périphérique et « a:b » un flux du fichier « a » (le système peut refuser l'écriture) ; sous Linux l'écriture doit réussir.
        if (process.platform !== 'win32' || !/^(CON|a:b)\./.test(name)) throw e;
      }
    }
    const list = await call(kit.marie.app, 'projectfile.list', {});
    expect(list.entries.length).toBe(before);
    expect(list.entries.map((e: any) => e.fileName)).not.toEqual(expect.arrayContaining(['setup.exe.posprojet']));
  });
  it('la fabrication refuse toujours un nom de programme ou un nom réservé', async () => {
    for (const name of ['run.exe.posprojet', 'CON.posprojet', 'a:b.posprojet']) {
      const e = await failure(call(kit.paul.app, 'projectfile.build', { projectId: kit.seed.projectId, filePath: join(kit.env.root, name), plain: true }));
      expect(e.message).toMatch(/nom de fichier n’est pas utilisable/);
    }
    void spaceFingerprint;
  });
});
