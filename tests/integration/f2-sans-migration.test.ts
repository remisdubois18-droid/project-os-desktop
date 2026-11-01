/**
 * F2 — non-régressions, aucune fonction livrée pour elles : aucune migration, aucun préréglage ni aucune règle de droit
 * changés (UC-36), la méthode jointe reste une version immuable (UC-14, F1A rejoué), identifiants forgés (SEC-REPLAY-NOYAU,
 * SEC-REPLAY-IDENTIFIANTS), fichier-programme déposé dans le dossier réservé (SEC-OUVERTURE-PROGRAMMES), UC-25 et UC-27 (les
 * documents restent dans le Dossier des documents ; changer ce dossier continue de fonctionner). Rejoué à l'étape 7.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { ACCESS_PRESETS } from '../../src/core/access/presets';
import { PROJECT_FILES_DIR } from '../../src/core/contracts/project-file';
import { signerOf, forge, table } from './f1a-montage';
import { call, depositKit, spaceFingerprint, tree, type DepositKit } from './f2-montage';

let kit: DepositKit;
afterEach(() => kit?.env.cleanup());

const migrationsOf = (x: DepositKit['paul']): string[] => x.app.requireSession().db.all<{ id: string }>('SELECT id FROM _migrations ORDER BY rowid').map((m) => m.id);

describe('F2 — aucune migration, aucun droit changé', () => {
  it('le module projectfile n’a aucune migration ; la liste des migrations de l’espace ne bouge ni au dépôt ni à la liste ni à l’application', async () => {
    // F3 : `projectfile.0001_project_relays` (table du poste) ; F1B : `projectfile.0002_project_signers` (table du poste). Aucune n'est de F2.
    expect(BACKEND_MODULES.find((m) => m.id === 'projectfile')!.migrations.map((x) => x.id)).toEqual(['projectfile.0001_project_relays', 'projectfile.0002_project_signers']);
    kit = await depositKit();
    const before = migrationsOf(kit.paul);
    const r = await kit.deposit();
    await call(kit.paul.app, 'projectfile.list', {});
    const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: join(kit.reserved, r.fileName) });
    const marieBefore = migrationsOf(kit.marie);
    await call(kit.marie.app, 'projectfile.apply', { filePath: join(kit.reserved, r.fileName), expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    expect(migrationsOf(kit.paul)).toEqual(before);
    expect(migrationsOf(kit.marie)).toEqual(marieBefore);
    expect(before).toEqual(marieBefore);
  });

  it('aucun préréglage ne reçoit les méthodes nouvelles ; aucun compte ni aucune règle de droit n’est créé ou changé', async () => {
    const NEW = ['projectfile.list', 'projectfile.deposit', 'profile.nameStatus', 'profile.confirmName'];
    const text = JSON.stringify(ACCESS_PRESETS);
    for (const m of NEW) expect(text, m).not.toContain(m);
    kit = await depositKit();
    const db = kit.paul.app.requireSession().db;
    const count = (t: string): number => (db.get<{ n: number }>(`SELECT count(*) AS n FROM ${t}`)?.n ?? 0);
    const tables = ['access_accounts', 'access_roles', 'access_assignments'].filter((t) => db.get("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?", t));
    const before = tables.map(count);
    await kit.deposit();
    await call(kit.paul.app, 'projectfile.list', {});
    expect(tables.map(count)).toEqual(before);
  });
});

describe('F2 — UC-14, SEC-REPLAY : un fichier forgé reste régi par les règles du noyau', () => {
  it('méthode jointe : une version immuable, jamais remplacée (le fichier forgé qui la change est refusé)', async () => {
    kit = await depositKit();
    const r = await kit.deposit();
    const bytes = readFileSync(join(kit.reserved, r.fileName));
    const forged = forge(bytes, (body) => {
      body.method.name = 'Une autre méthode, même version';
    });
    const p = join(kit.env.root, 'methode.posprojet');
    writeFileSync(p, forged);
    const before = spaceFingerprint(kit.marie.app.requireSession().db);
    const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: p }).then((x) => x, (e) => e);
    // Marie a déjà la méthode (même clé et version) : un contenu différent est un conflit de méthode, jamais un remplacement.
    expect(JSON.stringify(insp.blockers ?? insp.details ?? {})).toMatch(/method_conflict|method_unavailable|hostile/);
    expect(spaceFingerprint(kit.marie.app.requireSession().db)).toBe(before);
  });

  it('identifiants forgés dans le fichier : refusés, rien n’est créé', async () => {
    kit = await depositKit();
    const r = await kit.deposit();
    const bytes = readFileSync(join(kit.reserved, r.fileName));
    const before = spaceFingerprint(kit.marie.app.requireSession().db);
    for (const bad of ['../evil', 'PAS-UN-IDENTIFIANT', '01A00000-0000-7000-8000-000000000000']) {
      const forged = forge(bytes, (body) => {
        const t = table(body, 'items');
        t.rows[0]![t.columns.indexOf('id')] = bad;
      });
      const p = join(kit.env.root, 'forge-id.posprojet');
      writeFileSync(p, forged);
      const e = await call(kit.marie.app, 'projectfile.inspect', { filePath: p }).then(() => null, (x) => x);
      expect(e?.details?.reason, bad).toMatch(/hostile|altered/);
      const a = await call(kit.marie.app, 'projectfile.apply', { filePath: p, expected: { bodySha256: 'b'.repeat(64), signerFingerprint: '0'.repeat(64) } }).then(() => null, (x) => x);
      expect(a, bad).not.toBeNull();
    }
    expect(spaceFingerprint(kit.marie.app.requireSession().db)).toBe(before);
  });
});

describe('F2 — SEC-OUVERTURE-PROGRAMMES : un programme dans le dossier réservé', () => {
  it('n’est ni listé comme projet, ni importé, ni ouvert ; la liste et le dépôt continuent', async () => {
    kit = await depositKit();
    await kit.deposit();
    for (const name of ['setup.exe', 'installer.msi', 'script.ps1', 'lanceur.command', 'x.exe.posprojet']) writeFileSync(join(kit.reserved, name), 'MZ programme');
    const list = await call(kit.marie.app, 'projectfile.list', {});
    expect(list.entries.map((e: any) => e.fileName)).toEqual([expect.stringMatching(/\.posprojet$/)]);
    expect(list.entries[0].fileName).not.toBe('x.exe.posprojet');
    expect(list.ignored).toBe(5);
    const e = await call(kit.marie.app, 'projectfile.inspect', { filePath: join(kit.reserved, 'x.exe.posprojet') }).then(() => null, (x) => x);
    expect(e?.details?.reason).toBe('not_project_file');
    // Aucun appel d'ouverture d'un fichier dans le code du module.
    for (const f of ['index.ts', 'list.ts', 'shared.ts', 'service.ts', 'read.ts', 'verify.ts', 'write.ts']) {
      expect(readFileSync(join('src/backend/modules/projectfile', f), 'utf8'), f).not.toMatch(/openPath|openExternal|showItemInFolder|child_process|spawn\(|execFile/);
    }
  });
});

describe('F2 — UC-25 et UC-27 : les documents restent dans le Dossier des documents', () => {
  it('un document est dans le dossier partagé ; aucun octet de document n’est copié par le dépôt ; changer le dossier fonctionne avec le dossier réservé dedans', async () => {
    kit = await depositKit();
    const documents = readdirSync(kit.shared).filter((n) => n !== PROJECT_FILES_DIR);
    expect(documents.length).toBeGreaterThan(0);
    const docTree = tree(kit.shared);
    await kit.deposit();
    // Le dépôt n'a ajouté que le dossier réservé : le reste du dossier partagé est inchangé.
    const after = tree(kit.shared).filter((x) => !x.startsWith(`${PROJECT_FILES_DIR}`));
    expect(after).toEqual(docTree);
    // Changer le dossier : les documents suivent, le dossier réservé non.
    const other = join(kit.env.root, 'autre');
    mkdirSync(other);
    const change = await call(kit.paul.app, 'documents.setFolder', { folderPath: other });
    expect(change).toMatchObject({ folder: other, status: 'reachable', missing: 0 });
    expect(change.copied).toBeGreaterThan(0);
    expect(existsSync(join(other, PROJECT_FILES_DIR))).toBe(false);
    // Retour dans le premier dossier, qui contient maintenant le dossier réservé : accepté.
    expect((await call(kit.paul.app, 'documents.setFolder', { folderPath: kit.shared })).folder).toBe(kit.shared);
  });
});
