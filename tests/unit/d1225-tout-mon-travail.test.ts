/** D-1225 (FO-01) : « Mon travail » montre tout ce qui est ouvert au nom de la personne, avec ou sans échéance, sans rien dire en retard à tort. */
import { describe, expect, it } from 'vitest';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { dueThisWeek, openWork } from '../../src/core/domain/my-work-week';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { item } from '../fixtures/bao14/items';

const method = (key: string, version: string) => [...BUILTIN_METHODS, ...METHOD_LIBRARY.map((e) => e.definition)].find((d) => d.key === key && d.version === version)!;
const services = method('pret.services', '2.6.0');
const phases = method('builtin.phases', '1.17.0');
const sites = method('pret.deploiement', '1.2.0');
const simple = method('builtin.simple', '1.18.0');
const today = '2026-12-30';
const ids = (list: { id: string }[]) => list.map((e) => e.id);

describe('D-1225 — tous mes éléments ouverts', () => {
  it('montre un incident, un problème et un changement ; jamais ce qui est clos ni une réunion', () => {
    const items = [
      item('INC-1', 'incident', 'ouvert', { traitant: 'Tia' }),
      item('INC-2', 'incident', 'resolu', { traitant: 'Tia' }),
      item('PB-1', 'probleme', 'en_analyse', { analyste: 'Tia' }),
      item('CH-1', 'changement', 'autorise', { responsable: 'Tia', date_prevue: '2026-12-20' }),
      item('A-1', 'action', 'a_faire', { responsable: 'Tia', echeance: '2027-01-04', debut: '2026-12-01' }),
      item('A-2', 'action', 'a_faire', { responsable: 'Tia', debut: '2026-12-01' }),
      item('D-1', 'decision', 'a_instruire', { decideur: 'Tia' }),
      item('R-1', 'reunion', 'planifiee', { date_reunion: '2026-12-31' }),
    ];
    const open = openWork(services, items, today);
    expect(ids(open)).toEqual(['A-2', 'CH-1', 'A-1', 'D-1', 'INC-1', 'PB-1']);
    // Une date qui n'est pas une échéance dit son nom : elle ne se lit ni « échéance », ni « en retard ».
    const by = (id: string) => open.find((e) => e.id === id)!;
    expect(by('CH-1')).toMatchObject({ date: '2026-12-20', dateLabel: 'Date prévue' });
    expect(by('A-2')).toMatchObject({ date: '2026-12-01', dateLabel: 'Début' });
    expect(by('A-1').dateLabel).toBeUndefined();
    expect(by('INC-1')).toMatchObject({ date: null });
  });

  it('laisse de côté ce qui n’est jamais fini, et montre les anomalies, les jalons', () => {
    expect(ids(openWork(sites, [item('F-1', 'fournisseur', '', {}), item('FO-1', 'formation', '', {}), item('S-1', 'session_formation', 'prevue', { formateur: 'Tia' })], today))).toEqual(['S-1']);
    expect(ids(openWork(phases, [item('AN-1', 'anomalie', 'ouverte', { assigne_a: 'Tia' }), item('J-1', 'mise_en_production', 'preparee', { debut: '2027-02-01' })], today))).toEqual(['J-1', 'AN-1']);
  });
});

describe('D-1225 — la semaine', () => {
  it('compte la session et le changement prévus ces jours-là, avec le nom de leur date', () => {
    const session = item('S-1', 'session_formation', 'prevue', { formateur: 'Tia', date_session: today });
    expect(dueThisWeek(sites, [session], today, '2027-01-05')).toMatchObject([{ id: 'S-1', date: today, dateLabel: 'Date' }]);
    const change = item('CH-1', 'changement', 'autorise', { responsable: 'Tia', date_prevue: '2027-01-02' });
    expect(dueThisWeek(services, [change], today, '2027-01-05')).toMatchObject([{ id: 'CH-1', date: '2027-01-02', dateLabel: 'Date prévue' }]);
    expect(dueThisWeek(phases, [item('J-1', 'mise_en_production', 'preparee', { responsable_bascule: 'Tia', debut: '2027-01-04' })], today, '2027-01-05')).toMatchObject([{ id: 'J-1', date: '2027-01-04' }]);
    // « À venir » part après la semaine : rien n'y est compté deux fois.
    expect(dueThisWeek(services, [change], '2027-01-06', '2027-01-29', today)).toEqual([]);
  });

  it('une session commencée hier et qui finit demain se lit à son dernier jour', () => {
    const session = item('S-1', 'session_formation', 'confirmee', { formateur: 'Tia', date_session: '2026-12-29', dernier_jour: '2026-12-31' });
    expect(dueThisWeek(sites, [session], today, '2027-01-05')).toMatchObject([{ date: '2026-12-31', dateLabel: 'Dernier jour' }]);
  });

  it('ni décision, ni réunion, ni achat sans personne : ils ont leur propre liste', () => {
    const items = [item('D-1', 'decision', 'a_instruire', { date_decision: today }), item('R-1', 'reunion', 'planifiee', { date_reunion: today }), item('DV-1', 'devis', 'en_cours', { date_piece: today })];
    expect(dueThisWeek(simple, items, today, '2027-01-05')).toEqual([]);
  });

  it('une date prévue dépassée ne devient pas un retard du projet', () => {
    expect(computeCockpit(services, [item('CH-1', 'changement', 'autorise', { responsable: 'Tia', date_prevue: '2026-12-01' })], today).overdue).toEqual([]);
  });
});
