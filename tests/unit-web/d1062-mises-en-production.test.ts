/** D-1062 à D-1064 — ce qui compte comme une mise en production, les périodes interdites et les rencontres entre projets ; bandes de la feuille de route. */
import { describe, expect, it } from 'vitest';
import type { PortfolioFreeze } from '../../src/core/contracts/api/portfolio-releases';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { lineRef } from '../../src/core/domain/qualified-ref';
import { iterationsCourtes_2_6_0 } from '../../src/core/methods/library';
import { computeReleases, releaseTypeKeys, type ReleaseRunsheet, type ReleaseSource } from '../../src/core/portfolio/releases';
import { bandOf, scaleOf } from '../../src/renderer/features/portfolio/roadmap/layout';
import { freezeProjects, releaseWhen } from '../../src/renderer/features/portfolio/releases/release-text';
import { releaseWarnings } from '../../src/renderer/features/portfolio/releases/ReleasesPanel';
import { alertTexts } from '../../src/renderer/features/portfolio/releases/ItemReleaseAlerts';

/** Séparateur d'une référence et de son projet : espaces insécables. */
const DOT = lineRef({ projectName: null, projectCode: 'X' }, 'Y').slice(1, -1);
const TODAY = '2031-03-01';
const def = iterationsCourtes_2_6_0;
const version = (id: string, date: string | null, state = 'preparee'): Item => ({ id, ref: id.toUpperCase(), title: `Version ${id}`, typeKey: 'version_produit', state, fields: date ? { date_livraison: date } : {}, deletedAt: null }) as unknown as Item;
const source = (id: string, items: Item[], status: 'active' | 'closed' = 'active', d: MethodDefinition = def): ReleaseSource => ({ project: { id, code: null, name: `Projet ${id}`, status }, def: d, items });
const freeze = (id: string, startsOn: string, endsOn: string, projectIds: string[] | null = null): PortfolioFreeze => ({ id, title: `Période ${id}`, reason: '', startsOn, endsOn, projectIds, updatedAt: '', updatedBy: '', rev: 1 });
const sheet = (itemId: string, from: string, to: string): ReleaseRunsheet => ({ itemId, startDay: from.slice(0, 10), endDay: to.slice(0, 10), from: `${from}:00.000Z`, to: `${to}:00.000Z` });
const run = (sources: ReleaseSource[], more: { sheets?: ReleaseRunsheet[]; freezes?: PortfolioFreeze[]; chosen?: Map<string, boolean> } = {}) => computeReleases(sources, more.sheets ?? [], more.freezes ?? [], more.chosen ?? new Map(), TODAY);
const clashes = (r: ReturnType<typeof run>) => Object.fromEntries(r.releases.map((x) => [x.itemId, x.clashes]));

describe('ce qui compte', () => {
  it('à venir seulement, dans l’ordre : ni finie, ni annulée, ni passée, ni d’un projet clos ; sans date, dite à part', () => {
    const r = run([source('p', [version('b', '2031-05-01'), version('a', TODAY), version('c', '2031-02-28'), version('d', '2031-05-01', 'livree'), version('e', '2031-05-01', 'abandonnee'), version('f', null)]), source('q', [version('g', '2031-04-01')], 'closed')]);
    expect(r.releases.map((x) => x.itemId)).toEqual(['a', 'b']);
    expect(r.undated).toBe(1);
    // À la corbeille : ni comptée, ni dite sans date (D-1327).
    const gone = run([source('p', [version('b', '2031-05-01'), version('f', null)].map((v) => ({ ...v, deletedAt: '2031-02-01T08:00:00.000Z' })))]);
    expect([gone.releases, gone.undated]).toEqual([[], 0]);
  });
  it('la version agile compte d’office, un nom clair aussi ; le réglage de la personne l’emporte', () => {
    expect([...releaseTypeKeys(def, new Map())]).toEqual(['version_produit']);
    const named = { ...def, modules: {}, objectTypes: def.objectTypes.map((t) => (t.key === 'sprint' ? { ...t, label: 'Mise en service du lot' } : t)) };
    expect([...releaseTypeKeys(named, new Map())]).toEqual(['sprint']);
    expect([...releaseTypeKeys(def, new Map([['version_produit', false], ['sprint', true]]))]).toEqual(['sprint']);
    const r = run([source('p', [version('a', '2031-04-01')])], { chosen: new Map([['version_produit', false]]) });
    expect(r.releases).toEqual([]);
    expect(r.types.find((t) => t.key === 'version_produit')).toMatchObject({ label: 'Version', counted: false });
  });
});

describe('ce qui gêne', () => {
  it('période interdite : bords compris, projets concernés seulement', () => {
    const r = run([source('p', [version('a', '2031-04-10')]), source('q', [version('b', '2031-04-10')])], { freezes: [freeze('1', '2031-04-01', '2031-04-10'), freeze('2', '2031-04-10', '2031-04-12', ['q']), freeze('3', '2031-04-11', '2031-04-30')] });
    expect(r.releases.map((x) => [x.itemId, x.freezeIds])).toEqual([['a', ['1']], ['b', ['1', '2']]]);
    expect(releaseWarnings(r.releases[0]!, r)).toEqual(['Pendant « Période 1 », du 01/04/2031 au 10/04/2031', `Le même jour que Projet q${DOT}B Version b`]);
  });
  it('le même jour dans deux projets, dans les deux sens ; jamais à l’intérieur d’un projet', () => {
    expect(clashes(run([source('p', [version('a', '2031-04-10'), version('b', '2031-04-10')]), source('q', [version('c', '2031-04-10'), version('d', '2031-04-11')])]))).toEqual({
      a: [{ itemId: 'c', hours: false }], b: [{ itemId: 'c', hours: false }], c: [{ itemId: 'a', hours: false }, { itemId: 'b', hours: false }], d: [],
    });
  });
  it('deux déroulés connus : seules des heures qui se croisent se gênent ; une répétition un autre jour ne compte pas', () => {
    const two = [source('p', [version('a', '2031-04-10')]), source('q', [version('b', '2031-04-10')])];
    const a = sheet('a', '2031-04-10T08:00', '2031-04-10T10:00');
    expect(clashes(run(two, { sheets: [a, sheet('b', '2031-04-10T10:00', '2031-04-10T12:00')] }))).toEqual({ a: [], b: [] });
    expect(clashes(run(two, { sheets: [a, sheet('b', '2031-04-10T09:30', '2031-04-10T12:00')] })).a).toEqual([{ itemId: 'b', hours: true }]);
    const r = run(two, { sheets: [a, sheet('b', '2031-04-02T09:00', '2031-04-02T12:00')] });
    expect(r.releases.find((x) => x.itemId === 'b')).toMatchObject({ start: '2031-04-10', from: null });
    expect(clashes(r).a).toEqual([{ itemId: 'b', hours: false }]);
  });
  it('beaucoup de rencontres : cinq citées, les autres comptées ; pour une fiche, le même résultat sans comparer le reste', () => {
    const many = ['p', 'q'].map((id) => source(id, Array.from({ length: 1500 }, (_, i) => version(`${id}${i}`, '2031-04-10'))));
    const r = run(many);
    expect([r.releases[0]!.clashes.length, r.releases[0]!.moreClashes]).toEqual([5, 1495]);
    const one = computeReleases(many, [], [], new Map(), TODAY, 'q7').releases;
    expect(one.find((x) => x.itemId === 'q7')).toEqual(r.releases.find((x) => x.itemId === 'q7'));
    expect(one.find((x) => x.itemId === 'p0')!.clashes).toEqual([]);
  });
  it('déroulé commencé la veille : la mise en production commence avec lui, période interdite comprise', () => {
    const r = run([source('p', [version('a', '2031-04-10')])], { sheets: [sheet('a', '2031-04-09T20:00', '2031-04-10T01:00')], freezes: [freeze('1', '2031-04-09', '2031-04-09')] });
    expect(r.releases[0]).toMatchObject({ start: '2031-04-09', end: '2031-04-10', freezeIds: ['1'] });
  });
  it('un déroulé qui passe minuit prolonge la mise en production, et rencontre le lendemain', () => {
    const r = run([source('p', [version('a', '2031-04-10')]), source('q', [version('b', '2031-04-11')])], { sheets: [sheet('a', '2031-04-10T20:00', '2031-04-11T02:00')] });
    expect(r.releases[0]).toMatchObject({ start: '2031-04-10', end: '2031-04-11' });
    expect(clashes(r).b).toEqual([{ itemId: 'a', hours: false }]);
  });
});

describe('à l’écran', () => {
  it('dates et heures en mots', () => {
    const local = (iso: string) => new Date(iso).toISOString();
    const at = (from: string | null, to: string | null, start = '2031-04-10', end = start) => releaseWhen({ start, end, from: from && local(from), to: to && local(to) });
    expect(at(null, null)).toBe('10/04/2031');
    expect(at(null, null, '2031-04-10', '2031-04-12')).toBe('du 10/04/2031 au 12/04/2031');
    expect(at('2031-04-10T20:00', '2031-04-10T23:30')).toBe('10/04/2031, de 20 h à 23 h 30');
    expect(at('2031-04-10T20:00', '2031-04-11T02:00', '2031-04-10', '2031-04-11')).toBe('du 10/04/2031 à 20 h au 11/04/2031 à 2 h');
    expect(at('2031-04-10T20:00', '2031-04-10T21:00', '2031-04-08', '2031-04-12')).toBe('du 08/04/2031 au 12/04/2031, déroulé le 10/04/2031, de 20 h à 21 h');
  });
  it('projets d’une période : peu nommés, beaucoup comptés, un absent compté', () => {
    const names = new Map(['a', 'b', 'c', 'd', 'e'].map((x) => [x, `P${x}`]));
    expect(freezeProjects({ projectIds: null }, names)).toBe('Tous les projets');
    expect(freezeProjects({ projectIds: ['b', 'a'] }, names)).toBe('Pa, Pb');
    expect(freezeProjects({ projectIds: ['a', 'b', 'c', 'd', 'e'] }, names)).toBe('Pa, Pb, Pc et 2 autres projets');
    expect(freezeProjects({ projectIds: ['a', 'parti'] }, names)).toBe('Pa et 1 autre projet');
    expect(freezeProjects({ projectIds: ['parti'] }, names)).toBe('1 projet absent de cet ordinateur ou dans la corbeille');
  });
  it('fiche : une phrase par gêne, la raison comprise', () => {
    expect(alertTexts({ freezes: [{ id: '1', title: 'Clôture', startsOn: '2031-04-01', endsOn: '2031-04-01', reason: 'Paie' }], clashes: [{ itemId: 'b', ref: 'V-1', title: 'Paie', projectId: 'q', projectCode: 'PAY', projectName: 'Paie', hours: true }], moreClashes: 2 })).toEqual([
      'Période interdite : « Clôture », le 01/04/2031 (Paie).', `En même temps que PAY${DOT}V-1 Paie.`, 'Et 2 autres au même moment.',
    ]);
  });
  it('feuille de route : une bande se coupe aux bords de l’échelle', () => {
    const scale = scaleOf({ start: '2031-04-01', end: '2031-04-10' });
    expect(bandOf(scale, { startsOn: '2031-03-01', endsOn: '2031-04-02' })).toEqual({ left: 0, width: 20 });
    expect(bandOf(scale, { startsOn: '2031-04-10', endsOn: '2031-06-01' })).toEqual({ left: 90, width: 10 });
  });
});
