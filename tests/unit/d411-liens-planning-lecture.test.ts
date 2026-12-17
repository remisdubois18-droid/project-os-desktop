/**
 * Lecture des liens entre tâches d'un planning (D-411, constat DATA-N08 ; UC-06, UC-16) : XML de projet, MPX et `.mpp` (résultat synthétique),
 * liste de prédécesseurs de Microsoft Project, conversion des décalages, et calcul des liens à créer (`planImportLinks`). Valeurs comptées à la main.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { mppTaskTable, parseMppResult } from '../../src/core/imports/mpp';
import { mspdiTaskTable, parseMspdi } from '../../src/core/imports/mspdi';
import { parseMpx } from '../../src/core/imports/mpx';
import { lagDaysOf, mppLagDays, MPX_NO_PREDECESSORS, mpxTaskLinks, parsePredecessorList, planImportLinks, workTimeOf, type PlanningTaskLinks } from '../../src/core/imports/planning-links';

const FIXTURES = join(__dirname, '..', 'fixtures');

describe('liste de prédécesseurs de Microsoft Project (MPX, champ 70)', () => {
  it('numéro seul, type anglais ou français, décalage signé avec unité, séparateurs « ; » et « , »', () => {
    expect(parsePredecessorList('')).toEqual([]);
    expect(parsePredecessorList('2')).toEqual([{ key: '2', type: 'fs', lagDays: 0, raw: '2' }]);
    expect(parsePredecessorList('2,3').map((p) => p.key)).toEqual(['2', '3']);
    expect(parsePredecessorList('3FS+2d')).toEqual([{ key: '3', type: 'fs', lagDays: 2, raw: '3FS+2d' }]);
    expect(parsePredecessorList('4SS+1,5d,5')).toEqual([
      { key: '4', type: 'ss', lagDays: 1.5, raw: '4SS+1,5d' },
      { key: '5', type: 'fs', lagDays: 0, raw: '5' },
    ]);
    expect(parsePredecessorList('5FD-1,5j;6DD;7FF;8DF').map((p) => [p.key, p.type, p.lagDays])).toEqual([
      ['5', 'fs', -1.5],
      ['6', 'ss', 0],
      ['7', 'ff', 0],
      ['8', 'sf', 0],
    ]);
    expect(parsePredecessorList('9SF+4h')[0]).toMatchObject({ type: 'sf', lagDays: 0.5 });
    expect(parsePredecessorList('9FS+1w')[0]).toMatchObject({ lagDays: 5 });
    expect(parsePredecessorList('9FS+2 sem')[0]).toMatchObject({ lagDays: 10 });
  });
  it('type non géré, décalage en pourcentage ou écoulé, entrée illisible : marqués, jamais devinés', () => {
    expect(parsePredecessorList('7XY')[0]).toMatchObject({ key: '7', type: null });
    expect(parsePredecessorList('8FS+50%')[0]).toMatchObject({ type: 'fs', lagDays: null });
    expect(parsePredecessorList('9FF+2ed')[0]).toMatchObject({ type: 'ff', lagDays: null });
    expect(parsePredecessorList('abc;10')).toEqual([
      { key: '', type: null, lagDays: null, raw: 'abc' },
      { key: '10', type: 'fs', lagDays: 0, raw: '10' },
    ]);
  });
  it('conversion des unités en jours de travail (8 h, 5 j, 20 j)', () => {
    expect(lagDaysOf(3, '')).toBe(3);
    expect(lagDaysOf(960, 'min')).toBe(2);
    expect(lagDaysOf(16, 'h')).toBe(2);
    expect(lagDaysOf(2, 'jours')).toBe(2);
    expect(lagDaysOf(1, 'mo')).toBe(20);
    expect(lagDaysOf(1, 'ed')).toBeNull();
    expect(lagDaysOf(1, 'an')).toBeNull();
    expect(mppLagDays(-4, 'h')).toBe(-0.5);
    expect(mppLagDays(2, 'd')).toBe(2);
    expect(mppLagDays(2.5, 'ed')).toBeNull();
    expect(mppLagDays(10, '%')).toBeNull();
  });
  it('relecture : heures et minutes converties avec la durée du jour du fichier (journées de 7 h)', () => {
    const seven = workTimeOf(420, 35 * 60);
    expect(seven).toEqual({ minutesPerDay: 420, daysPerWeek: 5 });
    expect(lagDaysOf(14, 'h', seven)).toBe(2);
    expect(lagDaysOf(840, 'min', seven)).toBe(2);
    expect(lagDaysOf(2, 'd', seven)).toBe(2);
    expect(lagDaysOf(1, 'w', workTimeOf(420, 28 * 60))).toBe(4);
    expect(mppLagDays(7, 'h', seven)).toBe(1);
    expect(parsePredecessorList('2FS+21h', seven)[0]).toMatchObject({ lagDays: 3 });
    // Valeurs absentes ou hors bornes : 8 h et 5 jours.
    expect(workTimeOf(null)).toEqual({ minutesPerDay: 480, daysPerWeek: 5 });
    expect(workTimeOf(0, 100)).toEqual({ minutesPerDay: 480, daysPerWeek: 5 });
    expect(workTimeOf(2000)).toEqual({ minutesPerDay: 480, daysPerWeek: 5 });
  });
});

describe('liens joints à la table des tâches', () => {
  it('XML de projet : identifiant unique cité, type et décalage (fichier de référence 05)', () => {
    const t = mspdiTaskTable(parseMspdi(readFileSync(join(FIXTURES, 'planning-ms-project', '05-deux-types-de-lien.xml'), 'utf8')));
    expect(t.planningLinks).toHaveLength(t.rows.length);
    expect(t.planningLinks!.map((l) => l.key)).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(t.planningLinks![2]!.predecessors).toEqual([
      { key: '2', type: 'ss', lagDays: 1, raw: '2SS+1j' },
      { key: '5', type: 'ff', lagDays: 0, raw: '5FF' },
    ]);
    // La colonne de texte reste celle d'avant.
    expect(t.rows[2]!.cells[t.headers.indexOf('Prédécesseurs')]).toBe('2SS;5FF');
  });
  it('XML de projet : décalage compté en jours du projet (MinutesPerDay = 420 : 21 000 dixièmes de minute = 5 jours)', () => {
    const xml = (minutes: string) =>
      `<Project xmlns="http://schemas.microsoft.com/project">${minutes}<Tasks>` +
      '<Task><UID>1</UID><ID>1</ID><Name>A</Name></Task>' +
      '<Task><UID>2</UID><ID>2</ID><Name>B</Name><PredecessorLink><PredecessorUID>1</PredecessorUID><Type>1</Type><LinkLag>21000</LinkLag><LagFormat>7</LagFormat></PredecessorLink></Task></Tasks></Project>';
    const seven = parseMspdi(xml('<MinutesPerDay>420</MinutesPerDay>'));
    expect(seven.minutesPerDay).toBe(420);
    expect(seven.tasks[1]!.predecessors[0]!.lagDays).toBe(5);
    expect(mspdiTaskTable(seven).planningLinks![1]!.predecessors[0]).toMatchObject({ lagDays: 5, raw: '1FS+5j' });
    // Sans MinutesPerDay (ou valeur illisible) : jours de 8 h, comme avant.
    expect(parseMspdi(xml('')).tasks[1]!.predecessors[0]!.lagDays).toBe(4.38);
    expect(parseMspdi(xml('<MinutesPerDay>abc</MinutesPerDay>')).tasks[1]!.predecessors[0]!.lagDays).toBe(4.38);
  });
  it('XML de projet : décalage en pourcentage non lu et type hors de 0 à 3 marqués', () => {
    const xml =
      '<Project xmlns="http://schemas.microsoft.com/project"><Tasks>' +
      '<Task><UID>1</UID><ID>1</ID><Name>A</Name></Task>' +
      '<Task><UID>2</UID><ID>2</ID><Name>B</Name><PredecessorLink><PredecessorUID>1</PredecessorUID><Type>1</Type><LinkLag>500</LinkLag><LagFormat>19</LagFormat></PredecessorLink>' +
      '<PredecessorLink><PredecessorUID>1</PredecessorUID><Type>9</Type></PredecessorLink></Task></Tasks></Project>';
    const t = mspdiTaskTable(parseMspdi(xml));
    expect(t.planningLinks![1]!.predecessors).toEqual([
      { key: '1', type: 'fs', lagDays: null, raw: '1FS (décalage)' },
      { key: '1', type: null, lagDays: 0, raw: '1 type 9' },
    ]);
  });
  it('MPX : champ 90 « N° » cité par le champ 70 ; sans champ 70, rien', () => {
    const mpx = (fields: string, rows: string[]) => ['MPX,Microsoft Project for Windows,4.0,ANSI', '12,1,0,8:00,/,:,am,pm,0,0', `61,${fields}`, ...rows].join('\r\n');
    const p = parseMpx(mpx('90,1,70', ['70,1,Cadrer,', '70,2,Concevoir,1SS+2d', '70,3,Réaliser,"2,9"']));
    expect(mpxTaskLinks(p.tasks)).toEqual([
      { key: '1', predecessors: [] },
      { key: '2', predecessors: [{ key: '1', type: 'ss', lagDays: 2, raw: '1SS+2d' }] },
      { key: '3', predecessors: [{ key: '2', type: 'fs', lagDays: 0, raw: '2' }, { key: '9', type: 'fs', lagDays: 0, raw: '9' }] },
    ]);
    expect(mpxTaskLinks(parseMpx(mpx('90,1', ['70,1,Cadrer'])).tasks)).toBeUndefined();
    expect(MPX_NO_PREDECESSORS).toContain('ne contient pas de colonne de prédécesseurs');
    // Sans « N° » : aucune tâche citable.
    expect(mpxTaskLinks(parseMpx(mpx('1,70', ['70,Cadrer,', '70,Concevoir,1'])).tasks)![1]).toEqual({ key: '', predecessors: [{ key: '1', type: 'fs', lagDays: 0, raw: '1' }] });
  });
  it('MPX : heures par jour et par semaine lues de l’enregistrement 11 (réglages par défaut du projet)', () => {
    const head = ['MPX,Microsoft Project for Windows,4.0,ANSI', '11,1,0,2,7,35,0,0,0,0', '12,1,0,8:00,/,:,am,pm,0,0', '61,90,1,70'];
    const p = parseMpx([...head, '70,1,Cadrer,', '70,2,Concevoir,1FS+14h'].join('\r\n'));
    expect([p.hoursPerDay, p.hoursPerWeek]).toEqual([7, 35]);
    const work = workTimeOf(p.hoursPerDay! * 60, p.hoursPerWeek! * 60);
    expect(mpxTaskLinks(p.tasks, work)![1]!.predecessors[0]).toMatchObject({ lagDays: 2 });
    // Valeur décimale française, ou absente : 8 h par défaut chez l'appelant.
    expect(parseMpx(['MPX;Microsoft Project;4.0;ANSI', '11;1;0;2;7,5;37,5'].join('\r\n')).hoursPerDay).toBe(7.5);
    expect(parseMpx(['MPX,Microsoft Project for Windows,4.0,ANSI', '11,1,0,2,,'].join('\r\n')).hoursPerDay).toBeUndefined();
  });
  it('.mpp : type et décalage du lecteur, converti en jours de travail (écoulé : non lu)', () => {
    const r = parseMppResult(JSON.parse(readFileSync(join(FIXTURES, 'imports', 'mpp', 'resultat-synthetique.json'), 'utf8')));
    const t = mppTaskTable(r);
    const last = t.planningLinks![3]!.predecessors;
    expect(last.map((l) => [l.key, l.type, l.lagDays])).toEqual([
      ['3', 'ss', -0.5],
      ['2', 'ff', null],
    ]);
  });
});

describe('liens à créer entre les lignes gardées', () => {
  const rows = (statuses: string[]) => statuses.map((status, index) => ({ index, line: index + 1, status }));
  const links = (spec: [string, [string, number | null, ('fs' | 'ss' | null)?][]][]): PlanningTaskLinks[] =>
    spec.map(([key, preds]) => ({ key, predecessors: preds.map(([k, lag, type]) => ({ key: k, type: type === undefined ? 'fs' : type, lagDays: lag, raw: `${k}` })) }));

  it('crée les liens entre lignes gardées ; écarte tâche absente, non importée, type non géré, soi-même, double, numéro ambigu', () => {
    const plan = planImportLinks(
      rows(['create', 'update', 'unchanged', 'skip', 'create', 'error', 'create', 'create']),
      links([
        ['1', []],
        ['2', [['1', 0]]], // créé
        ['3', [['2', 2, 'ss'], ['99', 0], ['3', 0], ['2', 0]]], // créé, absente, soi-même, double
        ['4', [['1', 0]]], // ligne non importée
        ['5', [['4', 0], ['1', 0, null]]], // vers une ligne non importée ; type non géré
        ['6', []],
        ['7', [['6', 0], ['8', 0]]], // vers une ligne en erreur ; créé
        ['8', []],
      ]),
    );
    expect(plan.candidates).toEqual([
      { from: 1, to: 0, type: 'fs', lagDays: 0, line: 2 },
      { from: 2, to: 1, type: 'ss', lagDays: 2, line: 3 },
      { from: 6, to: 7, type: 'fs', lagDays: 0, line: 7 },
    ]);
    expect(plan.ignored).toEqual([
      'Ligne 3, lien « 99 » : la tâche 99 est absente du fichier lu.',
      'Ligne 3, lien « 3 » : une tâche ne peut pas dépendre d’elle-même.',
      'Ligne 3, lien « 2 » : lien en double vers la tâche 2.',
      'Ligne 4, lien « 1 » : cette tâche n’est pas importée.',
      'Ligne 5, lien « 4 » : la tâche 4 (ligne 4) n’est pas importée.',
      'Ligne 5, lien « 1 » : type de lien non géré (types gérés : fin → début, début → début, fin → fin, début → fin).',
      'Ligne 7, lien « 6 » : la tâche 6 (ligne 6) n’est pas importée.',
    ]);
    const twice = planImportLinks(rows(['create', 'create', 'create']), links([['8', []], ['8', []], ['3', [['8', 0]]]]));
    expect(twice.candidates).toEqual([]);
    expect(twice.ignored).toEqual(['Ligne 3, lien « 8 » : deux tâches du fichier portent le numéro 8.']);
  });

  it('décalage arrondi au jour, hors limites ou non lu : lien créé, ajustement dit', () => {
    const plan = planImportLinks(rows(['create', 'create', 'create', 'create', 'create']), links([['1', []], ['2', [['1', 0.5]]], ['3', [['1', -1.4]]], ['4', [['1', 400]]], ['5', [['1', null]]]]));
    expect(plan.candidates.map((c) => [c.lagDays, c.adjusted ?? ''])).toEqual([
      [1, 'Ligne 2, lien « 1 » : décalage de 0,5 j arrondi à 1 j (jours entiers seulement).'],
      [-1, 'Ligne 3, lien « 1 » : décalage de -1,4 j arrondi à -1 j (jours entiers seulement).'],
      [0, 'Ligne 4, lien « 1 » : décalage de 400 j hors des limites (-365 à 365 jours) ; lien créé sans décalage.'],
      [0, 'Ligne 5, lien « 1 » : décalage non repris (pourcentage, temps écoulé ou unité inconnue) ; lien créé sans décalage.'],
    ]);
    expect(plan.ignored).toEqual([]);
  });

  it('phrases du détail bornées à 500 caractères (identifiant très long)', () => {
    const long = 'x'.repeat(900);
    const plan = planImportLinks(rows(['create', 'create']), [
      { key: '1', predecessors: [] },
      { key: '2', predecessors: [{ key: '1', type: 'fs', lagDays: 0.5, raw: long }, { key: long, type: 'fs', lagDays: 0, raw: long }] },
    ]);
    expect(plan.candidates[0]!.adjusted).toHaveLength(500);
    expect(plan.ignored[0]).toHaveLength(500);
  });
});
