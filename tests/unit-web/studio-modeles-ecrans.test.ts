/** D-622 à D-625 — règles des écrans du Studio : reprise, méthode proposée, brouillon gardé, aperçu d'un message, listes posées. */
import { describe, expect, it } from 'vitest';
import { COMMUNICATION_VARIABLES, EXAMPLE_CONTEXT, renderCommunication, STANDARD_COMMUNICATIONS } from '../../src/core/communications';
import type { TemplateSummary } from '../../src/core/contracts/api/documents';
import { addSheet, columnAdded, columnRemoved, isListRow, placeListInDeck, placeListInWorkbook, rowAdded, rowMoved, rowRemoved, sheetName } from '../../src/core/documents/template-compose';
import { starterContent } from '../../src/core/documents/template-starters';
import { mostUsed } from '../../src/renderer/features/documents/AssociationFields';
import { readable } from '../../src/renderer/features/documents/MessageTemplates';
import { resumedTemplate } from '../../src/renderer/features/documents/template-editor/TemplateEditor';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { encodeWorkTemplate, parseWorkTemplate } from '../../src/core/work-templates';
import { kindCounts, shownTemplates, templateRows } from '../../src/renderer/features/studio-home/catalog';
import { newTaskTemplate, STARTERS, taskTypes } from '../../src/renderer/features/studio-home/new-work-template';

const file = (over: Partial<TemplateSummary>) => ({ id: 't', name: 'Fiche', format: 'docx', methodName: 'Méthode simple', archived: false, publishedVersion: 1, draftVersion: null, updatedAt: '2027-01-02T00:00:00.000Z', ...over }) as TemplateSummary;
const kept = <T,>(over: object) => ({ id: 'm', title: 'Relance', archived: false, shared: false, rev: 3, updatedAt: '2027-01-03T00:00:00.000Z', updatedBy: 'Alex', ...over }) as T;

describe('page « Modèles »', () => {
  const rows = templateRows({
    files: [file({}), file({ id: 'v', name: 'Diaporama', format: 'odp', publishedVersion: null, draftVersion: 1, updatedAt: '2027-01-01T00:00:00.000Z' })],
    messages: [kept({})],
    diagrams: [kept({ id: 's', title: 'Circuit', kind: 'procedure' })],
    projects: [kept({ id: 'p', title: 'Déménagement', methodName: 'Méthode simple', items: 0 })],
    others: [kept({ id: 'w', title: 'Satisfaction', kind: 'survey', archived: true })],
  });
  const all = { query: '', kind: null, order: 'recent' as const };
  it('réunit toutes les sortes et conduit chacune à son éditeur', () => {
    expect(rows.map((r) => [r.title, r.kind, r.route.kind === 'section' ? `${r.route.key} ${r.route.anchor}` : null])).toEqual([
      ['Fiche', 'docx', 'documents fiche-t'], ['Diaporama', 'pptx', 'documents fiche-v'], ['Relance', 'message', 'documents message-m'],
      ['Déménagement', 'project', 'project-templates modele-p'], ['Circuit', 'diagram', 'diagram-templates modele-s'], ['Satisfaction', 'survey', 'work-templates modele-w'],
    ]);
    expect(rows.filter((r) => r.draft).map((r) => r.title)).toEqual(['Diaporama']);
    expect(rows.filter((r) => !r.usable).map((r) => r.title)).toEqual(['Déménagement']);
  });
  it('se cherche par le nom, la sorte ou la méthode, sans accent ni ordre des mots', () => {
    const titles = (query: string) => shownTemplates(rows, { ...all, query }).map((r) => r.title).sort();
    expect(titles('schema')).toEqual(['Circuit']);
    expect(titles('simple fiche')).toEqual(['Fiche']);
    expect(titles('METHODE')).toEqual(['Diaporama', 'Déménagement', 'Fiche']);
    expect(titles('rien')).toEqual([]);
  });
  it('se range par date ou par nom, et compte chaque sorte présente', () => {
    expect(shownTemplates(rows, all).at(-1)!.title).toBe('Diaporama');
    expect(shownTemplates(rows, { ...all, order: 'name' }).map((r) => r.title)).toEqual(['Circuit', 'Déménagement', 'Diaporama', 'Fiche', 'Relance', 'Satisfaction']);
    expect(shownTemplates(rows, { ...all, kind: 'message' }).map((r) => r.title)).toEqual(['Relance']);
    expect(kindCounts(rows).map((c) => `${c.kind} ${c.count}`)).toEqual(['docx 1', 'pptx 1', 'message 1', 'project 1', 'diagram 1', 'survey 1']);
  });
});

describe('points de départ d’un modèle neuf', () => {
  it.each(Object.entries(STARTERS).flatMap(([kind, list]) => list.map((s) => [kind, s.key, s] as const)))('%s « %s » se garde tel quel', (kind, _key, s) => {
    const content = s.content('Essai');
    expect(content.kind).toBe(kind);
    expect(parseWorkTemplate(encodeWorkTemplate(content).text)).toEqual(content);
  });
  it('une tâche neuve se garde, dans chaque méthode fournie', () => {
    for (const definition of BUILTIN_METHODS) {
      const type = taskTypes(definition)[0]!;
      expect(type.traits, definition.name).toContain('action');
      expect(() => encodeWorkTemplate(newTaskTemplate({ key: definition.key, version: definition.version, name: definition.name, definition }, type.key, 'Accueillir')), definition.name).not.toThrow();
    }
  });
});

it('la méthode proposée est celle du plus grand nombre de projets, aucune sans projet', () => {
  expect(mostUsed([{ projectCount: 1 }, { projectCount: 3 }, { projectCount: 2 }])).toEqual({ projectCount: 3 });
  expect(mostUsed([{ projectCount: 0 }])).toBeNull();
});

describe('brouillon gardé d’un modèle', () => {
  const kept = { v: 1, sha256: 'a', draft: [{ key: 'b0', from: 0, dirty: false, block: { kind: 'text', text: '' } }], pictures: {}, design: null, slideDraft: {}, slideOrder: null, cellDraft: {}, bindings: [] };
  it('se reprend sur le même fichier', () => {
    expect(resumedTemplate({ id: 'c', content: JSON.stringify(kept) }, { sha256: 'a' })).toMatchObject({ id: 'c', draft: [{ key: 'r:b0' }] });
  });
  it('est refusé, avec sa raison, si le fichier a changé ou s’il est abîmé', () => {
    expect(resumedTemplate({ id: 'c', content: JSON.stringify(kept) }, { sha256: 'autre' })).toMatch(/a changé depuis/);
    for (const content of ['{', 'null', '{"v":2}']) expect(resumedTemplate({ id: 'c', content }, { sha256: 'a' })).toMatch(/ne peut pas être repris/);
  });
  it('une composition se reprend même si le fichier a changé', () => {
    const design = starterContent('xlsx', 'vide', 'Suivi', null).design!;
    expect(resumedTemplate({ id: 'c', content: JSON.stringify({ ...kept, design }) }, { sha256: 'autre', design })).toMatchObject({ design });
  });
});

describe('messages', () => {
  it('l’exemple remplit toutes les valeurs de tous les textes fournis', () => {
    expect(Object.keys(EXAMPLE_CONTEXT).sort()).toEqual(COMMUNICATION_VARIABLES.map((v) => v.name).sort());
    for (const s of STANDARD_COMMUNICATIONS) {
      const out = renderCommunication(s, EXAMPLE_CONTEXT, 'mail');
      expect(out.unknown, s.key).toEqual([]);
      expect(out.subject + out.body, s.key).not.toContain('{{');
    }
  });
  it('l’objet se lit par ses mots, une valeur inconnue reste telle quelle', () => {
    expect(readable('{{projet}} : {{inconnue}}')).toBe('[Projet] : {{inconnue}}');
  });
});

describe('composer', () => {
  const workbook = () => {
    const d = starterContent('xlsx', 'vide', 'Suivi', null).design!;
    if (d.kind !== 'xlsx') throw new Error('classeur attendu');
    return d;
  };
  const list = { label: 'Risques', header: ['Titre', 'État'], row: ['{{risques.titre}}', '{{risques.etat}}'] };
  it('ajoute, déplace et retire lignes et colonnes sans désaligner les largeurs', () => {
    const s = workbook().sheets[0]!;
    const n = s.rows.length;
    const more = rowAdded(s, 0);
    expect(more.rows).toHaveLength(n + 1);
    expect(rowRemoved(more, 0).rows).toHaveLength(n);
    expect(rowMoved(more, 0, -1).rows).toEqual(more.rows);
    const wide = columnAdded(s, 0);
    expect(wide.widths).toHaveLength(s.widths.length + 1);
    expect(columnRemoved(wide, 0).widths).toHaveLength(s.widths.length);
  });
  it('un nom de feuille reste valable et unique', () => {
    expect(sheetName('Suivi', ['Suivi'], 'Feuille')).not.toBe('Suivi');
    expect(sheetName('a/b:c', [], 'Feuille')).not.toMatch(/[/:]/);
    expect(sheetName("abcdefghijklmnopqrstuvwxyz1234'abc", [], 'Feuille')).toBe('abcdefghijklmnopqrstuvwxyz1234');
    expect(sheetName('History', [], 'Feuille')).toBe('History 2');
    expect(new Set(addSheet(workbook()).sheets.map((s) => s.name)).size).toBe(2);
  });
  it('une liste posée finit la feuille ; la suivante va sur une autre feuille', () => {
    const one = placeListInWorkbook(workbook(), 0, list)!;
    expect(isListRow(one.design.sheets[one.sheet]!.rows.at(-1))).toBe(true);
    const two = placeListInWorkbook(one.design, one.sheet, list)!;
    expect(two.sheet).not.toBe(one.sheet);
  });
  it('une liste posée dans une présentation donne un tableau', () => {
    const d = starterContent('pptx', 'vide', 'Point', null).design!;
    if (d.kind !== 'pptx') throw new Error('présentation attendue');
    const done = placeListInDeck(d, 0, list)!;
    expect(done.design.slides[done.slide]!.kind).toBe('table');
  });
});
