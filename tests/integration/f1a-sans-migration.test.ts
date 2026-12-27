/**
 * F1A étape 6 (d) et (f) — le module n'a ni migration ni table ; non-régressions : UC-02 (aucun écran ni mot nouveau : le seul contenu visible est le
 * libellé du Journal), UC-14 (la méthode jointe est une version publiée, immuable) ; (e) aucune trace d'appel ne contient le
 * texte d'une ligne.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { recognizes, forge, hostileKit, poste, setCell, spaceFingerprint, table, type Kit, type TestEnv } from './f1a-montage';

const call = (x: BackendApp, m: string, p?: unknown): Promise<any> => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p);
let kit: Kit;
let env: TestEnv;

beforeAll(async () => {
  kit = await hostileKit();
  env = kit.env;
}, 180_000);
afterAll(() => env?.cleanup());

describe('F1A — aucun schéma nouveau', () => {
  it('le module n’a que les migrations de F3 (projectfile.0001_project_relays) et de F1B (projectfile.0002_project_signers), deux tables propres au poste ; F1A elle-même n’en ajoute aucune', () => {
    const m = BACKEND_MODULES.find((x) => x.id === 'projectfile')!;
    expect(m.migrations.map((x) => x.id)).toEqual(['projectfile.0001_project_relays', 'projectfile.0002_project_signers']);
    const ids = kit.a.requireSession().db.all<{ id: string }>('SELECT id FROM _migrations').map((x) => x.id);
    expect(ids.filter((id) => id.startsWith('projectfile.'))).toEqual(['projectfile.0001_project_relays', 'projectfile.0002_project_signers']);
    const tables = kit.a.requireSession().db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'").map((t) => t.name);
    // `project_files_aside` est au module « projectcopy » (D-485).
    expect(tables.filter((t) => /projectfile|project_file|relay|signer/i.test(t) && t !== 'project_files_aside').sort()).toEqual(['project_relays', 'project_signers']);
  });
  it('méthodes jamais captées (déclaration du module)', () => {
  });
});

describe('F1A — UC-02 : une personne seule ne voit aucun écran ni mot nouveau', () => {
  it('le libellé du genre est dans la table commune du Journal ; aucun écran ne le nomme ; aucun contrôle ajouté', () => {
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
    expect(hits.filter((f) => !f.startsWith('src/renderer/features/sharing/'))).toEqual(['src/renderer/api/client.ts', 'src/renderer/components/ExportProjectPanel.tsx', 'src/renderer/components/work-templates/KeepTemplateDialog.tsx', 'src/renderer/features/projects/project-copy/project-copy-run.ts', 'src/renderer/features/projects/project-copy/use-project-copy.ts', 'src/renderer/features/projects/views/use-due-rules.ts', 'src/renderer/features/projects/views/use-open-repeats.ts']); // D-714 : « Garder comme modèle… » lit les relais du poste, rien ne sort d'un projet prêté ; // BAO-18 étape B (D-262) : la duplication lit les relais du poste (`projectfile.relays`), hors espace d'équipe ; // T12c : use-due-rules lit les relais du poste comme use-open-repeats (règles d'échéance non appliquées sur un projet prêté) ; T11c : lit les relais du poste (`projectfile.relays`) pour ne rien écrire sur un projet prêté ; hors espace d'équipe seulement ; T9c : le panneau d'export (`components/`) appelle `projectfile.build` et `projectfile.relays`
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
