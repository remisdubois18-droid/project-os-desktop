/**
 * B2 (UC-23, UC-28) — emplacements accentués dans chaque famille de modèle importable, par l'API réelle (SQLite
 * temporaire) : import → emplacements détectés → correspondances → publication → génération (avec une ligne de liste) →
 * relecture des écarts. Fabricants du dépôt : les fichiers du corpus des formats, trois noms réécrits avec des accents.
 *
 * `.fodt`, `.fods` et `.fodp` (formats à plat) et `.docm`, `.xlsm`, `.pptm`… (macros) passent par les mêmes chemins de code
 * que `.odt`, `.ods`, `.odp`, `.docx`, `.xlsx` et `.pptx` (`parsePlaceholder`, `parseTag`) : ils ne sont pas rejoués ici.
 * La relecture des écarts n'existe pas pour `.odp` (`readsBack` faux ; `.pptx` relu par ses repères depuis FMT-PPTX) : l'essai vérifie le rapport « non prise en
 * charge », la relecture accentuée de ces deux formats n'est pas essayée.
 */
import { extname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { ZipReader } from '../../src/backend/util/zip';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { editZip } from '../fixtures/formats/odf-builder';
import { ACCENT_BINDINGS, ACCENT_FORMATS, ACCENT_SLOTS, writeAccentTemplate } from '../fixtures/modeles-champs/accents';
import { testEnv, type TestEnv } from '../helpers/backend';
import { readFileSync } from '../../src/backend/util/fs';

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

/** Texte de toutes les parties XML d'un paquet (ou de l'ensemble d'un RTF). */
function textOf(path: string): string {
  if (extname(path) === '.rtf') return readFileSync(path, 'latin1');
  const z = ZipReader.open(path);
  try {
    return z.entries.filter((e) => /\.(xml|rels)$/.test(e.name)).map((e) => z.read(e).toString('utf8')).join('\n');
  } finally {
    z.close();
  }
}

describe.each(ACCENT_FORMATS)('emplacements accentués : $ext', (f) => {
  it('import, correspondances, publication, génération avec une ligne de liste, écarts', async () => {
    const source = writeAccentTemplate(f, env.root);
    const inspected = await app.call('documents.inspectFile', { sourcePath: source });
    expect(inspected.problems).toEqual([]);
    expect([...inspected.slots.map((s) => s.slot)].sort()).toEqual([...ACCENT_SLOTS].sort());
    const list = inspected.slots.find((s) => s.slot === 'éléments')!;
    expect(list.kind).toBe('list');
    expect([...list.columns].sort()).toEqual(['réf', 'titre', 'échéance'].sort());

    const t = await app.call('documents.importTemplate', { sourcePath: source, name: 'Note accentuée', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    expect(t.versions[0]!.problems).toEqual([]);
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: ACCENT_BINDINGS });
    const validation = await app.call('documents.validateBindings', { versionId: t.versions[0]!.id });
    expect(validation.issues.map((i) => i.message)).toEqual([]);
    const published = await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    expect(published.publishedVersion).toBe(1);

    await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser les besoins', fields: { echeance: '2026-10-15' } });
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Rédiger le cahier', fields: { echeance: '2026-11-01' } });
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Note rédigée', fields: {} });
    expect(g.report.missing).toEqual([]);
    const produced = textOf(g.version.absolutePath);
    expect(produced).toContain('Refonte intranet');
    expect(produced).toContain('Recenser les besoins');
    expect(produced).toContain('cahier');
    // Aucun emplacement accentué ne reste dans le document (un `{{projet}}` d'un texte enrichi du classeur d'essai est un fait du corpus ; le classeur garde le texte d'origine de l'emplacement en commentaire du nom défini et dans sa table de textes partagés, comme pour tout emplacement).
    expect(produced.replace(/comment="[^"]*"/g, '').replace(/<sst[\s\S]*<\/sst>/, '')).not.toMatch(/\{\{\s*(échéance|rédacteur|éléments)/);

    const div0 = await app.call('documents.divergences', { documentId: g.document.item.id });
    if (!f.readsBack) {
      expect(div0.unavailable).toMatch(/La relecture des valeurs d’un document \.(pptx|odp) n’est pas prise en charge/);
      return;
    }
    expect(div0.unavailable).toBeNull();
    expect(div0.divergences).toEqual([]);

    // Modification dans l'éditeur (simulée) : la valeur de l'objectif change aux deux endroits.
    if (f.rtf) {
      const fs = await import('node:fs');
      const path = g.document.workingPath!;
      fs.writeFileSync(path, Buffer.from(readFileSync(path, 'latin1').replaceAll('Moderniser intranet', 'Objectif revu'), 'latin1'));
    } else {
      editZip(g.document.workingPath!, (x) => x.replaceAll('Moderniser intranet', 'Objectif revu'));
    }
    expect((await app.call('documents.syncExternal', { projectId })).map((x) => x.version)).toEqual([2]);
    const div = await app.call('documents.divergences', { documentId: g.document.item.id });
    expect(div.unavailable).toBeNull();
    const byKey = Object.fromEntries(div.divergences.map((d) => [d.key, d]));
    expect(byKey['objectif']).toMatchObject({ kind: 'document_changed', documentValue: 'Objectif revu' });
    expect(byKey['échéance']).toMatchObject({ kind: 'document_changed', documentValue: 'Objectif revu', referenceValue: 'Moderniser intranet' });
  });
});
