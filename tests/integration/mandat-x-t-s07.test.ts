/**
 * Mandat D-288, tranche x-t-essais (CH-379), situations S07-c et S07-d — application réelle, base temporaire.
 *
 * S07-c (site fermé) : le site fermé un jour donné est noté comme une **fermeture de l'équipe** (pas de calendrier par site : question
 * de la cartographie, choix prudent de la tranche) ; le jalon du fournisseur glissé sur ce jour garde sa date (D-136 (4) : une date n'est
 * jamais déplacée par le produit) ; l'écart à la référence est compté en jours de travail, le jour fermé exclu.
 * S07-d (même date, trois vues) : la même date du jalon est lue par la règle du planning (`planningSpan`, Gantt et frise), par la
 * feuille de route du portefeuille (`portfolio.roadmap`) et par le point d'avancement (`report.create` : cliché et écarts figés) ;
 * l'écart du point est celui de l'onglet « Références » (`baselines.compare`), avec la même référence initiale.
 * Panne : la date du jalon effacée (donnée manquante) : aucune des trois vues n'invente de date.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { planningSpan } from '../../src/core/domain/workday-spans';
import { methodeJalons, XT_JALONS_KEY } from '../fixtures/mandat-x-t/methode-jalons';
import { testEnv, type TestEnv } from '../helpers/backend';

// Dates fixes : lundi 1er mars 2027 (aucun férié dans la semaine) ; site fermé le mercredi 3 mars.
const PREVU = '2027-03-01';
const FERME = '2027-03-03';
const POINT = '2027-02-26';

let env: TestEnv;
let app: BackendApp;
let def: MethodDefinition;
let projectId: string;
let jalon: Item;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Écoles' });
  def = methodeJalons();
  await app.call('methods.importDefinition', { definition: def });
  projectId = (await app.call('projects.create', { name: 'Équipement des écoles', methodKey: XT_JALONS_KEY })).id;
  await app.call('items.create', { projectId, typeKey: 'action', title: 'Préparer les salles', fields: { debut: '2027-02-15', echeance: '2027-02-26' } });
  jalon = await app.call('items.create', { projectId, typeKey: 'jalon', title: 'Livraison du fournisseur', fields: { date_jalon: PREVU } });
});
afterEach(() => env.cleanup());

/** Les trois vues, lues comme l'écran les lit. */
async function troisVues(reportDate: string) {
  const item = await app.call('items.get', { id: jalon.id });
  const gantt = planningSpan(def, item);
  const roadmap = await app.call('portfolio.roadmap', { today: reportDate });
  const row = roadmap.rows.find((r) => r.projectId === projectId)!;
  const report = await app.call('report.create', { projectId, reportDate, weather: 'watch', weatherNote: 'Fournisseur' });
  return { gantt, roadmapDate: row.milestones.find((m) => m.itemId === jalon.id)?.date ?? null, report };
}

describe('S07 — site fermé, même date de jalon dans trois vues', () => {
  it('jalon glissé sur le jour fermé : même date au planning, à la feuille de route et au point ; même écart que l’onglet Références', async () => {
    const base = await app.call('baselines.capture', { projectId, label: 'Référence initiale' });
    // Le site (l'école) est fermé le mercredi : fermeture de l'équipe, par l'Administrateur (poste seul : la personne).
    await app.call('workcal.setTeam', { rhythm: null, closed: [{ from: FERME, to: FERME, part: 'day' }], worked: [], alsaceMoselle: false, holidaysOff: [] });
    const cur = await app.call('items.get', { id: jalon.id });
    await app.call('items.update', { id: jalon.id, rev: cur.rev, fields: { date_jalon: FERME } });

    const v = await troisVues(POINT);
    // S07-c : la date n'est jamais déplacée par le produit, même un jour fermé.
    expect(v.gantt).toEqual({ start: FERME, end: FERME });
    expect(v.roadmapDate).toBe(FERME);
    expect(v.report.snapshot.find((s) => s.id === jalon.id)).toMatchObject({ ref: jalon.ref, due: FERME });

    // Écart : le serveur rend les deux dates et l'écart en jours du calendrier (2) ; le point le compte en jours de travail, le jour
    // fermé exclu (mardi seulement : 1), par la même règle que l'onglet « Références » (`workdayGap`, rejoué à l'écran par l'e2e).
    const cmp = await app.call('baselines.compare', { projectId, baselineId: base.id });
    const change = cmp.changed.find((c) => c.id === jalon.id)!.changes.find((c) => c.field === 'due')!;
    expect(change).toMatchObject({ baseline: PREVU, current: FERME, days: 2 });
    const gaps = v.report.frozen!.baselineGaps!;
    expect(gaps.unit).toBe('workdays');
    const line = gaps.lines.find((l) => l.id === jalon.id)!;
    expect(line.text).toContain(jalon.ref);
    expect(line.text).toMatch(/\+1 jour de travail/);
  });

  it('sans fermeture : l’écart compte le mercredi (2 jours de travail) — la fermeture change bien le calcul', async () => {
    const base = await app.call('baselines.capture', { projectId, label: 'Référence initiale' });
    const cur = await app.call('items.get', { id: jalon.id });
    await app.call('items.update', { id: jalon.id, rev: cur.rev, fields: { date_jalon: FERME } });
    const cmp = await app.call('baselines.compare', { projectId, baselineId: base.id });
    expect(cmp.changed.find((c) => c.id === jalon.id)!.changes.find((c) => c.field === 'due')!).toMatchObject({ baseline: PREVU, current: FERME, days: 2 });
    const report = await app.call('report.create', { projectId, reportDate: POINT, weather: 'watch', weatherNote: '' });
    expect(report.frozen!.baselineGaps!.lines.find((l) => l.id === jalon.id)!.text).toMatch(/\+2 jours de travail/);
  });

  it('panne : date du jalon effacée, aucune vue n’invente de date', async () => {
    await app.call('baselines.capture', { projectId, label: 'Référence initiale' });
    const cur = await app.call('items.get', { id: jalon.id });
    await app.call('items.update', { id: jalon.id, rev: cur.rev, fields: { date_jalon: null } });
    const v = await troisVues(POINT);
    expect(v.gantt).toBeNull();
    expect(v.roadmapDate).toBeNull();
    expect(v.report.snapshot.find((s) => s.id === jalon.id)).toMatchObject({ due: null });
  });
});
