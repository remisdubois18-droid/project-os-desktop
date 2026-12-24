/** D-599 par l'API réelle : import d'un modèle Word à conditions, génération, compte rendu et relecture des écarts. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import { editDocx, p, readPart, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { contentXml, stylesXml, tp, writeOdt } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
});
afterEach(() => env.cleanup());

const BODY = [
  p('Projet {{projet}}'),
  p('{{si objectif}}'), p('Objectif : {{objectif}}'), p('{{sinon}}'), p('Objectif à définir avec {{responsable}}'), p('{{fin si}}'),
  p('{{si actions}}'),
  `<w:tbl><w:tr><w:tc>${p('{{actions.titre}}')}</w:tc></w:tr></w:tbl>`,
  p('{{fin si}}'),
  p('{{si statut = Brouillon}}'), p('Document de travail'), p('{{fin si}}'),
].join('');
const BINDINGS = [
  { slot: 'projet', kind: 'scalar', source: 'project.name', label: 'Projet — Nom' },
  { slot: 'objectif', kind: 'scalar', source: 'project.fields.objectif', label: 'Projet — Objectif' },
  { slot: 'responsable', kind: 'scalar', source: 'project.fields.responsable', label: 'Projet — Responsable' },
  { slot: 'statut', kind: 'scalar', source: 'doc.state', label: 'Note — Statut' },
  { slot: 'actions', kind: 'list', typeKey: 'action', label: 'Actions', filter: 'open', columns: [{ column: 'titre', source: 'title', label: 'Titre' }] },
] as unknown as Binding[];

async function template(body = BODY) {
  const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'conditions.docx'), body, 'En-tête'), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  return t;
}

describe('modèle à parties sous condition', () => {
  it('chaque projet reçoit ses parties ; ce qui est caché n’est ni manquant, ni un écart', async () => {
    const t = await template();
    expect(t.versions[0]!.problems).toEqual([]);
    expect(t.versions[0]!.slots.map((s) => s.slot)).toEqual(['actions', 'objectif', 'projet', 'responsable', 'statut']);
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: BINDINGS });
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    const generate = async (name: string, fields: Record<string, string>) => {
      const project = await app.call('projects.create', { name, methodKey: NOTE_METHOD_KEY, fields });
      const g = await app.call('documents.generate', { projectId: project.id, templateId: t.id, title: 'Note', fields: {} });
      return { project, g, xml: readPart(g.version.absolutePath) };
    };
    const full = await generate('Complet', { objectif: 'Moderniser' });
    expect(full.xml).toContain('Moderniser');
    expect(full.xml).toContain('Document de travail');
    expect(full.xml).not.toMatch(/à définir|w:tbl|\{\{/);
    expect(full.g.report.missing).toEqual([]);
    expect(full.g.report.parts).toEqual([{ condition: 'si objectif', shown: true }, { condition: 'si actions', shown: false }, { condition: 'si statut = Brouillon', shown: true }]);
    expect(full.g.report.hidden).toEqual(['actions', 'actions.titre', 'responsable', 'statut']);
    const gaps = async () => (await app.call('documents.divergences', { documentId: full.g.document.item.id })).divergences.map((d) => [d.key, d.kind]);
    expect(await gaps()).toEqual([]);
    // La donnée d'une condition change : c'est bien un écart avec la donnée, pas une valeur effacée du document.
    const project = (await app.call('projects.get', { id: full.project.id })).project;
    await app.call('projects.update', { id: project.id, rev: project.rev, fields: { ...project.fields, responsable: 'Dana' } });
    expect(await gaps()).toEqual([['responsable', 'data_changed']]);

    // Une valeur montrée, effacée par une personne, reste signalée.
    editDocx(full.g.document.workingPath!, (xml) => xml.replace(/<w:sdt>(?:(?!<\/w:sdt>)[\s\S])*pos:objectif"[\s\S]*?<\/w:sdt>/, ''));
    await app.call('documents.syncExternal', { projectId: project.id });
    expect(await gaps()).toEqual([['objectif', 'removed_from_document'], ['responsable', 'data_changed']]);

    const empty = await generate('Vide', {});
    expect(empty.xml).toContain('à définir');
    expect(empty.xml).not.toContain('Objectif :');
    expect(empty.g.report.missing.map((m) => m.slot)).toEqual(['responsable']);
  });
  it('texte LibreOffice (.odt) : mêmes parties, relues sans écart', async () => {
    const source = writeOdt(join(env.root, 'conditions.odt'), { styles: stylesXml('En-tête'), content: contentXml(tp('Projet {{projet}}') + tp('{{si objectif}}') + tp('Objectif : {{objectif}}') + tp('{{sinon}}') + tp('À définir') + tp('{{fin si}}')) });
    const t = await app.call('documents.importTemplate', { sourcePath: source, name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    expect(t.versions[0]!.problems).toEqual([]);
    expect(t.versions[0]!.slots.map((x) => x.slot)).toEqual(['objectif', 'projet']);
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: BINDINGS.slice(0, 2) });
    await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    const project = await app.call('projects.create', { name: 'Vide', methodKey: NOTE_METHOD_KEY });
    const g = await app.call('documents.generate', { projectId: project.id, templateId: t.id, title: 'Note', fields: {} });
    const xml = readPart(g.version.absolutePath, 'content.xml');
    expect(xml).toContain('À définir');
    expect(xml).not.toMatch(/Objectif :|\{\{/);
    expect(g.report.hidden).toEqual(['objectif']);
    expect((await app.call('documents.divergences', { documentId: g.document.item.id })).divergences).toEqual([]);
  });
  it('un repère mal posé empêche la publication', async () => {
    const t = await template(p('{{si objectif}}') + p('{{objectif}}'));
    expect(t.versions[0]!.problems).toEqual([expect.stringContaining('n’est pas fermée')]);
    await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: BINDINGS.slice(1, 2) });
    await expect(app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});
