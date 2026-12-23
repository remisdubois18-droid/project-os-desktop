/**
 * B2 (UC-23) — vérification réelle avec LibreOffice (Linux seulement) : les documents `.docx` et `.odt` générés depuis un
 * modèle à emplacements accentués s'ouvrent et se convertissent en PDF, et le texte rempli y figure (lu par `pdftotext`).
 * Essai **ignoré avec sa raison** si LibreOffice ou `pdftotext` manque : l'ignoré se compte à la preuve, il ne prouve rien.
 * Une conversion réussie sous Linux ne vaut pas recette dans Word ni dans LibreOffice sous Windows.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { conversionArgs, CONVERTER_ENV, converterStatus, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { ACCENT_BINDINGS, ACCENT_FORMATS, writeAccentTemplate } from '../fixtures/modeles-champs/accents';
import { testEnv, type TestEnv } from '../helpers/backend';
import { exigerLibreOffice } from '../helpers/exigence-composants.mjs';

const onLinux = process.platform === 'linux';
const saved = process.env[CONVERTER_ENV];
delete process.env[CONVERTER_ENV];
const status = onLinux ? await converterStatus(true) : null;
if (saved !== undefined) process.env[CONVERTER_ENV] = saved;
resetConverterCache();
const pdftotext = onLinux ? spawnSync('pdftotext', ['-v'], { encoding: 'utf8' }) : null;
// Sous Linux, LibreOffice exigé quand PROJECT_OS_REQUIRE_LIBREOFFICE=1 (tests/helpers/exigence-composants.mts) ; hors
// Linux, ignoré par conception (en-tête : Linux seulement ; texte du PDF lu par pdftotext de poppler-utils, que ni le
// produit ni la recette Windows n'installent), y compris sous la recette Windows.
const available = onLinux && exigerLibreOffice(status?.state === 'available', status?.detail ?? 'LibreOffice non cherché') && pdftotext !== null && !pdftotext.error;
const soffice = status?.path ?? 'soffice';

const dir = mkdtempSync(join(tmpdir(), 'b2-accents-lo-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

let env: TestEnv;
let app: BackendApp;
let projectId: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser intranet' } })).id;
});
afterEach(() => env.cleanup());

function pdfText(input: string): string {
  const work = mkdtempSync(join(dir, 'lo-'));
  const outDir = join(work, 'sortie');
  mkdirSync(outDir);
  const r = spawnSync(soffice, conversionArgs(join(work, 'profil'), 'pdf', outDir, [input]), { encoding: 'utf8', timeout: 120_000 });
  const produced = readdirSync(outDir);
  expect(produced, `${r.stderr} ${r.stdout}`).toHaveLength(1);
  const text = spawnSync('pdftotext', [join(outDir, produced[0]!), '-'], { encoding: 'utf8' });
  expect(text.status, text.stderr).toBe(0);
  return text.stdout;
}

describe.skipIf(!available)(`LibreOffice réel : ${available ? status?.path : (onLinux ? 'LibreOffice ou pdftotext absent' : 'hors Linux (essai limité à Linux : pdftotext de poppler-utils, absent de la recette Windows)')}`, () => {
  it.each(ACCENT_FORMATS.filter((f) => f.ext === 'docx' || f.ext === 'odt'))('$ext généré depuis un modèle accentué : converti en PDF, le texte rempli y figure', async (f) => {
    const source = writeAccentTemplate(f, env.root);
    const t = await app.call('documents.importTemplate', { sourcePath: source, name: 'Note accentuée', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: ACCENT_BINDINGS });
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser les besoins', fields: { echeance: '2026-10-15' } });
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Rédaction accentuée', fields: {} });
    const text = pdfText(g.document.workingPath!).replace(/\s+/g, ' ');
    expect(text).toContain('Refonte intranet');
    expect(text).toContain('Moderniser intranet');
    expect(text).toContain('Rédaction accentuée');
    expect(text).toContain('Recenser les');
    expect(text).toContain('besoins');
    expect(text).not.toContain('{{');
  }, 180_000);
});
