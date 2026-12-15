/**
 * Mandat D-288, tranche X-Q (CH-RA, CH-TR, S22, S23) — noyau pur des chaînes :
 * - risque → action de traitement et risque réalisé → problème, lus dans les deux sens par le lien `relates` ;
 * - propositions de texte reprises du risque ou de l'exécution, sans rien inventer (ni personne, ni échéance, ni état) ;
 * - exécutions en échec, brouillon de réserve, réserves bloquantes d'une campagne (garde du procès-verbal) ;
 * - `pvDialogProps` identique sans réserve bloquante ; matrice : réserves et actions reliées à une exécution comptées.
 * Données fictives (fixtures RAID et BAO-14).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Item, Link } from '../../src/core/contracts/entities';
import { resolveQualityConfig } from '../../src/core/quality/config';
import { failedExecutions, linkedOnlyReserves, linkedReserveCounts, pvBlockingReserves, pvRefusalNote, reserveDraft } from '../../src/core/quality/chains';
import { pvDialogProps } from '../../src/core/quality/proces-verbal';
import { traceabilityMatrix } from '../../src/core/quality/traceability';
import { resolveRaidConfig } from '../../src/core/raid/config';
import { actionDraft, CHAIN_LINK_KIND, computeTreatments, problemDraft, riskMeasures, treatmentTypes } from '../../src/core/raid/treatments';
import { item as q, link } from '../fixtures/bao14/items';
import { methodePV, methodeRecette } from '../fixtures/bao14/methode';
import { raidItems, raidMethod, item as r } from '../fixtures/raid/projet';

const rlink = (id: string, fromId: string, toId: string, kind = 'relates'): Link => ({ id, projectId: 'p1', fromId, toId, kind, createdAt: '2026-11-01T00:00:00.000Z', createdBy: 'Essai' });

describe('RAID : traitements dans les deux sens', () => {
  const def = raidMethod(true);
  const state = resolveRaidConfig(def);
  const items = raidItems();

  it('genre de lien : `relates` (lien simple existant), défini une seule fois pour l’écriture et pour la lecture', () => {
    expect(CHAIN_LINK_KIND).toBe('relates');
    // Relecture X-Q : une seule source (`core/raid/treatments.ts`) ; l'écriture (geste commun) et les lectures (RAID, recette) l'importent.
    const src = (f: string) => readFileSync(join(__dirname, '../../src', f), 'utf8');
    expect(src('core/raid/treatments.ts').match(/'relates'/g)).toHaveLength(1);
    for (const f of ['core/quality/chains.ts', 'renderer/components/linked-create.tsx', 'renderer/features/raid/raid-data.ts']) {
      expect(src(f)).not.toContain("'relates'");
      expect(src(f)).toContain('CHAIN_LINK_KIND');
    }
  });

  it('types proposés : actions (trait « action ») et problèmes (types cochés au Studio)', () => {
    const t = treatmentTypes(def, state);
    expect(t.actions.map((x) => x.key)).toEqual(['action']);
    expect(t.problems.map((x) => x.key)).toEqual(['probleme']);
  });

  it('action ↔ risque et problème ↔ risque, quel que soit le sens du lien ; autres genres et éléments supprimés ignorés', () => {
    const links = [
      rlink('l1', 'id-A-1', 'id-RQ-1'),
      rlink('l2', 'id-RQ-1', 'id-A-2'), // sens inverse : compté aussi
      rlink('l3', 'id-PB-1', 'id-RQ-1'),
      rlink('l4', 'id-A-3', 'id-RQ-2', 'depends_on'), // autre genre : ignoré
      rlink('l5', 'id-A-5', 'id-RQ-2'), // action supprimée : ignorée
      rlink('l6', 'id-D-1', 'id-RQ-2'), // décision : ni action ni problème
    ];
    const t = computeTreatments(def, state, items, links);
    expect(t.byRisk.get('id-RQ-1')!.actions.map((a) => [a.ref, a.linkId])).toEqual([
      ['A-1', 'l1'],
      ['A-2', 'l2'],
    ]);
    expect(t.byRisk.get('id-RQ-1')!.problems.map((a) => a.ref)).toEqual(['PB-1']);
    expect(t.byRisk.get('id-RQ-2')).toEqual({ actions: [], problems: [], assumptions: [] });
    expect(t.risksOf.get('id-A-1')!.map((x) => x.ref)).toEqual(['RQ-1']);
    expect(t.risksOf.get('id-A-2')!.map((x) => x.ref)).toEqual(['RQ-1']);
    expect(t.risksOf.get('id-PB-1')!.map((x) => x.ref)).toEqual(['RQ-1']);
    expect(t.risksOf.has('id-A-3')).toBe(false);
    expect(t.risksOf.has('id-A-5')).toBe(false);
  });

  it('copie partielle : un élément de copie n’est jamais une ligne réelle (comme la vue RAID)', () => {
    const copy = [...items, r('action', 'A-9', 'Copie', 'a_faire', {}, { copy: true } as Partial<Item>)];
    const t = computeTreatments(def, state, copy, [rlink('l1', 'id-A-9', 'id-RQ-1')]);
    expect(t.byRisk.get('id-RQ-1')!.actions).toEqual([]);
  });

  it('mesures : champs de traitement déclarés et renseignés (`treatmentFields`), valeurs affichées', () => {
    const risk = r('risque', 'RQ-7', 'Retard', 'identifie', { strategie: 'reduire', plan_traitement: 'Commander plus tôt.', echeance_traitement: '2026-12-10', proprietaire: 'Alice' });
    expect(riskMeasures(def, risk)).toEqual([
      { label: 'Stratégie de traitement', value: 'Réduire' },
      { label: 'Plan de traitement', value: 'Commander plus tôt.' },
      { label: 'Échéance du traitement', value: '10/12/2026' },
    ]);
    expect(riskMeasures(def, r('risque', 'RQ-8', 'Vide', 'identifie', {}))).toEqual([]);
  });

  it('action proposée : titre et description repris du risque ; ni personne, ni échéance, ni priorité préremplies', () => {
    const risk = r('risque', 'RQ-7', 'Retard de livraison', 'identifie', { description: 'Le fournisseur annonce trois semaines.', plan_traitement: 'Commander plus tôt.', proprietaire: 'Alice', echeance_traitement: '2026-12-10' });
    const d = actionDraft(def, risk, 'action');
    expect(d.typeKey).toBe('action');
    expect(d.title).toBe('Traitement du risque RQ-7 : Retard de livraison');
    expect(Object.keys(d.fields)).toEqual(['description']);
    expect(d.fields.description).toBe(['Action de traitement du risque RQ-7 « Retard de livraison ».', 'Mesures du risque :', '- Plan de traitement : Commander plus tôt.', '- Échéance du traitement : 10/12/2026'].join('\n'));
  });

  it('problème proposé (risque réalisé) : titre du risque, description et mesures reprises ; rien d’autre', () => {
    const risk = r('risque', 'RQ-7', 'Retard de livraison', 'en_traitement', { description: 'Le fournisseur annonce trois semaines.', strategie: 'reduire', proprietaire: 'Alice' });
    const d = problemDraft(def, risk, 'probleme');
    expect(d).toEqual({
      typeKey: 'probleme',
      title: 'Retard de livraison',
      fields: { description: ['Risque réalisé : RQ-7 « Retard de livraison ».', 'Le fournisseur annonce trois semaines.', 'Mesures du risque :', '- Stratégie de traitement : Réduire'].join('\n') },
    });
  });

  it('sans mesure ni description : la seule ligne d’origine, jamais un texte inventé ; type sans rôle « description » : aucun champ', () => {
    const risk = r('risque', 'RQ-9', 'Météo', 'identifie', {});
    expect(problemDraft(def, risk, 'probleme').fields).toEqual({ description: 'Risque réalisé : RQ-9 « Météo ».' });
    const bare = structuredClone(def);
    delete bare.objectTypes.find((t) => t.key === 'action')!.roles!.description;
    expect(actionDraft(bare, risk, 'action').fields).toEqual({});
  });

  it('titre borné à 500 caractères', () => {
    const risk = r('risque', 'RQ-1', 'x'.repeat(600), 'identifie', {});
    expect(actionDraft(def, risk, 'action').title).toHaveLength(500);
    expect(problemDraft(def, risk, 'probleme').title).toHaveLength(500);
  });
});

describe('Recette : exécutions en échec, réserve proposée, réserves bloquantes', () => {
  const def = methodeRecette();
  const config = resolveQualityConfig(def).config!;
  const items = (): Item[] => [
    q('c1', 'campagne', 'en_cours', { fin: '2031-10-31' }, { ref: 'CP-1', title: 'Recette 1' }),
    q('c2', 'campagne', 'en_cours', { fin: '2031-09-30' }, { ref: 'CP-2', title: 'Recette 2' }),
    q('t1', 'cas_test', 'a_executer', {}, { ref: 'CT-1', title: 'Connexion' }),
    q('x1', 'execution', 'en_echec', { cas_test: 't1', campagne: 'c1' }, { ref: 'EXE-1', title: 'Contre-test connexion' }),
    q('x2', 'execution', 'reussie', { cas_test: 't1', campagne: 'c2' }, { ref: 'EXE-2' }),
    q('x3', 'execution', 'en_echec', { cas_test: 't1', campagne: 'c2' }, { ref: 'EXE-3', deletedAt: '2026-11-02T00:00:00.000Z' }),
    // Relecture X-Q : une exécution « à exécuter » et une « abandonnée » ne sont jamais « en échec ».
    q('x4', 'execution', 'a_executer', { cas_test: 't1', campagne: 'c1' }, { ref: 'EXE-4' }),
    q('x5', 'execution', 'abandonnee', { cas_test: 't1', campagne: 'c1' }, { ref: 'EXE-5' }),
    q('r1', 'reserve', 'ouverte', { campagne: 'c1' }, { ref: 'RS-1' }),
    q('r2', 'reserve', 'bloquante', { campagne: 'c1' }, { ref: 'RS-2' }),
    q('r3', 'reserve', 'levee', { campagne: 'c1' }, { ref: 'RS-3' }),
    q('r4', 'reserve', 'bloquante', { campagne: 'c2' }, { ref: 'RS-4' }),
    q('r5', 'reserve', 'bloquante', {}, { ref: 'RS-5' }),
  ];

  it('exécutions en échec : état « en échec » déclaré, supprimées écartées ; réserves reliées par `relates` (deux sens)', () => {
    expect(items().filter((i) => i.typeKey === 'execution' && i.deletedAt === null).map((i) => i.state)).toEqual(['en_echec', 'reussie', 'a_executer', 'abandonnee']);
    const f = failedExecutions(def, config, items(), [link('r1', 'x1', 'relates'), link('x1', 'r3', 'relates'), link('r2', 'x1', 'depends_on')]);
    expect(f.map((x) => [x.ref, x.testId, x.campaignId])).toEqual([['EXE-1', 't1', 'c1']]);
    expect(f[0]!.reserves.map((x) => [x.ref, x.status])).toEqual([
      ['RS-1', 'open'],
      ['RS-3', 'lifted'],
    ]);
  });

  it('liens non lus (`null`) : la liste des réserves reliées reste vide et le résultat le dit', () => {
    const f = failedExecutions(def, config, items(), null);
    expect(f[0]!.reserves).toEqual([]);
    expect(f[0]!.linksRead).toBe(false);
  });

  it('sans exécutions déclarées : aucune ligne', () => {
    const { executions: _e, anomalies: _a, ...rest } = config;
    expect(failedExecutions(def, rest, items(), [])).toEqual([]);
  });

  it('réserve proposée : titre repris de l’exécution, campagne remplie par le champ déclaré ; aucun état, aucune autre valeur', () => {
    const x1 = items().find((i) => i.id === 'x1')!;
    expect(reserveDraft(def, config, x1)).toEqual({ typeKey: 'reserve', title: 'Échec de EXE-1 : Contre-test connexion', fields: { campagne: 'c1' }, campaignLinked: true });
  });

  it('méthode sans `campaignField` : réserve sans campagne, et le brouillon le dit (`campaignLinked: false`)', () => {
    const x1 = items().find((i) => i.id === 'x1')!;
    const cfg = { ...config, reserves: { typeKey: 'reserve' } };
    expect(reserveDraft(def, cfg, x1)).toEqual({ typeKey: 'reserve', title: 'Échec de EXE-1 : Contre-test connexion', fields: {}, campaignLinked: false });
    expect(reserveDraft(def, { ...config, reserves: undefined }, x1)).toBeNull();
  });

  it('réserves bloquantes d’une campagne : état marqué `blocked`, ni ouvert, ni levé, ni d’une autre campagne', () => {
    expect(pvBlockingReserves(def, config, items(), 'c1').map((i) => i.ref)).toEqual(['RS-2']);
    expect(pvBlockingReserves(def, config, items(), 'c2').map((i) => i.ref)).toEqual(['RS-4']);
  });

  it('réserve sans campagne reliée à une exécution de la campagne : comptée ; levée : jamais comptée', () => {
    const links = [link('r5', 'x1', 'relates'), link('x1', 'r3', 'relates')];
    expect(pvBlockingReserves(def, config, items(), 'c1', links).map((i) => i.ref)).toEqual(['RS-2', 'RS-5']);
    const lifted = items().map((i) => (i.id === 'r2' || i.id === 'r5' ? { ...i, state: 'levee' } : i));
    expect(pvBlockingReserves(def, config, lifted, 'c1', links)).toEqual([]);
  });

  it('réserves reliées seulement par lien (hors champ de campagne) : listées et comptées à part, une seule règle avec la garde', () => {
    const cfg = { ...config, reserves: { typeKey: 'reserve' } };
    const links = [link('r5', 'x1', 'relates'), link('x1', 'r3', 'relates'), link('r1', 'c1', 'relates'), link('r4', 'x2', 'relates')];
    // Sans champ de campagne : aucune réserve n'est « de la campagne » ; celles reliées à c1 ou à l'une de ses exécutions comptent.
    expect(linkedOnlyReserves(def, cfg, items(), 'c1', links).map((i) => i.ref)).toEqual(['RS-1', 'RS-3', 'RS-5']);
    expect(linkedReserveCounts(def, cfg, items(), 'c1', links)).toEqual({ open: 1, blocked: 1 });
    expect(pvBlockingReserves(def, cfg, items(), 'c1', links).map((i) => i.ref)).toEqual(['RS-5']);
    // Avec le champ : une réserve déjà de la campagne n'est pas comptée deux fois.
    expect(linkedOnlyReserves(def, config, items(), 'c1', links).map((i) => i.ref)).toEqual(['RS-5']);
    expect(linkedReserveCounts(def, config, items(), 'c1', links)).toEqual({ open: 0, blocked: 1 });
    expect(linkedReserveCounts(def, config, items(), 'c1', [])).toEqual({ open: 0, blocked: 0 });
  });

  it('phrase du refus : nombre accordé et références', () => {
    const b = pvBlockingReserves(def, config, items(), 'c1', [link('r5', 'x1', 'relates')]);
    expect(pvRefusalNote(b)).toBe('2 réserves bloquantes ouvertes (RS-2, RS-5) : ce procès-verbal ne peut pas être favorable. La décision de refus ou d’ajournement reste à écrire par la personne.');
    expect(pvRefusalNote(b.slice(0, 1))).toBe('1 réserve bloquante ouverte (RS-2) : ce procès-verbal ne peut pas être favorable. La décision de refus ou d’ajournement reste à écrire par la personne.');
  });
});

describe('procès-verbal : sortie identique sans réserve bloquante', () => {
  const def = methodePV();
  const config = resolveQualityConfig(def).config!;
  const items = [q('c1', 'campagne', 'en_cours', {}, { ref: 'CP-1', title: 'Recette 1' }), q('r2', 'reserve', 'bloquante', { campagne: 'c1' }, { ref: 'RS-2' })];
  const base = { def, config, items, campaign: items[0]!, templates: [], docTypes: ['document'], bindings: null };

  it('`blocking` absent ou vide : même résultat qu’avant', () => {
    const before = pvDialogProps(base);
    expect(pvDialogProps({ ...base, blocking: [] })).toEqual(before);
    expect(pvDialogProps({ ...base, blocking: undefined })).toEqual(before);
  });

  it('avec réserves bloquantes : la phrase du refus vient d’abord, le reste est inchangé', () => {
    const before = pvDialogProps(base);
    const after = pvDialogProps({ ...base, blocking: [items[1]!] });
    expect(after.restrictNotes).toEqual([pvRefusalNote([items[1]!]), ...before.restrictNotes]);
    expect(after.restrictLists).toEqual(before.restrictLists);
    expect(after.templateId).toBe(before.templateId);
  });
});

describe('matrice : réserves et actions reliées à une exécution', () => {
  const def = methodeRecette();
  const config = resolveQualityConfig(def).config!;
  const jeu = () => [
    q('e1', 'exigence', 'validee', {}, { ref: 'EX-1' }),
    q('e2', 'exigence', 'validee', {}, { ref: 'EX-2' }),
    q('t2', 'cas_test', 'en_echec', { exigence: 'e1' }, { ref: 'CT-2' }),
    q('c_old', 'campagne', 'terminee', { fin: '2026-10-31' }, { ref: 'CP-9' }),
    q('x3', 'execution', 'en_echec', { cas_test: 't2', campagne: 'c_old' }, { ref: 'EXE-3' }),
    q('r9', 'reserve', 'ouverte', {}, { ref: 'RS-9' }),
    q('act9', 'action', 'a_faire', {}, { ref: 'A-9' }),
  ];

  it('une réserve et une action reliées à l’exécution x3 sont comptées dans la ligne de EX-1, pas ailleurs', () => {
    const m = traceabilityMatrix(def, config, jeu(), [link('r9', 'x3', 'relates'), link('x3', 'act9', 'relates')]);
    const ex1 = m.rows.find((x) => x.ref === 'EX-1')!;
    expect(ex1.reserveIds).toEqual(['r9']);
    expect(ex1.actionIds).toEqual(['act9']);
    const ex2 = m.rows.find((x) => x.ref === 'EX-2')!;
    expect(ex2.reserveIds).toEqual([]);
    expect(ex2.actionIds).toEqual([]);
  });
});
