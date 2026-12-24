/**
 * Défaut planning-8, côté fichier : la référence et l'identifiant de Project OS sont écrits en champs texte personnalisés de Microsoft Project, à la place
 * que veut son schéma (MSPDI : `ExtendedAttributes` avant `Tasks` ; `ExtendedAttribute` après `PredecessorLink`, avant `Baseline`), puis relus par alias.
 */
import { describe, expect, it } from 'vitest';
import { mspdiXml, type MspdiWriteTask } from '../../src/core/formats/mspdi-writer';
import { mspdiTaskTable, parseMspdi } from '../../src/core/imports/mspdi';

const ORIGIN = { ref: 'A-1', id: '0f0f0f0f-1111-4222-8333-444444444444' };
const task = (over: Partial<MspdiWriteTask>): MspdiWriteTask => ({
  uid: '1', id: '1', name: 'Alpha', outlineLevel: 1, outlineNumber: '1', wbs: '1', start: '2027-01-04', finish: '2027-01-08', durationHours: 40, percentComplete: null,
  milestone: false, summary: false, notes: '', predecessors: [], resourceNames: [], baselineStart: '2027-01-04', baselineFinish: '2027-01-08', ...over,
});
const xmlOf = (...tasks: MspdiWriteTask[]) => mspdiXml({ name: 'Exemple', title: 'Exemple', resources: [], tasks });
/** Balises de premier niveau d'un élément, dans l'ordre. */
const tags = (xml: string, name: string) => {
  const inner = xml.slice(xml.indexOf(`<${name}>`) + name.length + 2, xml.indexOf(`</${name}>`));
  const out: string[] = [];
  for (let rest = inner; rest; ) {
    const tag = /^<(\w+)>/.exec(rest)![1]!;
    out.push(tag);
    rest = rest.slice(rest.indexOf(`</${tag}>`) + tag.length + 3);
  }
  return out;
};

describe('champs de Project OS dans le XML de Microsoft Project', () => {
  it('déclarés avant les tâches et écrits à leur place dans chaque tâche', () => {
    const xml = xmlOf(task({ origin: ORIGIN }), task({ uid: '2', id: '2', name: 'Bêta', origin: { ...ORIGIN, ref: 'A-2' }, predecessors: [{ uid: '1', type: 'FS' }] }));
    expect(xml.indexOf('</ExtendedAttributes>')).toBeLessThan(xml.indexOf('<Tasks>'));
    expect(xml.indexOf('<ExtendedAttributes>')).toBeGreaterThan(xml.indexOf('</Title>'));
    expect(xml).toContain('<ExtendedAttribute><FieldID>188743731</FieldID><FieldName>Text1</FieldName><Alias>Référence Project OS</Alias></ExtendedAttribute>');
    expect(xml).toContain('<ExtendedAttribute><FieldID>188743734</FieldID><FieldName>Text2</FieldName><Alias>Identifiant Project OS</Alias></ExtendedAttribute>');
    const second = tags(xml.slice(xml.lastIndexOf('<Task>')), 'Task');
    expect(second.slice(-4)).toEqual(['PredecessorLink', 'ExtendedAttribute', 'ExtendedAttribute', 'Baseline']);
    expect(mspdiTaskTable(parseMspdi(xml)).planningOrigins).toEqual([ORIGIN, { ...ORIGIN, ref: 'A-2' }]);
  });

  it('sans élément de Project OS, rien n’est écrit', () => {
    const xml = xmlOf(task({}));
    expect(xml).not.toContain('ExtendedAttribute');
    expect(mspdiTaskTable(parseMspdi(xml)).planningOrigins).toBeUndefined();
  });

  it('un fichier qui se sert de Texte 1 et Texte 2 pour autre chose n’est pas pris pour le nôtre', () => {
    const xml = xmlOf(task({ origin: ORIGIN })).replace('Référence Project OS', 'Service').replace('Identifiant Project OS', 'Bureau');
    expect(mspdiTaskTable(parseMspdi(xml)).planningOrigins).toBeUndefined();
  });
});
