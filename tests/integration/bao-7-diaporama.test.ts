/**
 * BAO-7, étape 4, résultat 14 : `report.exportDeck` sur une application réelle — mêmes données que le rapport (contexte refait
 * par le serveur), une diapositive par partie ; fichier écrit hors de l'espace (R-41), relu par l'adaptateur des
 * présentations du produit (`pptxAdapter`) : textes présents, contenu actif nul, aucun repère (la relecture des valeurs
 * refuse : rien n'est comparé) ; ouverture par LibreOffice si installé (sinon dit). (L'essai à deux comptes a été retiré
 * avec le mode équipe, D-313.)
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { pptxAdapter } from '../../src/backend/modules/documents/pptx';
import { ZipReader } from '../../src/backend/util/zip';
import { testEnv, type TestEnv } from '../helpers/backend';
import { pathToFileURL } from 'node:url';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const p = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const late = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Relancer le fournisseur', fields: { echeance: '2020-01-06', responsable: 'Zed' } });
  await app.call('report.create', { projectId: p.id, reportDate: '2026-11-01', weather: 'good', weatherNote: '' });
  await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'Décision confidentielle' });
  const point = await app.call('report.create', { projectId: p.id, reportDate: '2026-11-19', weather: 'watch', weatherNote: 'Lot <2> & "fournisseur"' });
  const out = mkdtempSync(join(tmpdir(), 'bao7-deck-'));
  return { app, p, late, point, out };
}

const soffice = (): string | null => {
  for (const c of ['/usr/bin/soffice', '/usr/bin/libreoffice', '/usr/local/bin/soffice']) if (existsSync(c)) return c;
  return null;
};

describe('BAO-7 — diaporama de comité', () => {
  it('fichier relu par le lecteur des présentations : parties du rapport, échappement, aucun contenu actif, aucun repère', async () => {
    const w = await setup();
    const r = await w.app.call('report.exportDeck', { projectId: w.p.id, reportId: w.point.id, targetPath: join(w.out, 'comite') });
    expect(r.fileName).toBe('comite.pptx');
    const read = pptxAdapter.read(r.written.path);
    for (const t of ['Alpha — Rapport d’avancement', 'Météo', '⛅ À surveiller (point du 19/11/2026)', 'Lot <2> & "fournisseur"', 'Fait depuis le dernier point', 'Nouveau : ', 'Décision confidentielle', 'Retards', w.late.ref, 'Relancer le fournisseur', '06/01/2020', 'Décisions attendues', 'Prochaines échéances'])
      expect(read.text, t).toContain(t);
    expect(() => read.controls).toThrow(/Aucun repère/);
    const inspected = pptxAdapter.inspect(r.written.path);
    expect(inspected.activeContent).toEqual([]);
    const names = ZipReader.open(r.written.path).entries.map((e) => e.name);
    expect(names.some((n) => n.startsWith('docProps/') || n.startsWith('ppt/media/'))).toBe(false);
    await expect(w.app.call('report.exportDeck', { projectId: w.p.id, reportId: w.point.id, targetPath: join(env.workspacesDir, 'ws', 'x.pptx') })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(w.app.call('report.exportDeck', { projectId: w.p.id, reportId: w.point.id, targetPath: r.written.path })).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('ouverture par LibreOffice si installé (conversion en PDF réussie)', async (t) => {
    const bin = soffice();
    if (!bin) {
      t.skip();
      return;
    }
    const w = await setup();
    const r = await w.app.call('report.exportDeck', { projectId: w.p.id, reportId: w.point.id, targetPath: join(w.out, 'lo.pptx') });
    const profile = mkdtempSync(join(tmpdir(), 'bao7-lo-'));
    execFileSync(bin, [`-env:UserInstallation=${pathToFileURL(profile).href}`, '--headless', '--convert-to', 'pdf', '--outdir', w.out, r.written.path], { timeout: 120_000, stdio: 'ignore' });
    expect(readdirSync(w.out)).toContain('lo.pdf');
  }, 180_000);
});
