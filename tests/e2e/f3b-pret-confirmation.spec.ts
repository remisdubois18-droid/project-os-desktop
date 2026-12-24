/**
 * F3B-PRET-CONFIRMATION (UC-42 partiel, UC-03 partiel, UC-37) — confirmation avant modification d'un projet donné, dans
 * l'application assemblée : deux applications Electron réelles (Paul et Marie, deux bacs à sable, le même dossier partagé), horloge
 * réelle. Statut visé « intégré (Linux), postes simulés » : ni Windows, ni vrai dossier réseau, ni deux ordinateurs, ni personne
 * devant l'écran. Jamais `check()` ni `uncheck()` : on clique, on attend la fenêtre, on confirme, puis on attend l'état.
 * Note honnête : écrit dans la même passe que le code de l'écran.
 *
 * Parcours 1 : Paul donne le projet ; il LIT (aucune fenêtre) ; il ajoute une case : la fenêtre apparaît (focus sur « Ne rien
 * modifier »), Échap, rien n'a changé, le focus revient ; il recommence au clavier, « Modifier quand même », la case existe et la
 * fenêtre ne revient pas pour ce geste ni pour les suivants (accord de 2 minutes pour ce projet) ; il coche une case (cliquer,
 * attendre l'état) ; Marie rend le projet : le retour est refusé `changed_here` (la phrase de la fenêtre l'avait annoncé).
 * Parcours 2 : un second projet donné à une autre personne n'affiche rien du premier ; une personne qui ne partage rien ne voit rien.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { ensureTestVault, launch, sandbox, type Sandbox } from './app';
import { tabUntilFocused } from './helpers/keyboard';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';
import { fermerFiche } from './helpers/fiche';
import { quitterSansEnregistrer } from './helpers/quitter';

test.describe.configure({ mode: 'serial' });

const paulBox = sandbox();
const marieBox = sandbox();
const soloBox = sandbox();
const share = join(paulBox.root, 'partage');
const reserved = join(share, 'projets-partages');

async function stubChoose(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, dir) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
  }, path);
}

/** Appel direct du pont (sans le client de l'écran) : c'est un appelant qui ne sait pas confirmer. */
async function invoke<T = any>(page: Page, method: string, params: unknown = {}): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(m as never, p as never);
      if (!r.ok) throw Object.assign(new Error(r.error.message), { details: r.error.details });
      return r.data;
    },
    [method, params] as [string, unknown],
  ) as Promise<T>;
}
/** Comme `invoke`, mais rend l'erreur (message et raison) au lieu de lever. */
async function invokeError(page: Page, method: string, params: unknown = {}): Promise<{ message: string; reason: string | null } | null> {
  return page.evaluate(
    async ([m, p]) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(m as never, p as never);
      return r.ok ? null : { message: r.error.message, reason: ((r.error.details as { reason?: string } | undefined)?.reason ?? null) as string | null };
    },
    [method, params] as [string, unknown],
  );
}
/** Nombre d'accords donnés sur ce poste : un événement propre au poste par accord (observation par l'historique, rien n'est enveloppé). */
const confirmations = async (page: Page, projectId: string): Promise<number> => {
  const h = await invoke(page, 'history.list', { projectId });
  const rows: any[] = Array.isArray(h) ? h : (h.events ?? h.entries ?? []);
  return rows.filter((e) => e.action === 'relay_write_confirmed').length;
};
const activeLabel = (page: Page): Promise<string> =>
  page.evaluate("document.activeElement ? ((document.activeElement.getAttribute('aria-label') || document.activeElement.textContent || '').trim()) : ''") as Promise<string>;

async function createSpace(page: Page, s: Sandbox, space: string, person: string): Promise<void> {
  await page.getByLabel('Nom de l’Espace de travail').fill(space);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, space));
  await page.getByLabel('Votre nom').fill(person);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(space);
}
async function chooseSharedFolder(app: ElectronApplication, page: Page): Promise<void> {
  await rubrique(page, 'Dossier des documents');
  const screen = page.locator('.documents-folder');
  await expect(screen.getByRole('heading', { name: 'Dossier des documents' })).toBeVisible();
  await stubChoose(app, share);
  await screen.getByRole('button', { name: 'Choisir un dossier…' }).click();
  await expect(screen.getByRole('status')).toContainText('Réglage enregistré');
}
const inDays = (days: number): string => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const frDay = (iso: string): string => iso.split('-').reverse().join('/');

async function openProject(page: Page, name: string): Promise<void> {
  await rubrique(page, 'Projets');
  await page.getByRole('link', { name: new RegExp(name) }).or(page.getByRole('button', { name: new RegExp(`^${name}`) })).first().click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
}
async function openItem(page: Page, title: string): Promise<void> {
  await ongletProjet(page, 'Actions');
  await page.getByRole('button', { name: title, exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
}

test('Paul donne son projet : lire est libre, la première modification demande confirmation (valable 2 minutes), le retour est refusé comme annoncé', async () => {
  test.setTimeout(480_000);
  mkdirSync(share, { recursive: true });
  const until = inDays(10);
  const paul = await launch(paulBox);
  const marie = await launch(marieBox);
  try {
    const p = paul.page;
    await createSpace(p, paulBox, 'Espace de Paul', 'Paul');
    await ensureTestVault(p); // le sceau de ce poste vit dans le coffre (F1B)
    const project = await invoke(p, 'projects.create', { name: 'Déménagement', code: 'DEM', methodKey: 'builtin.simple' });
    const other = await invoke(p, 'projects.create', { name: 'Autre chantier', code: 'AUT', methodKey: 'builtin.simple' });
    await invoke(p, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Réserver le camion' });
    await invoke(p, 'items.create', { projectId: other.id, typeKey: 'action', title: 'Louer un garde-meuble' });
    await chooseSharedFolder(paul.app, p);
    await invoke(p, 'projectfile.give', { projectId: project.id, plain: true, to: 'Marie', until });
    await invoke(p, 'projectfile.give', { projectId: other.id, plain: true, to: 'Léa', until: inDays(20) });
    expect(readdirSync(reserved).filter((f) => f.endsWith('.posprojet'))).toHaveLength(2);

    /* ------------------------------------------------------------------ Lire : aucune fenêtre */
    await openProject(p, 'Déménagement');
    await expect(p.getByRole('note', { name: 'Partage de ce projet' })).toContainText('Une confirmation vous sera demandée avant de modifier ce projet ; elle vaut 2 minutes.');
    await openItem(p, 'Réserver le camion');
    const dialog = p.getByRole('dialog');
    const block = dialog.getByTestId('checklist-block');
    await expect(block).toContainText('Aucune case');
    await expect(p.getByRole('dialog', { name: /Ce projet est chez/ })).toHaveCount(0);

    /* ------------------------------------------------------------------ Échap : rien n'est modifié, le focus revient */
    const field = block.getByLabel('Nouvelle case');
    await field.fill('Écrire le scénario');
    const add = block.getByRole('button', { name: 'Ajouter' });
    await add.click();
    const gate = p.getByRole('dialog', { name: 'Ce projet est chez Marie' });
    await expect(gate).toBeVisible();
    await expect(gate).toContainText(`jusqu’au ${frDay(until)}`);
    await expect(gate).toContainText('peut ne plus pouvoir s’appliquer');
    await expect(gate).toContainText('Valable 2 minutes pour ce projet.');
    await expect(gate).not.toContainText(/verrou|bloqué|gel|relais|paquet|empreinte|accord/i);
    await expect(gate.getByRole('button', { name: 'Ne rien modifier' })).toBeFocused();
    await p.keyboard.press('Escape');
    await expect(gate).toBeHidden();
    // Le focus revient au contrôle qui avait lancé l'appel, dans la fenêtre de la fiche restée ouverte (leçon 5).
    await expect.poll(() => activeLabel(p)).toBe('Ajouter');
    await expect(dialog).toBeVisible();
    await expect(block).toContainText('Aucune case');
    expect((await invoke(p, 'checklist.list', { itemId: (await invoke(p, 'items.list', { projectId: project.id }))[0].id })).total).toBe(0);
    expect(await confirmations(p, project.id)).toBe(0);

    /* ------------------------------------------------------------------ « Modifier quand même », au clavier */
    await add.click();
    await expect(gate).toBeVisible();
    await tabUntilFocused(p, gate.getByRole('button', { name: 'Modifier quand même' }));
    await p.keyboard.press('Enter');
    await expect(gate).toBeHidden();
    await expect(block.locator('[data-checklist-entry="Écrire le scénario"]')).toBeVisible();
    expect(await confirmations(p, project.id)).toBe(1);
    await expect(gate).toHaveCount(0); // la fenêtre ne revient pas pour ce même geste

    /* ------------------------------------------------------------------ Les gestes suivants, dans les 2 minutes : aucune nouvelle fenêtre (D-91) */
    await field.fill('Faire valider');
    await add.click();
    await expect(block.locator('[data-checklist-entry="Faire valider"]')).toBeVisible();
    await expect(gate).toHaveCount(0);

    /* ------------------------------------------------------------------ Cocher : cliquer, puis attendre l'état (jamais check()) */
    const box = block.getByRole('checkbox', { name: 'Case « Écrire le scénario »' });
    await box.click();
    await expect(box).toBeChecked();
    await expect(dialog.getByTestId('checklist-counter')).toHaveText('1/2');
    await expect(gate).toHaveCount(0);
    expect(await confirmations(p, project.id)).toBe(1); // une seule confirmation, donc une seule trace, pour trois gestes
    await fermerFiche(dialog);
    await expect(dialog).toBeHidden();

    /* ------------------------------------------------------------------ Un second projet, une autre personne : rien du premier */
    await openProject(p, 'Autre chantier');
    await openItem(p, 'Louer un garde-meuble');
    await dialog.getByTestId('checklist-block').getByLabel('Nouvelle case').fill('Mesurer');
    await dialog.getByTestId('checklist-block').getByRole('button', { name: 'Ajouter' }).click();
    const gate2 = p.getByRole('dialog', { name: 'Ce projet est chez Léa' });
    await expect(gate2).toBeVisible();
    await expect(gate2).not.toContainText('Marie');
    await expect(gate2).toContainText(`jusqu’au ${frDay(inDays(20))}`);
    await p.keyboard.press('Escape');
    await expect(gate2).toBeHidden();
    // La case tapée n'est pas ajoutée : la fiche pose une question avant de se fermer.
    await dialog.locator('.modal-footer').getByRole('button', { name: 'Fermer', exact: true }).click();
    await quitterSansEnregistrer(p);
    await expect(dialog).toBeHidden();

    /* ------------------------------------------------------------------ Marie rend : le retour est refusé comme annoncé */
    const m = marie.page;
    await createSpace(m, marieBox, 'Espace de Marie', 'Marie');
    await ensureTestVault(m);
    await chooseSharedFolder(marie.app, m);
    // Marie reprend le don de « Déménagement » (le fichier dont l'aperçu porte ce nom), modifie, rend.
    const candidates = readdirSync(reserved).filter((f) => f.endsWith('.posprojet'));
    let giftPath = '';
    let insp: any = null;
    for (const f of candidates) {
      await invoke(m, 'projectfile.recognize', { filePath: join(reserved, f), name: 'Paul' }); // Marie reconnaît Paul (vrai geste)
      const i = await invoke(m, 'projectfile.inspect', { filePath: join(reserved, f) });
      if (i.project.name === 'Déménagement') {
        giftPath = join(reserved, f);
        insp = i;
      }
    }
    expect(giftPath, 'le fichier du don de « Déménagement » doit être trouvé').not.toBe('');
    await invoke(m, 'projectfile.take', { filePath: giftPath, expected: { bodySha256: insp.bodySha256, offerId: insp.relay.offer?.relayId ?? null, motiveRequired: insp.relay.motiveRequired, signerFingerprint: insp.signature.fingerprint } });
    await invoke(m, 'projectfile.handBack', { projectId: (await invoke(m, 'projects.list', {}))[0].id, plain: true });
    const back = readdirSync(reserved).filter((f) => f.includes('retour'));
    expect(back).toHaveLength(1);
    const backPath = join(reserved, back[0]!);
    await invoke(p, 'projectfile.recognize', { filePath: backPath, name: 'Marie' });
    const bi = await invoke(p, 'projectfile.inspect', { filePath: backPath });
    const refused = await invokeError(p, 'projectfile.take', { filePath: backPath, expected: { bodySha256: bi.bodySha256, offerId: bi.relay.offer?.relayId ?? null, motiveRequired: bi.relay.motiveRequired, signerFingerprint: bi.signature.fingerprint } });
    expect(refused?.reason).toBe('changed_here');
  } finally {
    await paul.app.close();
    await marie.app.close();
  }
});

test('une personne qui ne partage rien ne voit aucune fenêtre ni aucun mot nouveau (UC-02)', async () => {
  test.setTimeout(240_000);
  const solo = await launch(soloBox);
  try {
    const p = solo.page;
    await createSpace(p, soloBox, 'Espace seul', 'Sam');
    const project = await invoke(p, 'projects.create', { name: 'Mon projet', code: 'MON', methodKey: 'builtin.simple' });
    await invoke(p, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Faire' });
    await openProject(p, 'Mon projet');
    await openItem(p, 'Faire');
    const block = p.getByRole('dialog').getByTestId('checklist-block');
    await block.getByLabel('Nouvelle case').fill('Une case');
    await block.getByRole('button', { name: 'Ajouter' }).click();
    await expect(block.locator('[data-checklist-entry="Une case"]')).toBeVisible();
    await expect(p.getByRole('dialog', { name: /Ce projet est chez|Vous avez donné ce projet/ })).toHaveCount(0);
    await expect(p.getByText(/Modifier quand même|Ne rien modifier/)).toHaveCount(0);
  } finally {
    await solo.app.close();
  }
});
