/**
 * F1A étape 6 (d) et (f) — le module n'a ni migration ni table ; non-régressions : UC-36 (aucun compte, aucune règle de droit
 * modifiée ; aucun préréglage ne reçoit `projectfile.*`), UC-02 (aucun écran ni mot nouveau : le seul contenu visible est le
 * libellé du Journal), UC-14 (la méthode jointe est une version publiée, immuable) ; (e) aucune trace d'appel ne contient le
 * texte d'une ligne.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { ACCESS_PRESETS } from '../../src/core/access/presets';
import { recognizes, forge, hostileKit, poste, setCell, spaceFingerprint, table, type Kit, type TestEnv } from './f1a-montage';

const call = (x: BackendApp, m: string, p?: unknown): Promise<any> => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p);
let kit: Kit;
let env: TestEnv;

beforeAll(async () => {
  kit = await hostileKit();
  env = kit.env;
}, 180_000);
afterAll(() => env?.cleanup());

const METHODS = ['projectfile.build', 'projectfile.inspect', 'projectfile.apply'] as const;

describe('F1A — aucun schéma nouveau', () => {
  it('le module n’a que les migrations de F3 (projectfile.0001_project_relays) et de F1B (projectfile.0002_project_signers), deux tables propres au poste ; F1A elle-même n’en ajoute aucune', () => {
    const m = BACKEND_MODULES.find((x) => x.id === 'projectfile')!;
    expect(m.migrations.map((x) => x.id)).toEqual(['projectfile.0001_project_relays', 'projectfile.0002_project_signers']);
    const ids = kit.a.requireSession().db.all<{ id: string }>('SELECT id FROM _migrations').map((x) => x.id);
    expect(ids.filter((id) => id.startsWith('projectfile.'))).toEqual(['projectfile.0001_project_relays', 'projectfile.0002_project_signers']);
    const tables = kit.a.requireSession().db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'").map((t) => t.name);
    expect(tables.filter((t) => /projectfile|project_file|relay|signer/i.test(t)).sort()).toEqual(['project_relays', 'project_signers']);
  });
  it('méthodes jamais captées (déclaration du module)', () => {
    expect(BACKEND_MODULES.find((x) => x.id === 'projectfile')!.replication?.uncapturedMethods).toEqual(['projectfile.*']);
  });
});

describe('F1A — UC-36 : aucun compte, aucune règle de droit modifiée', () => {
  it('les tables de droits et les réglages d’accès sont identiques avant et après fabrication, aperçu et application', async () => {
    const accessTables = (x: BackendApp) => x.requireSession().db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'access\\_%' ESCAPE '\\' ORDER BY name").map((t) => t.name);
    const fp = (x: BackendApp) => {
      const d = x.requireSession().db;
      return JSON.stringify(accessTables(x).map((t) => [t, d.all(`SELECT * FROM "${t}" ORDER BY rowid`)]));
    };
    const before = { a: fp(kit.a), b: fp(kit.b) };
    expect(accessTables(kit.a).length).toBeGreaterThan(3);
    await call(kit.a, 'projectfile.build', { projectId: kit.seed.projectId, filePath: join(env.root, 'recus', 'uc36.posprojet'), plain: true });
    expect(fp(kit.a)).toBe(before.a);
    const insp = await call(kit.b, 'projectfile.inspect', { filePath: kit.goodPath });
    expect(fp(kit.b)).toBe(before.b);
    await call(kit.b, 'projectfile.apply', { filePath: kit.goodPath, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    expect(fp(kit.b)).toBe(before.b);
  });

  it('aucun préréglage de rôle ne reçoit `projectfile.*` (seul « Administrateur », qui a toutes les capacités)', async () => {
    const x = (await poste(env, 'Roger')).app;
    const owner = (await call(x, 'access.enableTeam', { confirm: true, accountName: 'Roger' })).currentAccount;
    const decisions: Record<string, Record<string, string>> = {};
    for (const preset of ACCESS_PRESETS) {
      await call(x, 'access.selectAccount', { accountId: owner.id });
      const acc = await call(x, 'access.createAccount', { name: `Compte ${preset.key}` });
      const role = await call(x, 'access.createRole', { name: `Rôle ${preset.key}`, permissions: preset.permissions });
      await call(x, 'access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'workspace' } });
      await call(x, 'access.selectAccount', { accountId: acc.id });
      const caps = (await call(x, 'access.myPermissions', {})).capabilities as { method: string; decision: string }[];
      decisions[preset.key] = Object.fromEntries(METHODS.map((m) => [m, caps.find((c) => c.method === m)?.decision ?? 'absent']));
    }
    for (const [key, d] of Object.entries(decisions)) {
      for (const m of METHODS) expect(d[m], `${key} / ${m}`).toBe(key === 'administrateur' ? 'granted' : 'denied');
    }
  });
});

describe('F1A — UC-02 : une personne seule ne voit aucun écran ni mot nouveau', () => {
  it('seuls le libellé du Journal et celui de l’historique d’un projet nomment le genre ; aucun contrôle ajouté', () => {
    const files: string[] = [];
    const walk = (d: string): void => {
      for (const e of readdirSync(d)) {
        const p = join(d, e);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(tsx?|css)$/.test(e)) files.push(p);
      }
    };
    walk('src/renderer');
    const hits = files.filter((f) => /project_file|projectfile/.test(readFileSync(f, 'utf8'))).map((f) => f.replaceAll('\\', '/')).sort();
    // F2 : la rubrique « Partage de projets » (rangée sous « Plus ») appelle `projectfile.*` ; aucun autre écran ne le fait.
    expect(hits.filter((f) => !f.startsWith('src/renderer/features/sharing/'))).toEqual(['src/renderer/api/client.ts', 'src/renderer/components/ExportProjectPanel.tsx', 'src/renderer/features/history/JournalPage.tsx', 'src/renderer/features/projects/history-text.ts', 'src/renderer/features/projects/project-copy/project-copy-run.ts', 'src/renderer/features/projects/project-copy/use-project-copy.ts', 'src/renderer/features/projects/views/use-due-rules.ts', 'src/renderer/features/projects/views/use-open-repeats.ts']); // BAO-18 étape B (D-262) : la duplication lit les relais du poste (`projectfile.relays`), hors espace d'équipe ; // T12c : use-due-rules lit les relais du poste comme use-open-repeats (règles d'échéance non appliquées sur un projet prêté) ; T11c : lit les relais du poste (`projectfile.relays`) pour ne rien écrire sur un projet prêté ; hors espace d'équipe seulement ; T9c : le panneau d'export (`components/`) appelle `projectfile.build` et `projectfile.relays`
    // F3B : le client central (`api/client.ts`) cite `projectfile.confirmLentWrite` (rejeu une fois d'une écriture confirmée) ; aucun écran ne l'appelle.
  });
});

describe('F1A — UC-14 : la méthode jointe est une version immuable', () => {
  it('publiée, d’origine « importée » ; sa définition ne se modifie pas', async () => {
    const x = env.makeApp({ settingsDir: join(env.root, 'reglages-Uc14'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Uc14' });
    await x.call('workspace.create', { directory: join(env.root, 'espaces', 'Uc14'), name: 'Espace UC14' });
    const shared = join(env.root, 'partage');
    await call(x, 'documents.setFolder', { folderPath: shared });
    await recognizes(x, kit.goodPath);
    const insp = await call(x, 'projectfile.inspect', { filePath: kit.goodPath });
    expect(insp.method.status).toBe('to-add');
    await call(x, 'projectfile.apply', { filePath: kit.goodPath, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    const d = x.requireSession().db;
    expect(d.get("SELECT status, origin FROM method_versions WHERE method_key = 'exemple.demenagement'")).toEqual({ status: 'published', origin: 'imported' });
    expect(() => d.run("UPDATE method_versions SET definition = '{}' WHERE method_key = 'exemple.demenagement'")).toThrow(/IMMUTABLE/);
    expect(() => d.run("DELETE FROM method_versions WHERE method_key = 'exemple.demenagement'")).toThrow(/IMMUTABLE/);
    await expect(call(x, 'methods.updateDraft', { key: 'exemple.demenagement', version: '1.0.0', definition: {} })).rejects.toMatchObject({ code: expect.stringMatching(/IMMUTABLE|VALIDATION|NOT_FOUND/) });
  });
});

describe('F1A — (e) aucune trace d’appel ne contient le texte d’une ligne', () => {
  it('fabrication, aperçu et application ne journalisent aucune valeur du projet', async () => {
    const CANARY_TITLE = 'TITRE-CANARI-9137';
    const a = (await poste(env, 'Tracé')).app;
    const p = await call(a, 'projects.create', { name: 'Projet de trace', code: 'TRC', methodKey: 'exemple.demenagement' });
    await call(a, 'items.create', { projectId: p.id, typeKey: 'action', title: CANARY_TITLE });
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((k) => vi.spyOn(console, k).mockImplementation(() => undefined));
    try {
      const path = join(env.root, 'recus', 'trace.posprojet');
      await call(a, 'projectfile.build', { projectId: p.id, filePath: path, plain: true });
      const y = (await poste(env, 'Reçu')).app;
      const insp = await call(y, 'projectfile.inspect', { filePath: path });
      await call(y, 'projectfile.apply', { filePath: path, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
      // Un fichier refusé ne laisse pas non plus de trace avec sa valeur.
      const bad = join(env.root, 'recus', 'trace-ko.posprojet');
      (await import('node:fs')).writeFileSync(bad, forge(readFileSync(path), (body) => setCell(table(body, 'items'), 0, 'title', `${CANARY_TITLE}\u0000`)));
      await call(y, 'projectfile.inspect', { filePath: bad }).catch(() => undefined);
      for (const s of spies) expect(JSON.stringify(s.mock.calls)).not.toContain(CANARY_TITLE);
    } finally {
      for (const s of spies) s.mockRestore();
    }
    void spaceFingerprint;
  });
});
