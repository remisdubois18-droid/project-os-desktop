/**
 * Registres complétés (D-570, D-572 à D-574 ; UC-17, UC-19, UC-09) sur l'API réelle et la méthode fournie : remplacement d'une décision lu par
 * le registre, réserves d'un livrable validé en un seul lot, export des quatre registres, risques et opportunités du rapport d'un point.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { docxAdapter } from '../../src/backend/modules/documents/docx';
import { pptxAdapter } from '../../src/backend/modules/documents/pptx';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import { answerDeliverable, type AnswerCall } from '../../src/core/deliverables/answer';
import { resolveDeliverablesConfig } from '../../src/core/deliverables/config';
import { deliverableRows, deliverableSteps } from '../../src/core/deliverables/follow-up';
import { plainRisksTable } from '../../src/core/documents/register-print';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

const TODAY = '2031-02-01';
let env: TestEnv;
let app: BackendApp;
let printer: FakePrinter;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Nouveau site', code: 'SITE', methodKey: 'builtin.phases', fields: { enveloppe_budgetaire: 10_000 } })).id;
});
afterEach(() => env.cleanup());

const creer = (typeKey: string, title: string, fields: FieldValues = {}): Promise<Item> => app.call('items.create', { projectId, typeKey, title, fields });
const passer = (i: Item, to: string, comment?: string): Promise<Item> => app.call('items.transition', { id: i.id, rev: i.rev, to, ...(comment ? { comment } : {}) });
const exporter = (register: 'risks' | 'decisions' | 'changes' | 'deliverables', format: 'pdf' | 'xlsx' = 'pdf', overwrite = false) =>
  app.call('documents.exportRegister', { projectId, register, today: TODAY, format, targetPath: join(env.root, `${register}.${format}`), overwrite });
const html = () => printer.calls.at(-1)!.html;

describe('décision remplacée', () => {
  it('l’ancienne reste valable tant que la nouvelle est à prendre, puis elle est dite remplacée sans être modifiée', async () => {
    const old = await passer(await creer('decision', 'Hébergement interne', { motif: 'Coût', decideur: 'Camille', date_decision: '2031-01-10' }), 'prise', 'Comité');
    const next = await creer('decision', 'Hébergement externe', { motif: 'Panne', decideur: 'Camille', date_decision: '2031-01-20' });
    await app.call('links.create', { projectId, fromId: next.id, toId: old.id, kind: 'supersedes' });
    const lire = async () => (await app.call('decisions.register', { projectId })).entries.find((e) => e.ref === old.ref)!;
    expect((await lire()).followUp).toMatchObject({ replacing: [{ ref: next.ref }], replacedBy: [] });
    await passer(next, 'prise', 'Comité');
    const after = await lire();
    expect(after.followUp).toMatchObject({ replacing: [], replacedBy: [{ ref: next.ref }] });
    expect(after.outcome).toBe('taken');
    expect((await app.call('items.get', { id: old.id })).rev).toBe(old.rev);
  });
});

describe('livrable remis, refusé, puis validé avec réserves', () => {
  it('garde chaque remise et crée une réserve par ligne, reliée au livrable', async () => {
    const def = (await app.call('projects.get', { id: projectId })).method.definition;
    const cfg = resolveDeliverablesConfig(def).config!.types[0]!;
    const call: AnswerCall = (m, params) => app.call(m, params as never) as never;
    let l = await passer(await creer('livrable', 'Maquette', { echeance: '2031-01-25' }), 'a_valider');
    await answerDeliverable(call, def, l, cfg, 'refuse', 'Couleurs à revoir');
    l = await app.call('items.get', { id: l.id });
    expect(l.state).toBe('en_redaction');
    l = await passer(l, 'a_valider');
    // Une puce seule n'est pas une réserve : rien n'est validé.
    await expect(answerDeliverable(call, def, l, cfg, 'reserves', '- \n;')).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('items.get', { id: l.id })).state).toBe('a_valider');
    expect(await answerDeliverable(call, def, l, cfg, 'reserves', '- Logo flou\n\n• Texte à relire \n- Logo flou')).toEqual({ reserves: 2 });

    const [items, links, events] = await Promise.all([app.call('items.list', { projectId }), app.call('links.list', { projectId, kind: 'reserve_on' }), app.call('history.list', { entityId: l.id, kinds: ['item'] })]);
    const [row] = deliverableRows(def, resolveDeliverablesConfig(def).config, items, links, TODAY);
    expect(row).toMatchObject({ status: 'accepted', late: 0 });
    expect(row!.reserves.map((r) => [r.title, r.done])).toEqual([['Logo flou', false], ['Texte à relire', false]]);
    expect(deliverableSteps(cfg, events).map((s) => [s.kind, s.comment])).toEqual([
      ['accepted', 'Validé avec réserves : - Logo flou\n\n• Texte à relire \n- Logo flou'],
      ['submitted', null],
      ['refused', 'Couleurs à revoir'],
      ['submitted', null],
    ]);
    await exporter('deliverables');
    expect(html()).toContain('Logo flou (à lever)');
    expect(html()).toContain('1 validé sur 1');
  });
});

describe('export d’un registre', () => {
  it('registre vide : refusé, aucun fichier', async () => {
    for (const r of ['risks', 'decisions', 'changes', 'deliverables'] as const) {
      await expect(exporter(r)).rejects.toMatchObject({ code: 'VALIDATION' });
      expect(existsSync(join(env.root, `${r}.pdf`))).toBe(false);
    }
  });

  it('un risque que la méthode ne cote pas est exporté sans niveau, jamais tu', () => {
    const def = structuredClone(phasesMethod);
    delete def.modules;
    const type = def.objectTypes.find((t) => t.traits.includes('risk'))!;
    const item = { id: 'r', typeKey: type.key, ref: 'R-1', title: 'Retard fournisseur', state: def.workflows.find((w) => w.key === type.workflow)!.states[0]!.key, fields: {} } as Item;
    expect(plainRisksTable(def, type, [item])).toMatchObject({ heading: expect.stringContaining('sans niveau'), rows: [['R-1', 'Retard fournisseur', expect.any(String), '—']] });
  });

  it('écrit les risques, les décisions et les changements avec les mots de l’écran', async () => {
    await creer('risque', 'Retard du prestataire', { probabilite: 'probable', impact: 'fort', cout_si_arrive: 5000 });
    await creer('decision', 'Choix de l’hébergeur', { motif: 'Prix', date_limite: '2031-01-29', options_etudiees: 'Interne ou externe' });
    await creer('changement', 'Paiement en ligne', { justification: 'Demande des usagers', impact_cout: 2500, impact_delai: 14, reponse_avant: '2031-01-31' });
    expect(await exporter('risks')).toMatchObject({ format: 'pdf', rows: 1, tables: 1 });
    expect(html()).toContain('Registre des risques : SITE — Nouveau site');
    expect(html()).toMatch(/5\s000,00 €/);
    await exporter('decisions');
    expect(html()).toContain('en retard de 2 jours de travail');
    expect(html()).toContain('Interne ou externe');
    await exporter('changes');
    expect(html()).toMatch(/12\s500,00 €/);
    // Demandée pour le vendredi, lue le samedi : aucun jour de travail n'est passé.
    expect(html()).toContain('(en retard)');
    // D-620 : la même personne compte en jours du calendrier.
    await app.call('ui.setPreferences', { scope: 'late', data: { format: 'project-os/ui-late', version: 1, unit: 'calendar' } });
    await exporter('decisions', 'pdf', true);
    expect(html()).toContain('en retard de 3 jours)');
    await exporter('changes', 'pdf', true);
    expect(html()).toContain('en retard de 1 jour)');
    const x = await exporter('changes', 'xlsx');
    expect(readFileSync(x.path).subarray(0, 2).toString('latin1')).toBe('PK');
  });

  it('demande reportée au planning sur une action supprimée ensuite : sa hausse reste à reporter au budget, comme à l’écran', async () => {
    let c = await passer(await creer('changement', 'Paiement en ligne', { impact_cout: 2500, impact_delai: 14 }), 'en_instruction');
    c = await passer(c, 'approuvee', 'Accordé');
    const action = await creer('action', 'Installer');
    await app.call('links.create', { projectId, fromId: c.id, toId: action.id, kind: 'changes.reported' });
    await app.call('items.delete', { id: action.id, rev: action.rev });
    await exporter('changes');
    expect(html()).toMatch(/12\s500,00 €/);
  });

  it('demande approuvée : le statut est écrit une fois', async () => {
    const c = await creer('changement', 'Paiement en ligne', { justification: 'Demande des usagers', impact_cout: 2500 });
    await passer(await passer(c, 'en_instruction'), 'approuvee', 'Comité');
    await exporter('changes');
    expect(html()).toContain('Approuvée');
    expect(html()).not.toContain('(approuvée)');
  });
});

describe('rapport d’un point (D-570)', () => {
  it('Word et diaporama : une opportunité est dite à part, jamais comptée parmi les risques ouverts', async () => {
    const menace = await creer('risque', 'Retard du prestataire', { nature: 'menace', probabilite: 'probable', impact: 'fort' });
    const chance = await creer('risque', 'Subvention possible', { nature: 'opportunite', probabilite: 'quasi_certain', impact: 'critique' });
    const point = await app.call('report.create', { projectId, reportDate: TODAY, weather: 'watch', weatherNote: '' });
    const cible = { projectId, reportId: point.id, sections: ['risks' as const] };
    const textes = [
      (await docxAdapter.read((await app.call('report.exportWord', { ...cible, targetPath: join(env.root, 'point.docx') })).written.path)).text,
      (await pptxAdapter.read((await app.call('report.exportDeck', { ...cible, targetPath: join(env.root, 'point.pptx') })).written.path)).text,
    ];
    for (const texte of textes) {
      const lignes = texte.split('\n').filter((l) => l.includes(menace.ref) || l.includes(chance.ref));
      expect(lignes).toHaveLength(2);
      expect(lignes[0]).toContain(`${menace.ref} — Retard du prestataire`);
      expect(lignes[1]).toContain(`Opportunité : ${chance.ref} — Subvention possible`);
    }
  });
});
