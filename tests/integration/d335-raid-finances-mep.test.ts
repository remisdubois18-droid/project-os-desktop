/**
 * Audit EP-10 (D-335), par l'API réelle :
 *  - US-036 cas limite : 10 000 € commandés saisis sur la ligne, une commande de 12 000 € liée → le commandé compté est celui de la
 *    commande (12 000), le total du projet est la somme des pièces, et l'écart avec la saisie est dit sur la ligne ;
 *  - US-037 : une liste à cocher se pose sur une mise en production (type jalon de la méthode simple 1.8.0) ;
 *  - US-035 : une hypothèse invalidée devient un risque relié (geste « Transformer en risque » = création + lien `relates`).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BudgetSummary, FinanceConfig } from '../../src/core/contracts/api/finance';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { linkedPiecesText } from '../../src/core/finance/budget';
import { withRecommendedProcurement } from '../../src/core/procurement';
import { resolveRaidConfig } from '../../src/core/raid';
import { computeTreatments } from '../../src/core/raid/treatments';
import { simpleMethod } from '../../src/core/methods/builtin';
import { passerCommande } from '../helpers/achats';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env.cleanup());

async function start() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  return app;
}

describe('D-335 — budget : les pièces liées font foi (US-036)', () => {
  it('10 000 € commandés saisis, commande liée de 12 000 € : 12 000 comptés, écart dit sur la ligne, total = somme des pièces', async () => {
    const app = await start();
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.3.0' }, key: 'test.d335', name: 'Méthode D-335' });
    const def: MethodDefinition = withRecommendedProcurement(withRecommendedFinance(draft.definition));
    (def.modules!.finance as FinanceConfig).budget!.types[0]!.dateField = 'date_commande';
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    const projectId = (await app.call('projects.create', { name: 'Refonte', code: 'PRJ', methodKey: draft.key })).id;
    const ligne = await app.call('items.create', { projectId, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 15000, montant_engage: 10000, date_commande: '2026-03-01' } } as never);
    const commande = await app.call('items.create', { projectId, typeKey: 'commande', title: 'Commande des licences', fields: { ligne_budgetaire: ligne.id, montant: 12000, date_piece: '2026-03-10' } } as never);
    await passerCommande((m, q) => app.call(m as never, q as never), commande.id);

    const b: BudgetSummary = await app.call('finance.budget', { projectId });
    const line = b.lines.find((l) => l.id === ligne.id)!;
    expect(line.committed).toBe(12000);
    expect(line.linked?.counted).toEqual({ committed: true, paid: false });
    expect(line.linked?.entered).toEqual({ committed: 10000, actual: null });
    expect(b.totals.committed).toBe(12000);
    // L'écart entre la saisie et les pièces reste visible sur la ligne, sans bloquer.
    const said = linkedPiecesText(line, (n) => `${n} €`);
    expect(said?.explanation).toContain('les pièces liées comptent à leur place');
    expect(said?.gap).toContain('commandé compté d’après les commandes liées 12000 € (saisi sur la ligne 10000 €, non compté)');
  });
});

describe('D-335 — mise en production et hypothèses (méthode simple 1.8.0)', () => {
  it('liste à cocher sur une mise en production ; hypothèse invalidée transformée en risque relié', async () => {
    const app = await start();
    const p = await app.call('projects.create', { name: 'Bascule messagerie', methodKey: 'builtin.simple', methodVersion: '1.8.0' });
    expect(p.methodVersion).toBe('1.8.0');

    const mep = await app.call('items.create', { projectId: p.id, typeKey: 'mise_en_production', title: 'Bascule de la messagerie', fields: { debut: '2027-03-06' } } as never);
    const list = await app.call('checklist.addList', { itemId: mep.id, title: 'Avant la bascule' });
    const listId = list.lists.find((l) => l.title === 'Avant la bascule')!.id;
    await app.call('checklist.add', { itemId: mep.id, text: 'Plan de retour arrière validé', listId });
    expect(await app.call('checklist.list', { itemId: mep.id })).toMatchObject({ total: 1, done: 0 });

    const hyp = await app.call('items.create', { projectId: p.id, typeKey: 'hypothese', title: 'Le débit réseau suffit', fields: {} } as never);
    const invalidee = await app.call('items.transition', { id: hyp.id, rev: hyp.rev, to: 'invalidee', comment: 'Mesure du 12/01 : débit insuffisant.' });
    expect(invalidee.state).toBe('invalidee');
    const risque = await app.call('items.create', { projectId: p.id, typeKey: 'risque', title: hyp.title, fields: {} } as never);
    await app.call('links.create', { projectId: p.id, fromId: hyp.id, toId: risque.id, kind: 'relates' });

    const items = await app.call('items.list', { projectId: p.id });
    const links = await app.call('links.list', { projectId: p.id });
    const t = computeTreatments(simpleMethod, resolveRaidConfig(simpleMethod), items, links);
    expect(t.byRisk.get(risque.id)?.assumptions.map((a) => a.id)).toEqual([hyp.id]);
  });
});
