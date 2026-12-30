/**
 * BAO-14 étape 2 — compteurs de la recette (fonction pure) : par campagne, exécutions réussies, en échec, à exécuter,
 * abandonnées ; anomalies ouvertes par gravité ; réserves par catégorie d'état, avec leur origine (réunion, campagne).
 */
import { describe, expect, it } from 'vitest';
import { qualityOverview } from '../../src/core/quality/campaigns';
import { resolveQualityConfig } from '../../src/core/quality/config';
import { item, link } from '../fixtures/bao14/items';
import { methodeRecette } from '../fixtures/bao14/methode';

const def = methodeRecette();
const config = resolveQualityConfig(def).config!;

function jeu() {
  return [
    item('e1', 'exigence', 'validee'),
    item('t1', 'cas_test', 'reussi', { exigence: 'e1' }),
    item('t2', 'cas_test', 'a_executer', { exigence: 'e1' }),
    item('t3', 'cas_test', 'a_executer'),
    item('c1', 'campagne', 'terminee', { fin: '2026-10-01' }, { ref: 'CP-1' }),
    item('c2', 'campagne', 'en_cours', { fin: '2026-11-15' }, { ref: 'CP-2' }),
    // Campagne 1 : t1 réussi, t2 en échec.
    item('x1', 'execution', 'reussie', { cas_test: 't1', campagne: 'c1' }),
    item('x2', 'execution', 'en_echec', { cas_test: 't2', campagne: 'c1' }),
    // Campagne 2 : t1 réussi, t2 à exécuter, t3 abandonné.
    item('x3', 'execution', 'reussie', { cas_test: 't1', campagne: 'c2' }),
    item('x4', 'execution', 'a_executer', { cas_test: 't2', campagne: 'c2' }),
    item('x5', 'execution', 'abandonnee', { cas_test: 't3', campagne: 'c2' }),
    // Anomalies : sur t2 (exécuté dans c1 et c2), une bloquante ouverte, une mineure close ; sur t3 (c2 seulement), une majeure.
    item('a1', 'anomalie', 'ouverte', { cas_test: 't2', gravite: 'bloquante' }),
    item('a2', 'anomalie', 'verifiee', { cas_test: 't2', gravite: 'mineure' }),
    item('a3', 'anomalie', 'ouverte', { cas_test: 't3', gravite: 'majeure' }),
    item('a4', 'anomalie', 'ouverte', { cas_test: 't3' }),
    // Réserves : c1 ouverte et levée ; c2 bloquante ; une sans campagne, venue d'une réunion.
    item('r1', 'reserve', 'ouverte', { campagne: 'c1' }, { createdBy: 'Bruno' }),
    item('r2', 'reserve', 'levee', { campagne: 'c1' }),
    item('r3', 'reserve', 'bloquante', { campagne: 'c2' }),
    item('r4', 'reserve', 'ouverte'),
    item('m1', 'reunion', null),
  ];
}

describe('compteurs par campagne', () => {
  it('états de l’anomalie du Cycle en V : « vérifiée » est-elle close ?', () => {
    // Garde : l'essai suppose l'état « verifiee » de catégorie terminée ou annulée.
    const wf = def.workflows.find((w) => w.key === def.objectTypes.find((t) => t.key === 'anomalie')!.workflow)!;
    expect(['done', 'cancelled']).toContain(wf.states.find((s) => s.key === 'verifiee')?.category);
  });

  it('exécutions : réussies, en échec, à exécuter, abandonnées, sans confondre deux campagnes', () => {
    const o = qualityOverview(def, config, jeu());
    expect(o.campaigns.map((c) => c.ref)).toEqual(['CP-2', 'CP-1']);
    const [c2, c1] = o.campaigns;
    expect(c1!.executions).toEqual({ passed: 1, failed: 1, todo: 0, cancelled: 0, total: 2 });
    expect(c2!.executions).toEqual({ passed: 1, failed: 0, todo: 1, cancelled: 1, total: 3 });
    expect(c1!.executionIds.sort()).toEqual(['x1', 'x2']);
  });

  it('anomalies reliées au cas de test : portée « cas de test, toutes campagnes », dite par `anomalyScope`', () => {
    // Le lien de l'anomalie vise le cas de test, pas une exécution : on ne sait pas dans quelle campagne elle a été ouverte.
    // a1 (sur t2) compte donc dans c1 ET dans c2, qui exécutent toutes deux t2 ; l'écran l'intitule « toutes campagnes ».
    const o = qualityOverview(def, config, jeu());
    expect(o.anomalyScope).toBe('tests');
    const [c2, c1] = o.campaigns;
    expect(c1!.anomalies.open).toBe(1);
    expect(c1!.anomalies.bySeverity.filter((s) => s.count > 0)).toEqual([{ key: 'bloquante', label: 'Bloquante', count: 1 }]);
    expect(c2!.anomalies.open).toBe(3);
    // Le total du projet compte chaque anomalie une seule fois.
    expect(o.anomalies.open).toBe(3);
    expect(o.anomalies.bySeverity).toEqual([
      { key: 'bloquante', label: 'Bloquante', count: 1 },
      { key: 'majeure', label: 'Majeure', count: 1 },
      { key: 'mineure', label: 'Mineure', count: 0 },
      { key: null, label: 'Gravité non renseignée', count: 1 },
    ]);
    // Les anomalies listées sous chaque nombre sont celles qu'il compte.
    for (const s of o.anomalies.bySeverity) expect(o.openAnomalies.filter((a) => a.severity === s.key)).toHaveLength(s.count);
    expect(o.openAnomalies.map((a) => a.item.id)).not.toContain('a2');
  });

  it('réserves : ouvertes, bloquantes, levées ; origine campagne et réunion ; auteur', () => {
    const o = qualityOverview(def, config, jeu(), [link('r4', 'm1', 'produced_by'), link('r1', 'm1', 'relates')]);
    const [c2, c1] = o.campaigns;
    expect(c1!.reserves).toEqual({ open: 1, blocked: 0, lifted: 1, cancelled: 0 });
    expect(c2!.reserves).toEqual({ open: 0, blocked: 1, lifted: 0, cancelled: 0 });
    expect(o.reserveCounts).toEqual({ open: 2, blocked: 1, lifted: 1, cancelled: 0 });
    const r1 = o.reserves.find((r) => r.id === 'r1')!;
    expect(r1).toMatchObject({ campaignId: 'c1', meetingIds: [], createdBy: 'Bruno', stateLabel: 'Ouverte' });
    expect(o.reserves.find((r) => r.id === 'r4')).toMatchObject({ campaignId: null, meetingIds: ['m1'] });
  });

  it('éléments supprimés ignorés ; sans exécutions déclarées, compteurs vides', () => {
    const items = jeu().map((i) => (i.id === 'x2' ? { ...i, deletedAt: '2026-11-02T00:00:00.000Z' } : i));
    expect(qualityOverview(def, config, items).campaigns[1]!.executions.total).toBe(1);
    const onlyCampaigns = { campaigns: config.campaigns, reserves: config.reserves };
    expect(qualityOverview(def, onlyCampaigns, jeu()).campaigns[0]!.executions).toEqual({ passed: 0, failed: 0, todo: 0, cancelled: 0, total: 0 });
  });

  it('anomalie reliée à une exécution : comptée dans la campagne de cette exécution seulement', () => {
    const d = methodeRecette('x', null);
    d.objectTypes.find((t) => t.key === 'anomalie')!.fields.push({ key: 'execution', label: 'Exécution', type: 'reference', refType: 'execution' });
    const cfg = resolveQualityConfig({ ...d, modules: { ...d.modules, quality: { ...config, anomalies: { typeKey: 'anomalie', linkField: 'execution', severityField: 'gravite' } } } }).config!;
    const items = [...jeu().filter((i) => i.typeKey !== 'anomalie'), item('a9', 'anomalie', 'ouverte', { execution: 'x2', gravite: 'majeure' })];
    const o = qualityOverview(d, cfg, items);
    expect(o.anomalyScope).toBe('campaign');
    const [c2, c1] = o.campaigns;
    expect(c1!.anomalies.open).toBe(1);
    expect(c2!.anomalies.open).toBe(0);
  });

  it('anomalie reliée à une exécution : jamais comptée par le cas de test dans une autre campagne', () => {
    const d = methodeRecette('x', null);
    d.objectTypes.find((t) => t.key === 'anomalie')!.fields.push({ key: 'execution', label: 'Exécution', type: 'reference', refType: 'execution' });
    const cfg = resolveQualityConfig({ ...d, modules: { ...d.modules, quality: { ...config, anomalies: { typeKey: 'anomalie', linkField: 'execution', severityField: 'gravite' } } } }).config!;
    // Champ rempli par erreur avec l'identifiant d'un cas de test (t2, exécuté dans c1 et c2) : rien n'est compté par campagne.
    const items = [...jeu().filter((i) => i.typeKey !== 'anomalie'), item('a9', 'anomalie', 'ouverte', { execution: 't2', gravite: 'majeure' })];
    const [c2, c1] = qualityOverview(d, cfg, items).campaigns;
    expect(c1!.anomalies.open).toBe(0);
    expect(c2!.anomalies.open).toBe(0);
  });

  it('campagne sans date de fin : rangée par sa date de début', () => {
    const items = [...jeu(), item('c3', 'campagne', 'en_cours', { debut: '2026-11-17' }, { ref: 'CP-3' }), item('c4', 'campagne', 'en_cours', {}, { ref: 'CP-4' })];
    // CP-3 (début 17/11, sans fin) passe avant CP-2 (fin 15/11) ; CP-4, sans aucune date, en dernier.
    expect(qualityOverview(def, config, items).campaigns.map((c) => c.ref)).toEqual(['CP-3', 'CP-2', 'CP-1', 'CP-4']);
  });

  it('déterministe : même entrée, même sortie, entrée non modifiée', () => {
    const items = jeu();
    const snapshot = JSON.stringify(items);
    expect(qualityOverview(def, config, items)).toEqual(qualityOverview(def, config, [...items].reverse()));
    expect(JSON.stringify(items)).toBe(snapshot);
  });
});
