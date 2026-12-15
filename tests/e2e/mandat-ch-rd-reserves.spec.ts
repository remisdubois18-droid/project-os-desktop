/**
 * Mandat D-288, tranche CH-RD (D-293 Q27) — parcours sur le produit construit (données fictives) :
 * (a) point « Go MEP » « validé avec réserves » sur trois lignes : la fenêtre s'ouvre d'office ; Claire décoche une ligne et
 *     confirme ; Recette : RS-1 et RS-2 ouvertes, chacune avec son action ; tableau : deux actions dans la colonne de l'état
 *     initial (cartes nouvelles) ; historique : « Réserves suivies : RS-1 (ouverte), RS-2 (ouverte) » ; la fiche de l'action
 *     montre le lien vers RS-1 ;
 * (d) « Suivre ces réserves… » : les lignes suivies sont dites, « Ne rien suivre » ne crée rien ;
 * (f) relance : décision et réserves suivies retrouvées ;
 * (c) panne : coupure de `links.create` (espion du canal du pont, côté principal) ; « Relier à nouveau » : un seul élément de
 *     chaque, un seul lien ; (b) « Annuler » : tout passe à la corbeille, liens retirés ;
 * (e) méthode sans type réserve (méthode par phases épinglée en 1.3.0) : avis non modal, aucun élément créé ;
 * (g) clôture avec réserves : la phrase du projet clôturé ; après réouverture, le bouton est offert.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import { IPC_INVOKE_CHANNEL, type ProjectOsBridge } from '../../src/core/contracts/bridge';
import { methodeSuivi } from '../fixtures/mandat-ch-rd/methode';
import { launch, sandbox, shot } from './app';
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
type ItemLite = {
  id: string;
  ref: string;
  rev: number;
  state: string | null;
  deletedAt: string | null;
  typeKey: string;
  title: string;
  fields: Record<string, unknown>;
};
type LinkLite = { fromId: string; toId: string; kind: string };

async function espace(page: Page, s: ReturnType<typeof sandbox>, nom: string): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill(nom);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, nom));
  await page.getByLabel('Votre nom').fill('Claire Martin');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
}

/** Coupure de la prochaine `method` reçue par le processus principal (essai seulement ; rien dans le produit). */
async function cutNext(app: ElectronApplication, method: string): Promise<void> {
  const ok = await app.evaluate(
    ({ ipcMain }, { channel, method }) => {
      const handlers = (ipcMain as unknown as { _invokeHandlers?: Map<string, (e: unknown, p: { method?: string }) => unknown> })._invokeHandlers;
      const original = handlers?.get(channel);
      if (!handlers || !original) return false;
      let armed = true;
      handlers.set(channel, (e, p) => {
        if (armed && p?.method === method) {
          armed = false;
          return { ok: false, error: { code: 'INTERNAL', message: 'Coupure simulée.' } };
        }
        return original(e, p);
      });
      return true;
    },
    { channel: IPC_INVOKE_CHANNEL, method },
  );
  expect(ok, 'coupure posée sur le canal du pont').toBe(true);
}

const RESERVES = '- Former les agents\n- Corriger le libellé du bulletin\n- Mettre à jour la documentation';

async function decidePoint(page: Page, reserves: string): Promise<void> {
  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Décider le point « Go MEP »…' }).click();
  await dialog.getByRole('radio', { name: 'Validé avec réserves' }).check();
  await dialog.getByRole('textbox', { name: 'Réserves' }).fill(reserves);
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
}

test('(a)(d)(f) validé avec réserves → fenêtre d’office → deux réserves suivies, actions au tableau, tout relié ; relance', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  await espace(page, s, 'Reserves suivies');
  await api(page, 'methods.importDefinition', { definition: methodeSuivi('test.chrd.a') });
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Paie fictive', methodKey: 'test.chrd.a' })).id;
  const all = async () => api<ItemLite[]>(page, 'items.list', { projectId });

  await page.getByRole('button', { name: 'Paie fictive' }).first().click();
  await ongletProjet(page, 'Étapes et jalons');
  await decidePoint(page, RESERVES);

  // La fenêtre s'ouvre d'office, préremplie ; Claire décoche la 2e ligne et confirme.
  const follow = page.getByRole('dialog', { name: 'Suivre ces réserves ?' });
  await expect(follow).toBeVisible();
  await expect(follow.getByRole('textbox', { name: 'Réserve 1' })).toHaveValue('Former les agents');
  await expect(follow.getByRole('textbox', { name: 'Réserve 2' })).toHaveValue('Corriger le libellé du bulletin');
  await expect(follow.getByRole('textbox', { name: 'Réserve 3' })).toHaveValue('Mettre à jour la documentation');
  await follow.getByRole('textbox', { name: 'Réserve 3' }).fill('Mettre à jour la documentation utilisateur');
  await follow.getByRole('checkbox', { name: 'Suivre la réserve 2' }).uncheck();
  expect((await all()).filter((i) => i.typeKey === 'reserve' || i.typeKey === 'action')).toEqual([]);
  await follow.getByRole('button', { name: 'Suivre les 2 réserves' }).click();
  await expect(follow.getByRole('status')).toContainText('2 réserves suivies : RS-1, RS-2, chacune reliée à son action au tableau');
  await shot(page, 'mandat-ch-rd-fenetre');
  await follow.getByRole('button', { name: 'Terminer' }).click();
  await expect(follow).toBeHidden();

  const items = await all();
  const reserves = items.filter((i) => i.typeKey === 'reserve');
  const actions = items.filter((i) => i.typeKey === 'action');
  expect(reserves.map((r) => [r.ref, r.title, r.state])).toEqual([
    ['RS-1', 'Former les agents', 'ouverte'],
    ['RS-2', 'Mettre à jour la documentation utilisateur', 'ouverte'],
  ]);
  expect(actions.map((a) => [a.title, a.state])).toEqual([
    ['Lever la réserve : Former les agents', 'a_faire'],
    ['Lever la réserve : Mettre à jour la documentation utilisateur', 'a_faire'],
  ]);
  expect(String(reserves[1]!.fields.description)).toContain('Texte de la décision : « Mettre à jour la documentation ».');
  expect(String(reserves[0]!.fields.description)).toMatch(
    /^Réserve de la décision « Validé avec réserves » du \d\d\/\d\d\/\d{4} à \d\d:\d\d:\d\d \(Claire Martin\), point « Go MEP » de l’étape « Exigences »\.\nTexte de la décision : « Former les agents »\.$/,
  );
  const links = (await api<LinkLite[]>(page, 'links.list', { projectId })).filter((l) => l.kind === 'relates');
  expect(links.map((l) => [l.fromId, l.toId]).sort()).toEqual(actions.map((a, i) => [a.id, reserves[i]!.id]).sort());

  // Historique des décisions : les réserves suivies et le bouton (la 2e ligne reste à suivre).
  const history = page.locator('.decision-history');
  await expect(history).toContainText('Réserves suivies : RS-1 (ouverte), RS-2 (ouverte)');
  await expect(history.getByRole('button', { name: 'Suivre ces réserves…' })).toBeVisible();

  // Recette : réserves ouvertes, chacune avec son action reliée.
  await ongletProjet(page, 'Recette', { exact: true });
  const tab = page.locator('[data-quality="onglet"]');
  await expect(tab.locator('[data-reserves="open"]')).toContainText('2');
  const block = tab.locator('[data-quality="reserves-jalons"]');
  await expect(block).toContainText(`RS-1 (ouverte) — 1 action : ${actions[0]!.ref}`);
  await expect(block).toContainText(`RS-2 (ouverte) — 1 action : ${actions[1]!.ref}`);
  await shot(page, 'mandat-ch-rd-recette');

  // Tableau : deux actions dans la colonne des cartes nouvelles (la première : aucun réglage), sans rangement.
  await ongletProjet(page, 'Kanban', { exact: true });
  const todo = page.locator('.kanban-col').first();
  await expect(todo.locator('.kanban-card', { hasText: 'Lever la réserve' })).toHaveCount(2);
  const board = await api<{ mode: string; placements: { itemId: string }[] }>(page, 'board.get', { projectId, viewKey: 'kanban' });
  expect(board.placements.filter((p) => actions.some((a) => a.id === p.itemId))).toEqual([]);
  await expect(todo).toContainText('Lever la réserve : Former les agents');
  await shot(page, 'mandat-ch-rd-tableau');

  // Fiche de l'action, ouverte depuis le tableau : sa description dit la réserve qu'elle lève et la décision d'origine. (La fiche
  // ne liste pas les liens `relates` : le lien lui-même est prouvé plus haut par `links.list` et par le résumé de la Recette, qui
  // ne nomme l'action qu'à travers le lien.)
  await page.locator(`.kanban-card[data-item-ref="${actions[0]!.ref}"] .kanban-card-open`).click();
  const sheet = page.getByRole('dialog');
  const description = sheet.getByRole('textbox', { name: 'Description' });
  await expect(description).toContainText('Action pour lever la réserve RS-1 « Former les agents ».');
  await expect(description).toContainText('Réserve de la décision « Validé avec réserves »');
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();

  // (d) « Suivre ces réserves… » : lignes suivies dites ; « Ne rien suivre » ne crée rien.
  await ongletProjet(page, 'Étapes et jalons');
  await history.getByRole('button', { name: 'Suivre ces réserves…' }).click();
  await expect(follow.locator('[data-followed="RS-1"]')).toContainText('déjà suivie (RS-1)');
  await expect(follow.getByRole('checkbox', { name: 'Suivre la réserve 1' })).toBeDisabled();
  await expect(follow.getByRole('checkbox', { name: 'Suivre la réserve 2' })).toBeChecked();
  // La 3e ligne, modifiée avant confirmation, reste reconnue (texte d'origine écrit dans la description de RS-2).
  await expect(follow.locator('[data-followed="RS-2"]')).toContainText('déjà suivie (RS-2)');
  await expect(follow.getByRole('textbox', { name: 'Réserve 3' })).toHaveValue('Mettre à jour la documentation');
  const before = (await all()).length;
  await follow.getByRole('button', { name: 'Ne rien suivre' }).click();
  await expect(follow).toBeHidden();
  expect((await all()).length).toBe(before);

  // (f) Relance : décision et réserves suivies retrouvées.
  await app.close();
  ({ app, page } = await launch(s));
  await page.getByRole('button', { name: 'Paie fictive' }).first().click();
  await ongletProjet(page, 'Étapes et jalons');
  await expect(page.locator('.decision-history')).toContainText('Réserves suivies : RS-1 (ouverte), RS-2 (ouverte)');
  await expect(page.locator('.decision-history').getByRole('button', { name: 'Suivre ces réserves…' })).toBeVisible();
  await app.close();
});

test('(c)(b) panne de `links.create` : rien n’est écrit (un seul lot, D-351) → « Recommencer » ; « Annuler » : tout à la corbeille', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await espace(page, s, 'Reserves panne');
  await api(page, 'methods.importDefinition', { definition: methodeSuivi('test.chrd.c') });
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Paie panne', methodKey: 'test.chrd.c' })).id;
  const all = async (includeDeleted = false) => api<ItemLite[]>(page, 'items.list', { projectId, ...(includeDeleted ? { includeDeleted: true } : {}) });

  await page.getByRole('button', { name: 'Paie panne' }).first().click();
  await ongletProjet(page, 'Étapes et jalons');
  await decidePoint(page, 'Former les agents ; Vérifier les droits');
  const follow = page.getByRole('dialog', { name: 'Suivre ces réserves ?' });
  await expect(follow.getByRole('textbox', { name: 'Réserve 2' })).toHaveValue('Vérifier les droits');
  await cutNext(app, 'links.create');
  await follow.getByRole('button', { name: 'Suivre les 2 réserves' }).click();
  const alert = follow.getByRole('alert');
  await expect(alert).toContainText('Aucune réserve suivie ; « Former les agents » n’a pas abouti : Coupure simulée.');
  await expect(alert).toContainText('Rien n’a été écrit');
  expect((await all()).filter((i) => i.typeKey === 'reserve' || i.typeKey === 'action')).toHaveLength(0);
  await shot(page, 'mandat-ch-rd-panne');
  await alert.getByRole('button', { name: 'Recommencer' }).click();
  await expect(follow.getByRole('status')).toContainText('2 réserves suivies : RS-1, RS-2');
  let items = await all();
  expect(items.filter((i) => i.typeKey === 'reserve')).toHaveLength(2);
  expect(items.filter((i) => i.typeKey === 'action')).toHaveLength(2);
  expect((await api<LinkLite[]>(page, 'links.list', { projectId })).filter((l) => l.kind === 'relates')).toHaveLength(2);

  // (b) « Annuler » : réserves et actions à la corbeille (restaurables), liens retirés.
  await follow.getByRole('button', { name: 'Annuler' }).click();
  await expect(follow.getByRole('status')).toContainText('4 éléments mis à la corbeille (restaurables)');
  await expect(follow.getByRole('status')).toContainText('2 liens retirés');
  items = await all(true);
  expect(items.filter((i) => i.typeKey === 'reserve' || i.typeKey === 'action').every((i) => i.deletedAt !== null)).toBe(true);
  expect((await api<LinkLite[]>(page, 'links.list', { projectId })).filter((l) => l.kind === 'relates')).toEqual([]);
  await follow.getByRole('button', { name: 'Terminer' }).click();
  await expect(page.locator('.decision-history')).not.toContainText('Réserves suivies');
  await expect(page.locator('.decision-history').getByRole('button', { name: 'Suivre ces réserves…' })).toBeVisible();
  await app.close();
});

test('(e)(g) méthode sans type réserve : avis non modal ; clôture avec réserves : phrase, puis bouton après réouverture', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await espace(page, s, 'Reserves bibliotheque');

  // (e) Méthode par phases épinglée en 1.3.0 : aucun type réserve (la 1.4.0, depuis CH-RD-M, D-294, et la 1.5.0 courante, D-312, en ont un).
  const libId = (await api<{ id: string }>(page, 'projects.create', { name: 'Messagerie fictive', methodKey: 'builtin.phases', methodVersion: '1.3.0' })).id;
  const countLib = async () => (await api<ItemLite[]>(page, 'items.list', { projectId: libId })).length;
  const before = await countLib();
  await page.getByRole('button', { name: 'Messagerie fictive' }).first().click();
  await ongletProjet(page, 'Étapes et jalons');
  await page.getByRole('button', { name: 'Décider le jalon…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: 'Passage par exception justifiée' }).check();
  await dialog.getByLabel('Motif de l’exception justifiée').fill('Essai fictif');
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(dialog).toBeHidden();
  // Réalisation : aucun prérequis en défaut, « Validé avec réserves » est offert.
  await page.getByRole('button', { name: 'Décider le jalon…' }).click();
  await dialog.getByRole('radio', { name: 'Validé avec réserves' }).check();
  await dialog.getByRole('textbox', { name: 'Réserves' }).fill('Budget à confirmer ; Former les agents');
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
  const notice = page.locator('[data-reserve-follow="avis"]');
  await expect(notice).toContainText('La méthode de ce projet n’a pas de type de réserve suivie');
  await expect(notice).toContainText('La version 1.7.0 de cette méthode a un type « Réserve »'); // CH-RD-M (D-294)
  await expect(page.getByRole('dialog', { name: 'Suivre ces réserves ?' })).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await shot(page, 'mandat-ch-rd-avis');
  // Avis non modal : la page reste utilisable (onglet suivant), puis l'avis se ferme.
  await expect(page.getByRole('button', { name: 'Décider le jalon…' })).toBeEnabled();
  await notice.getByRole('button', { name: 'Fermer l’avis' }).click();
  await expect(notice).toHaveCount(0);
  await expect(page.locator('.decision-history')).not.toContainText('Réserves suivies');
  expect(await countLib()).toBe(before);

  // (g) Méthode éligible : toutes les étapes passées (exception motivée ou validées sans prérequis), clôture avec réserves.
  // Documents et réunions attendus retirés de la copie : l'essai porte sur la clôture, pas sur les obligations des étapes.
  const closable = methodeSuivi('test.chrd.g', { point: false });
  closable.deliverables = [];
  closable.expectedMeetings = [];
  for (const p of closable.phases) if (p.exit) p.exit.derogable = true;
  await api(page, 'methods.importDefinition', { definition: closable });
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Paie close', methodKey: 'test.chrd.g' })).id;
  const rev = async () => (await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId })).project.rev;
  for (let i = 0; i < 10; i++) {
    const o = await api<{ current: string | null; canApprove: boolean }>(page, 'phases.overview', { projectId });
    if (!o.current) break;
    await api(page, 'phases.decide', {
      projectId,
      rev: await rev(),
      phaseKey: o.current,
      ...(o.canApprove ? { kind: 'approved' } : { kind: 'derogation', comment: 'Essai fictif : étape passée par exception.' }),
    });
  }
  await api(page, 'projects.close', {
    id: projectId,
    rev: await rev(),
    kind: 'approved_with_reserves',
    comment: 'Bilan fictif.',
    reserves: 'Archiver les données ; Former le support',
  });
  await page.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Clôturés' }).click();
  await page.locator('.project-card', { hasText: 'Paie close' }).click();
  await ongletProjet(page, 'Fiche projet');
  const closure = page.locator('.closure-panel');
  await expect(closure.locator('.decision-history')).toContainText(
    'Projet clôturé : ces réserves restent en texte. Rouvrez le projet pour les suivre une à une.',
  );
  await expect(closure.getByRole('button', { name: 'Suivre ces réserves…' })).toHaveCount(0);
  await closure.getByRole('button', { name: 'Rouvrir le projet…' }).click();
  await dialog.getByLabel('Motif de la réouverture').fill('Suivre les réserves de la clôture');
  await dialog.getByRole('button', { name: 'Rouvrir' }).click();
  await expect(closure.getByRole('button', { name: 'Suivre ces réserves…' })).toBeVisible();
  await closure.getByRole('button', { name: 'Suivre ces réserves…' }).click();
  const follow = page.getByRole('dialog', { name: 'Suivre ces réserves ?' });
  await expect(follow).toContainText('clôture du projet');
  await expect(follow.getByRole('textbox', { name: 'Réserve 2' })).toHaveValue('Former le support');
  await follow.getByRole('button', { name: 'Suivre les 2 réserves' }).click();
  await expect(follow.getByRole('status')).toContainText('2 réserves suivies');
  await follow.getByRole('button', { name: 'Terminer' }).click();
  await expect(closure.locator('.decision-history')).toContainText('Réserves suivies : RS-1 (ouverte), RS-2 (ouverte)');
  await shot(page, 'mandat-ch-rd-cloture');
  await app.close();
});
