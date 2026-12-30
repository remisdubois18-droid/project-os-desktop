/** D-1340 à D-1343 : effectifs en toutes lettres, journées, totaux, jours sans journal, réglage et exemple du Studio. */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { sitelogList } from '../../src/core/documents/project-lists-print';
import { happenedTypes } from '../../src/core/domain/happened-fields';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { validateFollowupsConfig, withRecommendedFollowups } from '../../src/core/followups';
import { simpleMethod } from '../../src/core/methods/builtin';
import { travaux_1_3_0 } from '../../src/core/methods/library/travaux-1.3.0';
import { crewFrom, daysToNote, inMonth, monthsOf, readCrew, resolveSitelogConfig, siteDays, siteDayType, sitelogFigures, sitelogTotals, validateSitelogBlock, validateSitelogConfig, weatherText, withRecommendedSitelog, writeCrew } from '../../src/core/sitelog';

const base: MethodDefinition = { ...simpleMethod, key: 'test.journal', version: '1.0.0' };
const def = withRecommendedSitelog(base);
const config = resolveSitelogConfig(def).config!;
const item = (typeKey: string, ref: string, fields: FieldValues, more: Partial<Item> = {}): Item => ({ id: ref, projectId: 'p1', typeKey, ref, title: `Titre ${ref}`, state: null, fields, phase: null, rev: 1, deletedAt: null, ...more }) as unknown as Item;
const day = (ref: string, jour: string | null, fields: FieldValues = {}) => item('journee_chantier', ref, { jour, ...fields });
const run = (...items: Item[]) => siteDays(def, config, items);

describe('effectifs', () => {
  it('se lisent ligne par ligne ; ce qui ne se comprend pas est gardé, pas compté', () => {
    expect(readCrew('Maçonnerie : 4\r\n- Électricité: 2 personnes\n\nLot 3 : peinture : 1\nPersonne le matin\nMenuiserie : quatre')).toEqual({
      lines: [{ company: 'Maçonnerie', people: 4 }, { company: 'Électricité', people: 2 }, { company: 'Lot 3 : peinture', people: 1 }],
      other: ['Personne le matin', 'Menuiserie : quatre'],
    });
    for (const nothing of [null, undefined, '', 12]) expect(readCrew(nothing)).toEqual({ lines: [], other: [] });
  });
  it('une heure ou un total n’est pas un effectif, et ne peut pas nommer une entreprise', () => {
    const text = ['Départ à 17:30', 'Arrivée à 8 h : 30', 'Total : 6', 'Total général : 6'];
    expect(readCrew(text.join('\n'))).toEqual({ lines: [], other: text });
    expect(readCrew('Totalis : 6').lines).toHaveLength(1);
    expect(crewFrom([{ company: 'Total', people: '6' }]).problem).toContain('ne peut pas servir de nom');
  });
  it('écrits puis relus, ils sont les mêmes', () => {
    const lines = [{ company: 'Maçonnerie', people: 4 }, { company: 'Lot 3 : peinture', people: 0 }];
    expect(readCrew(writeCrew(lines, ['Un stagiaire']))).toEqual({ lines, other: ['Un stagiaire'] });
  });
  it('une ligne incomplète ou en double est dite, une ligne vide est ignorée', () => {
    const say = (...rows: [string, string][]) => crewFrom(rows.map(([company, people]) => ({ company, people })));
    expect(say(['', ''], [' Maçonnerie  générale ', ' 4 '], ['Élec', '0'])).toEqual({ lines: [{ company: 'Maçonnerie générale', people: 4 }, { company: 'Élec', people: 0 }], problem: null });
    expect(say(['Maçonnerie', '']).problem).toContain('nombre de personnes de « Maçonnerie »');
    expect(say(['', '3']).problem).toContain('l’entreprise des 3 personnes');
    for (const wrong of ['-1', '2,5', 'trois', '99999']) expect(say(['Maçonnerie', wrong]).problem).toContain('nombre entier');
    expect(say(['Maçonnerie', '1'], ['maçonnerie', '2']).problem).toContain('deux fois');
  });
});

describe('journées', () => {
  it('la plus récente d’abord, sans date à la fin, supprimée absente, date en double dite', () => {
    const days = run(day('JC1', '2027-01-04'), day('JC2', null), day('JC3', '2027-01-06'), day('JC4', '2027-01-04'), item('journee_chantier', 'JC5', { jour: '2027-01-07' }, { deletedAt: '2027-01-08' } as Partial<Item>));
    expect(days.map((d) => [d.ref, d.twice])).toEqual([['JC3', false], ['JC1', true], ['JC4', true], ['JC2', false]]);
  });
  it('dit la météo, les effectifs, une livraison et un incident par ligne', () => {
    const [d] = run(day('JC1', '2027-01-04', { meteo_matin: 'pluie', meteo_apres_midi: 'nuages', temperature_basse: -2, temperature_haute: 4.5, heures_perdues: 2, effectifs: 'Maçonnerie : 4\nUn stagiaire', livraisons: 'Sable\n\nCiment', incidents: '- Vitre cassée' }));
    expect(d).toMatchObject({ people: 4, crewOther: ['Un stagiaire'], lostHours: 2, deliveries: ['Sable', 'Ciment'], incidents: ['Vitre cassée'] });
    expect(weatherText(d!)).toBe('Pluie le matin, nuages l’après-midi, de −2 à 4,5 °C');
  });
  it('météo : une seule moitié, même temps, une seule température, rien', () => {
    const w = (morning: string | null, afternoon: string | null, low: number | null = null, high: number | null = null) => weatherText({ morning, afternoon, low, high });
    expect([w('Pluie', 'Pluie'), w('Pluie', null), w(null, 'Gel'), w(null, null, 3, 3), w(null, null, 3), w(null, null, null, 9), w(null, null)]).toEqual(['Pluie', 'Pluie le matin', 'Gel l’après-midi', '3 °C', '3 °C au plus bas', '9 °C au plus haut', '']);
  });
  it('une réception du même jour est montrée à côté des livraisons, sans être comptée', () => {
    const receipt = resolveReceipt();
    const days = siteDays(travaux_1_3_0, resolveSitelogConfig(travaux_1_3_0).config!, [day('JC1', '2027-01-04', { livraisons: 'Sable' }), item(receipt.typeKey, 'RE1', { [receipt.dateField]: '2027-01-04' })]);
    expect(days[0]!.receipts).toEqual([{ id: 'RE1', ref: 'RE1', title: 'Titre RE1' }]);
    expect(sitelogTotals(days).deliveries).toBe(1);
    expect(sitelogList(days).tables.find((t) => t.heading === 'Livraisons')!.rows).toEqual([['04/01/2027', 'Sable', 'Journal'], ['04/01/2027', 'RE1 Titre RE1', 'Marchés et achats']]);
  });
});
const resolveReceipt = () => (travaux_1_3_0.modules!.procurement as { receipts: { typeKey: string; dateField: string }[] }).receipts[0]!;

describe('totaux', () => {
  it('la moyenne laisse de côté un effectif non noté, compte un effectif à zéro et un jour noté deux fois une seule fois', () => {
    const t = sitelogTotals(run(day('JC1', '2027-01-04', { effectifs: 'A : 4\nB : 1', heures_perdues: 1.5 }), day('JC2', '2027-01-05', { effectifs: 'a : 0' }), day('JC3', '2027-01-06', { incidents: 'x\ny' }), day('JC4', '2027-01-04', { effectifs: 'A : 1', livraisons: 'z' })));
    expect(t).toMatchObject({ days: 3, average: 3, lostHours: 1.5, deliveries: 1, incidents: 2 });
    expect(t.companies).toEqual([{ company: 'a', days: 1, people: 5 }, { company: 'B', days: 1, people: 1 }]);
    expect(sitelogFigures(t, config).map((f) => [f.key, f.value])).toEqual([['days', 3], ['people', '3'], ['lost', '1,5'], ['incidents', 2]]);
    expect(sitelogFigures(sitelogTotals([]), config).map((f) => f.key)).toEqual(['days', 'lost', 'incidents']);
    expect(sitelogFigures(sitelogTotals([]), { typeKey: 'journee_chantier', dateField: 'jour' }).map((f) => f.key)).toEqual(['days']);
  });
  it('mois : les plus récents d’abord ; une journée sans date se montre partout', () => {
    const days = run(day('JC1', '2026-12-31'), day('JC2', '2027-01-04'), day('JC3', null));
    expect(monthsOf(days)).toEqual(['2027-01', '2026-12']);
    expect(inMonth(days, '2026-12').map((d) => d.ref)).toEqual(['JC1', 'JC3']);
    expect(inMonth(days, '')).toHaveLength(3);
  });
});

it('jours sans journal : jours travaillés entre la première journée et la veille, jamais avant ni aujourd’hui', () => {
  const worked = (iso: string) => ![0, 6].includes(new Date(`${iso}T12:00:00Z`).getUTCDay());
  const days = run(day('JC1', '2026-12-31'), day('JC2', '2027-01-05'));
  expect(daysToNote(days, '2027-01-08', worked)).toEqual(['2027-01-01', '2027-01-04', '2027-01-06', '2027-01-07']);
  expect(daysToNote(days, '2027-01-08', worked, '2026-12')).toEqual([]);
  expect(daysToNote(days, '2027-01-08', worked, '2027-01')).toEqual(['2027-01-01', '2027-01-04', '2027-01-06', '2027-01-07']);
  // Une année mal tapée ne bloque rien, un chantier sans journée depuis plus de 30 jours ne réclame rien, et seuls les 30 derniers jours comptent.
  expect(daysToNote(run(day('JC1', '0202-01-04'), day('JC2', '2027-01-06')), '2027-01-08', worked)).toEqual(['2027-01-07']);
  expect(daysToNote(run(day('JC1', '0202-01-04')), '2027-01-08', worked)).toEqual([]);
  expect(daysToNote(run(day('JC1', '2026-11-02')), '2027-01-08', worked)).toEqual([]);
  expect(daysToNote(run(day('JC1', '2020-11-02'), day('JC2', '2027-01-07')), '2027-01-08', worked)[0]).toBe('2026-12-09');
  expect(daysToNote([], '2027-01-08', worked)).toEqual([]);
  expect(daysToNote(run(day('JC1', null)), '2027-01-08', worked)).toEqual([]);
});

describe('réglage', () => {
  it('l’exemple est valide, ne remplace rien et ne se pose qu’une fois', () => {
    expect(validateMethodDefinition(def).issues ?? []).toEqual([]);
    expect(validateSitelogBlock(def.modules!.sitelog, def)).toEqual([]);
    expect(withRecommendedSitelog(def)).toBe(def);
    expect(base.modules?.sitelog).toBeUndefined();
    expect(base.objectTypes.some((t) => t.key === 'journee_chantier')).toBe(false);
  });
  it('la méthode « Travaux » porte exactement le type et le réglage de l’exemple', () => {
    expect(travaux_1_3_0.objectTypes.find((t) => t.key === 'journee_chantier')).toEqual(siteDayType());
    expect(travaux_1_3_0.modules!.sitelog).toEqual(def.modules!.sitelog);
  });
  it('refuse un type qui a un usage, un champ inconnu, du mauvais type ou utilisé deux fois', () => {
    const say = (patch: Record<string, unknown>) => validateSitelogConfig({ ...config, ...patch }, def).issues.map((i) => `${i.path} ${i.message}`).join('\n');
    expect(say({ typeKey: 'action' })).toContain('demande un type à part');
    const visite = validateSitelogConfig({ typeKey: 'visite', dateField: 'date_visite' }, travaux_1_3_0).issues.map((i) => i.message).join(' ');
    expect(visite).toContain('demande un type à part');
    expect(visite).toContain('a un statut ou une échéance');
    expect(say({ typeKey: 'inconnu' })).toContain('modules.sitelog.typeKey');
    expect(say({ crewField: 'inconnu' })).toContain('modules.sitelog.crewField');
    expect(say({ lowField: 'effectifs' })).toContain('modules.sitelog.lowField');
    expect(say({ workField: 'incidents' })).toContain('sert déjà à autre chose');
    expect(validateSitelogConfig({ typeKey: 'journee_chantier' }, def).config).toBeNull();
    expect(validateSitelogConfig({ typeKey: 'journee_chantier', dateField: 'jour' }, def).config).not.toBeNull();
  });
  it('une journée est un fait : une copie de projet n’en reprend pas, et son type ne peut pas porter les suites', () => {
    expect(happenedTypes(def).has('journee_chantier')).toBe(true);
    const both = withRecommendedFollowups(def);
    const issues = validateFollowupsConfig({ ...(both.modules!.followups as object), typeKey: 'journee_chantier' }, both).issues;
    expect(issues.some((i) => i.message.includes('a déjà un usage dans la méthode'))).toBe(true);
  });
});
