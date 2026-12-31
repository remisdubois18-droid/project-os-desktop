/**
 * Mission 4 de L, réponse L-13 (3) : export en XML de projet (MSPDI) — écriture pure `core/formats/mspdi-writer.ts`
 * relue par la lecture unique de R (`parseMspdi`) ; planning MPX ramené au modèle par ses numéros de champ.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { mpxDurationHours, mspdiXml, planningFromMpx } from '../../src/core/formats/mspdi-writer';
import { parseMpx } from '../../src/core/imports/mpx';
import { parseMspdi, type MspdiTask } from '../../src/core/imports/mspdi';
import { CORPUS_DIR } from '../fixtures/formats/corpus';

const corpus = (name: string) => readFileSync(join(CORPUS_DIR, 'pieces', name), 'latin1');
const reread = (xml: string) => {
  const p = parseMspdi(xml);
  expect(p.issues).toEqual([]);
  expect(p.cut).toEqual([]);
  return p;
};
const task = (o: Partial<MspdiTask> & { uid: string }): MspdiTask => ({
  id: o.uid, name: `Tâche ${o.uid}`, outlineLevel: null, outlineNumber: '', wbs: '', start: null, finish: null, durationHours: null,
  milestone: false, summary: false, percentComplete: null, notes: '', predecessors: [], resourceNames: [], ...o,
});

describe('export en XML de projet', () => {
  it('XML de projet relu par la lecture de R puis réécrit : tâches, ressources et affectations identiques (formats:mpp:export)', () => {
    const source = parseMspdi(readFileSync(join(CORPUS_DIR, 'pieces', 'planning-projet.xml'), 'utf8'));
    const again = reread(mspdiXml(source));
    expect(again.title).toBe('Refonte intranet');
    expect(again.tasks).toEqual(source.tasks);
    expect(again.resources).toEqual(source.resources);
  });

  it('planning MPX ramené au modèle par ses numéros de champ, écrit puis relu par la lecture de R', () => {
    const again = reread(mspdiXml(planningFromMpx(parseMpx(corpus('planning.mpx')))));
    expect(again.title).toBe('Refonte intranet');
    expect(again.tasks.map((t) => [t.uid, t.id, t.name, t.start, t.finish, t.resourceNames])).toEqual([
      ['1', '1', 'Étude préalable', '2026-10-16', '2026-10-22', ['Camille Martin']],
      ['2', '2', 'Recette', '2026-11-02', '2026-11-06', []],
    ]);
    expect(again.resources).toEqual([{ uid: '1', id: '1', name: 'Camille Martin', initials: 'CM', group: '', email: '' }]);
  });

  it('MPX : prédécesseurs par N° (types et décalages), durées, jalon, % achevé, notes, numéros hiérarchiques', () => {
    const mpx = [
      'MPX,Microsoft Project for Windows,4.0,ANSI',
      '30,Essai',
      '61,90,98,1,40,44,81,70,3,99,14',
      '70,1,11,Lancement,0d,100%,Yes,,1,1,',
      '70,2,12,Étude,5d,50%,No,1,2,1.1,Note & suite',
      '70,3,13,Réalisation,2w,0%,No,"1FS+2d,2SS",2,1.2,',
      '70,4,14,Recette,16h,,No,3FF;9,1,2,',
    ].join('\r\n');
    const again = reread(mspdiXml(planningFromMpx(parseMpx(mpx))));
    expect(again.tasks.map((t) => [t.uid, t.name, t.durationHours, t.milestone, t.percentComplete, t.outlineLevel, t.outlineNumber, t.notes, t.predecessors])).toEqual([
      ['11', 'Lancement', 0, true, 100, 1, '1', '', []],
      ['12', 'Étude', 40, false, 50, 2, '1.1', 'Note & suite', [{ uid: '11', type: 'FS' }]],
      // D-337 : le décalage d'un lien (« +2d ») est écrit (`LinkLag`) et relu en jours de travail.
      ['13', 'Réalisation', 80, false, 0, 2, '1.2', '', [{ uid: '11', type: 'FS', lagDays: 2 }, { uid: '12', type: 'SS' }]],
      // Prédécesseur inconnu (N° 9) ignoré.
      ['14', 'Recette', 16, false, null, 1, '2', '', [{ uid: '13', type: 'FF' }]],
    ]);
  });

  it('UID non numériques ou en double (dès le second) renumérotés, liens vers la première occurrence ; ordre WBS avant OutlineNumber ; types de lien ; échappement XML ; affectation par nom', () => {
    const xml = mspdiXml({
      name: 'p.xml',
      title: 'Titre <&>',
      tasks: [
        task({ uid: 'A', name: 'Étude & <cadrage>', start: '2026-10-01', finish: '2026-10-02', durationHours: 12.5, resourceNames: ['Camille', 'Inconnue'] }),
        task({ uid: '5', predecessors: [{ uid: 'A', type: 'SF' }, { uid: 'Z', type: 'FS' }] }),
        task({ uid: '5', predecessors: [{ uid: '5', type: 'XX' }] }),
      ],
      resources: [{ uid: 'r', id: '1', name: 'Camille', initials: 'C', group: 'DSI', email: 'camille@exemple.invalid' }],
    });
    const again = reread(xml);
    expect(again.title).toBe('Titre <&>');
    expect(again.tasks.map((t) => [t.uid, t.name, t.durationHours, t.predecessors, t.resourceNames])).toEqual([
      ['6', 'Étude & <cadrage>', 12.5, [], ['Camille']],
      ['5', 'Tâche 5', null, [{ uid: '6', type: 'SF' }], []],
      // Deuxième UID « 5 » : doublon renuméroté (7, MC17-L-5) ; son lien vers « 5 » vise la première occurrence ; type inconnu → FS.
      ['7', 'Tâche 5', null, [{ uid: '5', type: 'FS' }], []],
    ]);
    expect(again.resources[0]).toMatchObject({ uid: '1', name: 'Camille', group: 'DSI', email: 'camille@exemple.invalid' });
    expect(xml).toContain('<Start>2026-10-01T08:00:00</Start><Finish>2026-10-02T17:00:00</Finish><Duration>PT12H30M0S</Duration>');
    expect(new Set(again.tasks.map((t) => t.uid)).size).toBe(again.tasks.length);
    // Ordre des éléments du schéma MSPDI : WBS avant OutlineNumber et OutlineLevel.
    expect(mspdiXml({ name: '', title: '', tasks: [task({ uid: '1', wbs: '1.1', outlineNumber: '1.1', outlineLevel: 2 })], resources: [] })).toContain('<Name>Tâche 1</Name><WBS>1.1</WBS><OutlineNumber>1.1</OutlineNumber><OutlineLevel>2</OutlineLevel>');
  });

  it('jalon : un instant, le soir ou à l’heure du fichier ; un « jalon » qui dure garde son début (D-1468)', () => {
    const day = { start: '2027-03-01', finish: '2027-03-01', milestone: true, durationHours: 0 };
    const hoursOf = (o: Partial<MspdiTask>) => /<Start>(.*?)<\/Start><Finish>(.*?)<\/Finish>/.exec(mspdiXml({ name: '', title: '', tasks: [task({ uid: '1', ...day, ...o })], resources: [] }))!.slice(1).map((x) => x.slice(5));
    expect(hoursOf({})).toEqual(['03-01T17:00:00', '03-01T17:00:00']);
    expect(hoursOf({ durationHours: null })).toEqual(['03-01T17:00:00', '03-01T17:00:00']);
    expect(hoursOf({ scheduling: { constraint: null, deadline: null, halves: { start: false, end: true } } })).toEqual(['03-01T12:00:00', '03-01T12:00:00']);
    expect(hoursOf({ startTime: '08:00', finishTime: '08:00' })).toEqual(['03-01T08:00:00', '03-01T08:00:00']);
    expect(hoursOf({ finish: '2027-03-03', durationHours: 24, startTime: '08:00', finishTime: '17:00' })).toEqual(['03-01T08:00:00', '03-03T17:00:00']);
  });

  it('durées MPX', () => {
    expect([mpxDurationHours('5d'), mpxDurationHours('2.5d'), mpxDurationHours('1w'), mpxDurationHours('30m'), mpxDurationHours('1mo'), mpxDurationHours('3ed'), mpxDurationHours('?')]).toEqual([40, 20, 40, 0.5, 160, 24, null]);
  });
});
