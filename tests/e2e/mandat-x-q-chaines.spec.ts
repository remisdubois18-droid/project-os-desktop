/**
 * Mandat D-288, tranche X-Q — parcours sur le produit construit (données fictives, dates lointaines) :
 * (a) RAID : risque → « Créer une action de traitement » → « Le risque s’est réalisé » (problème relié, le risque garde son
 *     état) ; colonne « Traitement » dans les deux sens ; application relancée : tout est gardé ;
 * (b) S23 : contre-test en échec → « Ouvrir une réserve » (état initial) → la personne la rend « Bloquante » dans sa fiche →
 *     « Procès-verbal » refusé (panneau d'alerte) → procès-verbal de refus ou d'ajournement (fenêtre de génération, phrase du
 *     refus, aucune décision écrite par le logiciel) → réserve levée → « Procès-verbal » ouvert directement ;
 * (c) projet clôturé puis archivé : aucun bouton de chaîne (RAID et Recette) ;
 * (d) méthode sans champ de campagne des réserves : la réserve n'est reliée que par un lien à l'exécution ; le tableau des
 *     campagnes le dit à côté du compte, et « Procès-verbal » est refusé (garde câblée sur les liens lus).
 * (a) attend la relecture des liens avant de vérifier la confirmation et de cliquer « Annuler » à l'écran (relecture X-Q).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { methodePV, PV_BINDINGS } from '../fixtures/bao14/methode';
import { raidMethod } from '../fixtures/raid/projet';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}
type ItemLite = { id: string; ref: string; rev: number; state: string | null; deletedAt: string | null; typeKey: string; title: string; fields: Record<string, unknown> };
type LinkLite = { fromId: string; toId: string; kind: string };

async function espace(page: Page, s: ReturnType<typeof sandbox>, nom: string): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill(nom);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, nom));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
}

async function methodeRaid(page: Page, key: string): Promise<void> {
  const draft = await api<{ key: string; version: string }>(page, 'methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key, name: 'Méthode RAID X-Q' });
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: { ...raidMethod(true), key: draft.key, version: draft.version, name: 'Méthode RAID X-Q' } });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
}

test('(a) RAID : risque → action de traitement → risque réalisé, application relancée', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  await espace(page, s, 'Chaines RAID');
  await methodeRaid(page, 'test.xq.raid');
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Chantier fictif', methodKey: 'test.xq.raid' })).id;
  const risk = await api<ItemLite>(page, 'items.create', {
    projectId,
    typeKey: 'risque',
    title: 'Retard de livraison',
    fields: { description: 'Le fournisseur annonce trois semaines.', strategie: 'reduire', plan_traitement: 'Commander deux semaines plus tôt.' },
  });

  await ouvrirProjet(page, 'Chantier fictif');
  await ongletProjet(page, 'Risques et points ouverts', { exact: true });
  const risks = page.locator('[data-raid-section="risks"]');
  // D3 : la colonne « Traitement » est dans le tableau replié « Voir la cotation et le traitement de chaque risque ».
  await risks.getByText('Voir la cotation et le traitement de chaque risque').click();
  await expect(risks.getByRole('columnheader', { name: 'Traitement', exact: true })).toBeVisible();
  const row = risks.locator(`tr[data-risk-detail="${risk.ref}"]`);
  await expect(row.locator('[data-raid="traitement"]')).toContainText('Aucun traitement relié');

  await row.getByRole('button', { name: `Créer une action de traitement pour ${risk.ref}` }).click();
  await expect(row.getByRole('status').first()).toContainText(`créé et relié à ${risk.ref}`);
  const action = (await api<ItemLite[]>(page, 'items.list', { projectId })).find((i) => i.typeKey === 'action')!;
  expect(action.title).toBe(`Traitement du risque ${risk.ref} : Retard de livraison`);
  expect(String(action.fields.description)).toContain('Commander deux semaines plus tôt.');
  expect(action.fields.responsable ?? null).toBeNull();
  expect(action.fields.echeance ?? null).toBeNull();
  await expect(row.locator('[data-raid="traitement"]')).toContainText(`${action.ref} ${action.title}`);
  // D3 : plus de section « Actions » dans le RAID (les actions se suivent dans « Tâches »).
  await expect(page.locator('[data-raid-section="actions"]')).toHaveCount(0);

  // « Le risque s’est réalisé » : on attend la relecture des liens (le problème apparaît dans la colonne et dans la section
  // Problèmes), puis on vérifie que la confirmation, la phrase et « Annuler » sont toujours à l'écran (relecture X-Q, S22).
  const cell = row.locator('[data-raid="traitement"]');
  const realized = cell.locator('.linked-create').nth(1);
  const realizedButton = row.getByRole('button', { name: `${risk.ref} : le risque s’est réalisé` });
  await realizedButton.click();
  const problemOf = async (n: number) => {
    await expect.poll(async () => (await api<ItemLite[]>(page, 'items.list', { projectId })).filter((i) => i.typeKey === 'probleme').length).toBe(n);
    return (await api<ItemLite[]>(page, 'items.list', { projectId })).filter((i) => i.typeKey === 'probleme').at(-1)!;
  };
  let problem = await problemOf(1);
  await expect(page.locator(`[data-raid-section="problems"] tr[data-item-ref="${problem.ref}"]`)).toContainText(`Risque d’origine : ${risk.ref}`);
  await expect(cell).toContainText(`Risque réalisé : ${problem.ref} ${problem.title}`);
  await expect(realized).toContainText(`Élément ${problem.ref} créé et relié à ${risk.ref}. Le risque garde son état`);
  await expect(realized.getByRole('button', { name: `Ouvrir ${problem.ref}` })).toBeVisible();
  await expect(realizedButton).toHaveCount(0);
  expect(problem.title).toBe('Retard de livraison');
  expect(String(problem.fields.description)).toContain('Stratégie de traitement : Réduire');
  expect((await api<ItemLite>(page, 'items.get', { id: risk.id })).state).toBe(risk.state);

  // « Annuler » à l'écran : le problème va à la corbeille (restaurable), le lien est retiré, le risque est inchangé ; le geste revient.
  await realized.getByRole('button', { name: 'Annuler' }).click();
  await expect(realized).toContainText(`Élément ${problem.ref} mis à la corbeille (restaurable) ; 1 lien retiré.`);
  await expect(realizedButton).toBeVisible();
  await expect(cell).not.toContainText('Risque réalisé :');
  await expect(page.locator(`[data-raid-section="problems"] tr[data-item-ref="${problem.ref}"]`)).toHaveCount(0);
  const trashed = (await api<ItemLite[]>(page, 'items.list', { projectId, includeDeleted: true })).find((i) => i.id === problem.id)!;
  expect(trashed.deletedAt).not.toBeNull();
  expect((await api<LinkLite[]>(page, 'links.list', { projectId })).filter((l) => l.kind === 'relates').map((l) => [l.fromId, l.toId])).toEqual([[action.id, risk.id]]);
  expect((await api<ItemLite>(page, 'items.get', { id: risk.id })).state).toBe(risk.state);

  // De nouveau « Le risque s’est réalisé » : un nouveau problème, relié ; la phrase reste après la relecture.
  await realizedButton.click();
  problem = await problemOf(1);
  expect(problem.id).not.toBe(trashed.id);
  await expect(page.locator(`[data-raid-section="problems"] tr[data-item-ref="${problem.ref}"]`)).toContainText(`Risque d’origine : ${risk.ref}`);
  await expect(cell).toContainText(`Risque réalisé : ${problem.ref} ${problem.title}`);
  await expect(realized).toContainText('Le risque garde son état');
  await expect(realized.getByRole('button', { name: 'Annuler' })).toBeVisible();
  const links = (await api<LinkLite[]>(page, 'links.list', { projectId })).filter((l) => l.kind === 'relates');
  expect(links.map((l) => [l.fromId, l.toId]).sort()).toEqual([[action.id, risk.id], [problem.id, risk.id]].sort());
  await shot(page, 'mandat-x-q-raid-traitement');

  // Relance : liens et éléments gardés ; « réalisé » n'est plus proposé (un problème est déjà relié).
  await app.close();
  ({ app, page } = await launch(s));
  await ouvrirProjet(page, 'Chantier fictif');
  await ongletProjet(page, 'Risques et points ouverts', { exact: true });
  await page.locator('[data-raid-section="risks"]').getByText('Voir la cotation et le traitement de chaque risque').click();
  const again = page.locator(`[data-raid-section="risks"] tr[data-risk-detail="${risk.ref}"] [data-raid="traitement"]`);
  await expect(again).toContainText(`${action.ref} ${action.title}`);
  await expect(again).toContainText(`${problem.ref} ${problem.title}`);
  await expect(again.getByRole('button', { name: `${risk.ref} : le risque s’est réalisé` })).toHaveCount(0);
  await expect(again.getByRole('button', { name: `Créer une action de traitement pour ${risk.ref}` })).toBeVisible();
  await app.close();
});

test('(b) S23 : contre-test en échec → réserve → bloquante → procès-verbal refusé → PV de refus → levée → PV ouvert', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await espace(page, s, 'Chaines recette');
  await api(page, 'methods.importDefinition', { definition: methodePV('test.xq.pv') });
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Paie fictive', methodKey: 'test.xq.pv' })).id;
  const tpl = await api<{ id: string; versions: { id: string }[] }>(page, 'documents.addFromLibrary', { libraryKey: 'generique.pv_recette' });
  await api(page, 'documents.associateTemplate', { templateId: tpl.id, methodKey: 'test.xq.pv', typeKey: 'document' });
  await api(page, 'documents.setBindings', { versionId: tpl.versions[0]!.id, bindings: PV_BINDINGS });
  await api(page, 'documents.publishTemplateVersion', { versionId: tpl.versions[0]!.id });
  const mk = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => api<ItemLite>(page, 'items.create', { projectId, typeKey, title, fields });
  const c1 = await mk('campagne', 'Recette paie', { debut: '2031-10-01', fin: '2031-10-31' });
  const t1 = await mk('cas_test', 'Calcul du net', { niveau: 'validation' });
  const x1 = await mk('execution', 'Contre-test du calcul du net', { cas_test: t1.id, campagne: c1.id });
  await api(page, 'items.transition', { id: x1.id, rev: x1.rev, to: 'en_echec' });

  await ouvrirProjet(page, 'Paie fictive');
  await ongletProjet(page, 'Recette', { exact: true });
  const tab = page.locator('[data-quality="onglet"]');
  const failed = tab.locator('[data-quality="echecs"]');
  await expect(failed.getByRole('heading', { name: 'Exécutions en échec' })).toBeVisible();
  await failed.getByRole('button', { name: `Ouvrir une réserve pour ${x1.ref}` }).click();
  await expect(failed.getByRole('status').first()).toContainText(`créé et relié à ${x1.ref}`);
  const reserve = (await api<ItemLite[]>(page, 'items.list', { projectId })).find((i) => i.typeKey === 'reserve')!;
  expect(reserve.state).toBe('ouverte');
  expect(reserve.fields.campagne).toBe(c1.id);
  await expect(tab.locator(`tr[data-reserve="${reserve.ref}"]`)).toHaveAttribute('data-status', 'open');

  // La personne rend la réserve bloquante dans sa fiche.
  const dialog = page.getByRole('dialog');
  await tab.locator(`tr[data-reserve="${reserve.ref}"]`).getByRole('button', { name: new RegExp(`${reserve.ref} `) }).click();
  await dialog.getByRole('button', { name: 'Bloquante', exact: true }).click();
  await expect.poll(async () => (await api<ItemLite>(page, 'items.get', { id: reserve.id })).state).toBe('bloquante');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // Procès-verbal demandé : refusé au point d'entrée, la fenêtre de génération ne s'ouvre pas.
  const campaignRow = tab.locator(`tr[data-campaign="${c1.ref}"]`);
  await campaignRow.getByRole('button', { name: `Procès-verbal de la campagne ${c1.ref} — Recette paie` }).click();
  const refusal = tab.locator('[data-quality="pv-refus"]');
  await expect(refusal).toHaveAttribute('role', 'alert');
  await expect(refusal).toContainText('Procès-verbal favorable refusé');
  await expect(refusal).toContainText(`1 réserve bloquante ouverte`);
  await expect(refusal).toContainText(reserve.ref);
  await expect(page.getByRole('dialog', { name: 'Générer un document' })).toHaveCount(0);
  await shot(page, 'mandat-x-q-pv-refuse');

  // Procès-verbal de refus ou d'ajournement : la fenêtre s'ouvre avec la phrase du refus ; la décision reste à la personne.
  await refusal.getByRole('button', { name: 'Procès-verbal de refus ou d’ajournement' }).click();
  const gen = page.getByRole('dialog', { name: 'Générer un document' });
  await expect(gen).toBeVisible();
  await expect(gen.locator('[data-generate-restriction]').first()).toHaveText(`1 réserve bloquante ouverte (${reserve.ref}) : ce procès-verbal ne peut pas être favorable. La décision de refus ou d’ajournement reste à écrire par la personne.`);
  await gen.getByLabel('Titre du document').fill('PV d’ajournement paie');
  await gen.getByRole('button', { name: 'Générer', exact: true }).click();
  await expect(gen).toBeHidden();
  type Doc = { item: { id: string; title: string; fields: Record<string, unknown> } };
  const docs = await api<Doc[]>(page, 'documents.list', { projectId });
  expect(docs.map((d) => d.item.title)).toEqual(['PV d’ajournement paie']);
  expect(docs[0]!.item.fields.decision ?? null).toBeNull();

  // La personne lève la réserve : le panneau disparaît, le procès-verbal s'ouvre directement.
  await tab.locator(`tr[data-reserve="${reserve.ref}"]`).getByRole('button', { name: new RegExp(`${reserve.ref} `) }).click();
  await dialog.getByRole('button', { name: 'Levée', exact: true }).click();
  await expect.poll(async () => (await api<ItemLite>(page, 'items.get', { id: reserve.id })).state).toBe('levee');
  await page.keyboard.press('Escape');
  await expect(tab.locator('[data-quality="pv-refus"]')).toHaveCount(0);
  await campaignRow.getByRole('button', { name: `Procès-verbal de la campagne ${c1.ref} — Recette paie` }).click();
  await expect(gen).toBeVisible();
  await expect(gen.locator('[data-generate-restriction]').first()).toHaveText(`Listes limitées à la campagne « ${c1.ref} — Recette paie ».`);
  await expect(tab.locator('[data-quality="pv-refus"]')).toHaveCount(0);
  await shot(page, 'mandat-x-q-pv-ouvert');
  await page.keyboard.press('Escape');

  const outside = requests.filter((u) => !/^(file|data|blob|devtools|chrome-extension|about):/i.test(u));
  expect(outside).toEqual([]);
  await app.close();
});

test('(d) méthode sans champ de campagne des réserves : réserve reliée par lien seulement → comptée à côté, procès-verbal refusé', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await espace(page, s, 'Chaines sans champ');
  const def = methodePV('test.xq.sans');
  (def.modules!.quality as { reserves: Record<string, unknown> }).reserves = { typeKey: 'reserve' };
  await api(page, 'methods.importDefinition', { definition: def });
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Paie sans champ', methodKey: 'test.xq.sans' })).id;
  const tpl = await api<{ id: string; versions: { id: string }[] }>(page, 'documents.addFromLibrary', { libraryKey: 'generique.pv_recette' });
  await api(page, 'documents.associateTemplate', { templateId: tpl.id, methodKey: 'test.xq.sans', typeKey: 'document' });
  await api(page, 'documents.setBindings', { versionId: tpl.versions[0]!.id, bindings: PV_BINDINGS });
  await api(page, 'documents.publishTemplateVersion', { versionId: tpl.versions[0]!.id });
  const mk = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => api<ItemLite>(page, 'items.create', { projectId, typeKey, title, fields });
  const c1 = await mk('campagne', 'Recette paie', { debut: '2031-10-01', fin: '2031-10-31' });
  const t1 = await mk('cas_test', 'Calcul du net', { niveau: 'validation' });
  const x1 = await mk('execution', 'Contre-test du calcul du net', { cas_test: t1.id, campagne: c1.id });
  await api(page, 'items.transition', { id: x1.id, rev: x1.rev, to: 'en_echec' });

  await ouvrirProjet(page, 'Paie sans champ');
  await ongletProjet(page, 'Recette', { exact: true });
  const tab = page.locator('[data-quality="onglet"]');
  const failed = tab.locator('[data-quality="echecs"]');
  await expect(failed).toContainText('La méthode ne relie pas une réserve à sa campagne');
  await failed.getByRole('button', { name: `Ouvrir une réserve pour ${x1.ref}` }).click();
  await expect(failed.getByRole('status').first()).toContainText(`créé et relié à ${x1.ref}`);
  const reserve = (await api<ItemLite[]>(page, 'items.list', { projectId })).find((i) => i.typeKey === 'reserve')!;
  expect(reserve.fields.campagne ?? null).toBeNull();
  const campaignRow = tab.locator(`tr[data-campaign="${c1.ref}"]`);
  await expect(campaignRow.locator('[data-count="reserves"]')).toHaveText('0');
  await expect(campaignRow.locator('[data-count="reserves-liens"]')).toHaveText('+ 1 reliée par lien');

  // La personne rend la réserve bloquante dans sa fiche ; le tableau le dit à côté du compte.
  const dialog = page.getByRole('dialog');
  await tab.locator(`tr[data-reserve="${reserve.ref}"]`).getByRole('button', { name: new RegExp(`${reserve.ref} `) }).click();
  await dialog.getByRole('button', { name: 'Bloquante', exact: true }).click();
  await expect.poll(async () => (await api<ItemLite>(page, 'items.get', { id: reserve.id })).state).toBe('bloquante');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(campaignRow.locator('[data-count="reserves-liens"]')).toHaveText('+ 1 reliée par lien, dont 1 bloquante');

  // « Procès-verbal » : refusé par la garde, qui lit le lien réserve → exécution de la campagne.
  await campaignRow.getByRole('button', { name: `Procès-verbal de la campagne ${c1.ref} — Recette paie` }).click();
  const refusal = tab.locator('[data-quality="pv-refus"]');
  await expect(refusal).toContainText('Procès-verbal favorable refusé');
  await expect(refusal).toContainText(reserve.ref);
  await expect(page.getByRole('dialog', { name: 'Générer un document' })).toHaveCount(0);
  await shot(page, 'mandat-x-q-pv-sans-champ');
  await app.close();
});

test('(c) projet clôturé ou archivé : aucun bouton de chaîne', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await espace(page, s, 'Chaines closes');
  await methodeRaid(page, 'test.xq.clos');
  const raidId = (await api<{ id: string }>(page, 'projects.create', { name: 'Chantier clos', methodKey: 'test.xq.clos' })).id;
  const risk = await api<ItemLite>(page, 'items.create', { projectId: raidId, typeKey: 'risque', title: 'Retard' });
  await api(page, 'methods.importDefinition', { definition: methodePV('test.xq.clos.pv') });
  const qId = (await api<{ id: string }>(page, 'projects.create', { name: 'Recette close', methodKey: 'test.xq.clos.pv' })).id;
  const c1 = await api<ItemLite>(page, 'items.create', { projectId: qId, typeKey: 'campagne', title: 'Recette 1' });
  const t1 = await api<ItemLite>(page, 'items.create', { projectId: qId, typeKey: 'cas_test', title: 'Cas 1', fields: { niveau: 'validation' } });
  const x1 = await api<ItemLite>(page, 'items.create', { projectId: qId, typeKey: 'execution', title: 'Exécution 1', fields: { cas_test: t1.id, campagne: c1.id } });
  await api(page, 'items.transition', { id: x1.id, rev: x1.rev, to: 'en_echec' });
  const rev = async (id: string) => (await api<{ project: { rev: number } }>(page, 'projects.get', { id })).project.rev;

  // RAID : boutons présents tant que le projet est actif, absents une fois clôturé, puis archivé.
  await ouvrirProjet(page, 'Chantier clos');
  await ongletProjet(page, 'Risques et points ouverts', { exact: true });
  await page.locator('[data-raid-section="risks"]').getByText('Voir la cotation et le traitement de chaque risque').click();
  const cell = page.locator(`[data-raid-section="risks"] tr[data-risk-detail="${risk.ref}"] [data-raid="traitement"]`);
  await expect(cell.getByRole('button', { name: `Créer une action de traitement pour ${risk.ref}` })).toBeVisible();
  await api(page, 'projects.close', { id: raidId, rev: await rev(raidId), kind: 'approved', comment: 'Terminé' });
  await expect(cell.getByRole('button')).toHaveCount(0);
  await api(page, 'projects.archive', { id: raidId, rev: await rev(raidId) });
  await expect(page.locator('[data-raid-section="risks"]').getByRole('button', { name: /Créer une action de traitement|le risque s’est réalisé/ })).toHaveCount(0);

  // Recette : « Ouvrir une réserve » présent tant que le projet est actif, absent une fois clôturé puis archivé.
  await ouvrirProjet(page, 'Recette close');
  await ongletProjet(page, 'Recette', { exact: true });
  const failed = page.locator('[data-quality="echecs"]');
  await expect(failed.getByRole('button', { name: `Ouvrir une réserve pour ${x1.ref}` })).toBeVisible();
  await api(page, 'projects.close', { id: qId, rev: await rev(qId), kind: 'derogation', comment: 'Clôture d’essai par exception (données fictives).' });
  await expect(failed.getByRole('button', { name: /Ouvrir une réserve/ })).toHaveCount(0);
  await api(page, 'projects.archive', { id: qId, rev: await rev(qId) });
  await expect(failed).toContainText(x1.ref);
  await expect(failed.getByRole('button', { name: /Ouvrir une réserve/ })).toHaveCount(0);
  await expect(page.locator('[data-quality="proces-verbal"]')).toHaveCount(0);
  await app.close();
});
