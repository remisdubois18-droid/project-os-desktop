/**
 * F3-RELAIS-PROJET (UC-42 partiel, UC-03 partiel, UC-37) — donner, reprendre, rendre un projet par le dossier partagé, dans
 * l'application assemblée, avec **deux applications Electron réelles ouvertes en même temps** (Paul et Marie : deux bacs à sable,
 * deux profils, deux espaces) qui règlent **le même dossier** de la même machine. Le dialogue natif de choix de dossier est simulé
 * comme dans `f2-partage-dossier.spec.ts`. **Dit** : ni vrai dossier réseau, ni deux ordinateurs, ni Windows, ni une personne devant
 * l'écran ; statut visé « intégré (Linux), postes simulés ». Les gestes de « Donner », « Reprendre », « Rendre le projet »,
 * « Prolonger » et « Reprendre la main » se font **au clavier seul**, focus asserté à chaque transition. Jamais `check()` ni `uncheck()`.
 *
 * Parcours 1 : Paul donne à Marie jusqu'à une date ; Marie reprend (Échap annule sans rien écrire), modifie, rend ; Paul reprend la
 * mise à jour (« Pendant votre absence »). Parcours 2 : Paul modifie pendant le prêt (le retour est refusé, rien n'est écrit), Paul
 * « Prolonge » puis « Reprend la main » (motif) ; un fichier sans offre exige un motif, et l'instance réutilisée ne garde rien du
 * fichier précédent.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays } from '../../src/core/domain/dates';
import { ensureTestVault, isoToday, launch, sandbox, type Sandbox } from './app';
import { pretCalendars } from './helpers/cal-pret-calendrier';
import { tabUntilFocused } from './helpers/keyboard';
import { rubrique } from './helpers/espaces';

test.describe.configure({ mode: 'serial' });

const paulBox = sandbox();
const marieBox = sandbox();
const share = join(paulBox.root, 'partage');
const reserved = join(share, 'projets-partages');


async function stubChoose(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, dir) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
  }, path);
}

async function invoke<T = any>(page: Page, method: string, params: unknown = {}): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data;
    },
    [method, params] as [string, unknown],
  ) as Promise<T>;
}

/**
 * F3B : une écriture chez celui qui a donné demande l'accord de la personne (le pont brut ne passe pas par le client de l'écran).
 * Même geste que l'écran : tente, confirme avec le jeton du refus, rejoue une fois ; l'assertion du parcours reste la même.
 */
async function invokeConfirmed<T = any>(page: Page, method: string, params: unknown = {}): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      let r = await b.invoke(m as never, p as never);
      const d = !r.ok ? (r.error.details as { reason?: string; token?: string; projectId?: string } | undefined) : undefined;
      if (!r.ok && d?.reason === 'lent_confirmation_required' && d.token) {
        const c = await b.invoke('projectfile.confirmLentWrite' as never, { projectId: d.projectId, token: d.token } as never);
        if (!c.ok) throw new Error(c.error.message);
        r = await b.invoke(m as never, p as never);
      }
      if (!r.ok) throw new Error(r.error.message);
      return r.data;
    },
    [method, params] as [string, unknown],
  ) as Promise<T>;
}

const activeId = (page: Page): Promise<string> => page.evaluate("document.activeElement ? document.activeElement.id : ''") as Promise<string>;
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

/** F1B : « C'est bien cette personne » par l'écran (le fichier ouvert est celui d'une personne que ce poste ne connaît pas encore). */
async function recognizeOnScreen(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Reconnaître cette personne' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Reconnaître cette personne' })).toBeVisible();
  await dialog.getByRole('button', { name: 'C’est bien cette personne' }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => activeId(page)).toBe('sharing-resume');
}

async function chooseSharedFolder(app: ElectronApplication, page: Page): Promise<void> {
  await rubrique(page, 'Dossier des documents');
  const screen = page.locator('.documents-folder');
  await expect(screen.getByRole('heading', { name: 'Dossier des documents' })).toBeVisible();
  await stubChoose(app, share);
  await screen.getByRole('button', { name: 'Choisir un dossier…' }).click();
  await expect(screen.getByRole('status')).toContainText('Réglage enregistré');
}

/** Date AAAA-MM-JJ à `days` jours d'aujourd'hui, **jour local** (l'application tourne sur l'horloge réelle ; CAL-j, Demande 5 : jamais le jour UTC). */
const inDays = (days: number): string => addDays(isoToday(), days);
const frDay = (iso: string): string => iso.split('-').reverse().join('/');

/** Ouvre la fiche d'un projet par l'accueil des projets. */
async function openProject(page: Page, name: string): Promise<void> {
  await rubrique(page, 'Projets');
  await page.getByRole('link', { name: new RegExp(name) }).or(page.getByRole('button', { name: new RegExp(`^${name}`) })).first().click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
}

test('Paul donne un projet à Marie, Marie le reprend, le modifie et le rend, Paul reprend la mise à jour', async () => {
  test.setTimeout(480_000);
  mkdirSync(share, { recursive: true });
  const until = inDays(10);
  const paul = await launch(paulBox);
  const marie = await launch(marieBox);
  try {
    /* ------------------------------------------------------------------ Paul donne */
    const p = paul.page;
    await createSpace(p, paulBox, 'Espace de Paul', 'Paul');
    await ensureTestVault(p);
    // CAL-j : le calendrier de l'équipe de Paul est posé autour du jour réel (sept jours sur sept, fériés retirés, fermé à J et à J+2) ; la date de fin (J+10) est un jour travaillé.
    await invoke(p, 'workcal.setTeam', pretCalendars(isoToday()).paul);
    const project = await invoke(p, 'projects.create', { name: 'Déménagement', code: 'DEM', methodKey: 'builtin.simple' });
    const titles = ['Réserver le camion', 'Emballer la cuisine', 'Prévenir le voisin'];
    for (const title of titles) await invoke(p, 'items.create', { projectId: project.id, typeKey: 'action', title });
    await chooseSharedFolder(paul.app, p);
    await rubrique(p, 'Partage de projets');
    await expect(p.getByRole('heading', { name: 'Donner un projet', level: 2 })).toBeVisible();
    // Rien de vide affiché (S4, D-450) : sans prêt ni don, pas de liste des prêts.
    await expect(p.getByText('Aucun prêt ni don en cours sur ce poste.')).toHaveCount(0);

    await p.getByLabel('Projet à donner').selectOption({ label: 'Déménagement (DEM)' });
    await p.getByLabel('À qui ? (facultatif)').fill('Marie');
    await p.getByLabel(/Jusqu’au/).fill(until);
    // « Voir ce qui voyage » : au clavier, focus sur l'aperçu ; « Donner le projet » n'existe pas avant.
    await expect(p.getByRole('button', { name: 'Donner le projet' })).toHaveCount(0);
    await tabUntilFocused(p, p.getByRole('button', { name: 'Voir ce qui voyage' }));
    await p.keyboard.press('Enter');
    await expect(p.locator('#relay-give-preview')).toContainText('Ce qui voyage avec « Déménagement »');
    await expect(p.locator('#relay-give-preview')).toContainText('une confirmation vous sera demandée avant de le modifier');
    await expect.poll(() => activeId(p)).toBe('relay-give-preview');
    await tabUntilFocused(p, p.getByRole('button', { name: 'Donner le projet' }));
    await p.keyboard.press('Enter');
    const nameDialog = p.getByRole('dialog');
    await expect(nameDialog.getByRole('heading', { name: 'Votre nom sera dans l’historique' })).toBeVisible();
    await nameDialog.getByRole('button', { name: 'Garder ce nom' }).click();
    await expect(nameDialog).toBeHidden();
    await expect(p.locator('#relay-give-result')).toContainText(`Le projet « Déménagement » est donné à Marie jusqu’au ${frDay(until)}`);
    await expect.poll(() => activeId(p)).toBe('relay-give-result');
    expect(readdirSync(reserved).filter((f) => f.endsWith('.posprojet'))).toHaveLength(1);
    // La liste « Prêts en cours » montre « Chez Marie » ; la fiche du projet porte le bandeau, sans promesse de verrou.
    await expect(p.getByRole('list', { name: 'Prêts et dons de ce poste' })).toContainText('Chez Marie');
    // CAL-j : l'échéance se compte en jours de travail ; la date de fin est un jour travaillé, donc rien n'est dit de plus.
    await expect(p.getByRole('list', { name: 'Prêts et dons de ce poste' })).toContainText(`À rendre le ${frDay(until)}`);
    await expect(p.getByRole('list', { name: 'Prêts et dons de ce poste' })).not.toContainText('tombe un jour non travaillé');
    await openProject(p, 'Déménagement');
    const banner = p.getByRole('note', { name: 'Partage de ce projet' });
    await expect(banner).toContainText(`Chez Marie jusqu’au ${frDay(until)}`);
    await expect(banner).not.toContainText(/verrou|bloqué|gelé/i);

    /* ------------------------------------------------------------------ Marie reprend */
    const m = marie.page;
    await createSpace(m, marieBox, 'Espace de Marie', 'Marie');
    await ensureTestVault(m);
    await chooseSharedFolder(marie.app, m);
    await rubrique(m, 'Partage de projets');
    await m.getByRole('button', { name: 'Actualiser' }).click();
    const open = m.getByRole('button', { name: 'Voir ce que contient le fichier du projet Déménagement' });
    await expect(open).toBeVisible();
    await open.click();
    await expect(m.getByRole('heading', { name: 'Déménagement', level: 2 })).toBeVisible();
    await expect.poll(() => activeId(m)).toBe('sharing-detail-title');
    await recognizeOnScreen(m);
    await expect(m.getByText(`Don de Paul à Marie, prêt jusqu’au ${frDay(until)}.`)).toBeVisible();
    // Adressé à Marie : aucun motif demandé.
    await expect(m.getByLabel(/Pourquoi reprenez-vous ce projet/)).toHaveCount(0);
    const take = m.getByRole('button', { name: 'Reprendre', exact: true });
    await tabUntilFocused(m, take);
    await m.keyboard.press('Enter');
    const md = m.getByRole('dialog');
    await expect(md.getByRole('heading', { name: 'Votre nom sera dans l’historique' })).toBeVisible();
    await m.keyboard.press('Escape');
    await expect(md).toBeHidden();
    await expect.poll(() => activeLabel(m)).toBe('Reprendre');
    expect((await invoke(m, 'projects.list', {})).length).toBe(0); // Échap : rien n'est repris
    await m.keyboard.press('Enter');
    await md.getByRole('button', { name: 'Garder ce nom' }).click();
    await expect(md).toBeHidden();
    await expect(m.locator('#sharing-create-result')).toContainText('Le projet « Déménagement » est repris sur ce poste');
    await expect.poll(() => activeId(m)).toBe('sharing-create-result');
    await m.keyboard.press('Tab');
    expect(await activeLabel(m)).toBe('Ouvrir le projet');
    await m.keyboard.press('Enter');
    await expect(m.getByRole('heading', { name: 'Déménagement', level: 1 })).toBeVisible();
    await expect(m.getByRole('note', { name: 'Partage de ce projet' })).toContainText(`Prêté par Paul jusqu’au ${frDay(until)}`);

    // Marie modifie trois éléments.
    const mine = await invoke(m, 'projects.list', {});
    const items = await invoke(m, 'items.list', { projectId: mine[0].id });
    for (const it of items) await invoke(m, 'items.update', { id: it.id, rev: it.rev, title: `${it.title} (Marie)` });

    /* ------------------------------------------------------------------ Marie rend */
    await rubrique(m, 'Partage de projets');
    const given = readdirSync(reserved);
    const handBack = m.getByRole('button', { name: 'Rendre le projet Déménagement' });
    await expect(handBack).toBeVisible();
    await tabUntilFocused(m, handBack);
    await m.keyboard.press('Enter');
    await expect(m.locator('#relay-result')).toContainText('Le projet « Déménagement » est rendu à Paul');
    await expect.poll(() => activeId(m)).toBe('relay-result');
    await expect(m.getByRole('list', { name: 'Prêts et dons de ce poste' })).toContainText('Rendu');
    expect(readdirSync(reserved).filter((f) => f.endsWith('.posprojet'))).toHaveLength(2);

    /* ------------------------------------------------------------------ Le fichier de retour a disparu : Marie le refait */
    rmSync(join(reserved, readdirSync(reserved).find((f) => f.endsWith('.posprojet') && !given.includes(f))!));
    const redo = m.getByRole('button', { name: 'Refaire le retour du projet Déménagement' });
    await tabUntilFocused(m, redo);
    await m.keyboard.press('Enter');
    await expect(m.locator('#relay-result')).toContainText('Le retour du projet « Déménagement » est refait');
    await expect.poll(() => activeId(m)).toBe('relay-result');
    expect(readdirSync(reserved).filter((f) => f.endsWith('.posprojet'))).toHaveLength(2);

    /* ------------------------------------------------------------------ Paul reprend la mise à jour */
    await rubrique(p, 'Partage de projets');
    await p.getByRole('button', { name: 'Actualiser' }).click();
    const entries = p.getByRole('list', { name: 'Fichiers de projet du dossier partagé' }).getByRole('listitem');
    await expect(entries).toHaveCount(2);
    await entries.filter({ hasText: 'Marie' }).first().getByRole('button', { name: /Voir ce que contient/ }).click();
    await expect.poll(() => activeId(p)).toBe('sharing-detail-title');
    await recognizeOnScreen(p);
    await expect(p.getByText('Ce fichier met à jour le projet qui est déjà sur ce poste')).toBeVisible();
    await expect(p.getByRole('heading', { name: 'Pendant votre absence' })).toBeVisible();
    await expect(p.getByText(/Marie\s: \d+ modifications?/)).toBeVisible();
    await expect(p.getByText(/\(Marie\)/)).toHaveCount(0); // aucun texte saisi dans la synthèse
    await expect(p.getByLabel(/Pourquoi reprenez-vous ce projet/)).toHaveCount(0);
    const update = p.getByRole('button', { name: 'Reprendre', exact: true });
    await tabUntilFocused(p, update);
    await p.keyboard.press('Enter');
    await expect(p.locator('#sharing-create-result')).toContainText('Le projet « Déménagement » est mis à jour');
    await expect.poll(() => activeId(p)).toBe('sharing-create-result');
    // Chacun garde son nom dans l'historique ; le bandeau a disparu ; les titres de Marie sont chez Paul.
    const history = await invoke(p, 'history.list', { projectId: project.id, limit: 500 });
    expect(history.some((e: any) => e.actorName === 'Marie')).toBe(true);
    expect(history.some((e: any) => e.actorName === 'Paul')).toBe(true);
    await openProject(p, 'Déménagement');
    await expect(p.getByRole('note', { name: 'Partage de ce projet' })).toHaveCount(0);
    expect((await invoke(p, 'items.list', { projectId: project.id })).map((i: any) => i.title).sort()).toEqual(titles.map((t) => `${t} (Marie)`).sort());
  } finally {
    await marie.app.close();
    await paul.app.close();
  }
});

const paul2Box = sandbox();
const marie2Box = sandbox();
const share2 = join(paul2Box.root, 'partage');
const reserved2 = join(share2, 'projets-partages');

test('refus et divergence : le retour est refusé si Paul a écrit ; Prolonger, Reprendre la main ; motif d’un fichier sans offre, instance réutilisée', async () => {
  test.setTimeout(480_000);
  mkdirSync(share2, { recursive: true });
  const until = inDays(5);
  const paul = await launch(paul2Box);
  const marie = await launch(marie2Box);
  const choose = async (app: ElectronApplication, page: Page): Promise<void> => {
    await rubrique(page, 'Dossier des documents');
    const screen = page.locator('.documents-folder');
    await stubChoose(app, share2);
    await screen.getByRole('button', { name: 'Choisir un dossier…' }).click();
    await expect(screen.getByRole('status')).toContainText('Réglage enregistré');
  };
  try {
    const p = paul.page;
    const m = marie.page;
    await createSpace(p, paul2Box, 'Espace de Paul', 'Paul');
    await createSpace(m, marie2Box, 'Espace de Marie', 'Marie');
    await ensureTestVault(p);
    await ensureTestVault(m);
    await choose(paul.app, p);
    await choose(marie.app, m);
    const project = await invoke(p, 'projects.create', { name: 'Déménagement', code: 'DEM', methodKey: 'builtin.simple' });
    const a = await invoke(p, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Réserver le camion' });
    await invoke(p, 'profile.confirmName', {});
    await invoke(m, 'profile.confirmName', {});

    // Don, reprise et retour par l'API (parcours 1 les a faits par l'écran) ; Paul écrit pendant le prêt.
    const gift = await invoke(p, 'projectfile.give', { projectId: project.id, plain: true, to: 'Marie', until });
    const giftPath = join(reserved2, gift.fileName);
    await invoke(m, 'projectfile.recognize', { filePath: giftPath, name: 'Paul' }); // reconnaissance préalable (l'écran en est prouvé au parcours 1)
    const insp = await invoke(m, 'projectfile.inspect', { filePath: giftPath });
    await invoke(m, 'projectfile.take', { filePath: giftPath, expected: { bodySha256: insp.bodySha256, offerId: insp.relay.offer.relayId, motiveRequired: false, signerFingerprint: insp.signature.fingerprint } });
    const mp = (await invoke(m, 'projects.list', {}))[0];
    const mi = (await invoke(m, 'items.list', { projectId: mp.id }))[0];
    await invoke(m, 'items.update', { id: mi.id, rev: mi.rev, title: 'Réserver le camion (Marie)' });
    const back = await invoke(m, 'projectfile.handBack', { projectId: mp.id, plain: true });
    await invoke(p, 'projectfile.recognize', { filePath: join(reserved2, back.fileName), name: 'Marie' });
    await invokeConfirmed(p, 'items.update', { id: a.id, rev: a.rev, title: 'Réserver le camion (Paul)' });

    // Paul ouvre le retour de Marie : refusé, « a changé sur ce poste », rien n'est écrit.
    await rubrique(p, 'Partage de projets');
    await p.getByRole('button', { name: 'Actualiser' }).click();
    const list = p.getByRole('list', { name: 'Fichiers de projet du dossier partagé' }).getByRole('listitem');
    await expect(list).toHaveCount(2);
    await list.filter({ hasText: 'Marie' }).first().getByRole('button', { name: /Voir ce que contient/ }).click();
    await expect(p.getByText('Le projet a changé sur ce poste depuis qu’il a été donné.').first()).toBeVisible();
    await expect(p.getByText('Gardez votre version').first()).toBeVisible();
    await expect(p.getByRole('button', { name: 'Reprendre', exact: true })).toBeDisabled();
    expect((await invoke(p, 'items.get', { id: a.id })).title).toBe('Réserver le camion (Paul)');
    await p.getByRole('button', { name: 'Retour à la liste' }).click();

    // Prolonger (au clavier) : Échap annule et rend le focus au bouton ; puis une nouvelle date.
    const rows = p.getByRole('list', { name: 'Prêts et dons de ce poste' });
    await expect(rows).toContainText('Chez Marie');
    const extend = p.getByRole('button', { name: 'Prolonger le prêt du projet Déménagement' });
    await tabUntilFocused(p, extend);
    await p.keyboard.press('Enter');
    const dlg = p.getByRole('dialog');
    await expect(dlg.getByRole('heading', { name: 'Prolonger le prêt du projet Déménagement' })).toBeVisible();
    await p.keyboard.press('Escape');
    await expect(dlg).toBeHidden();
    await expect.poll(() => activeLabel(p)).toBe('Prolonger le prêt du projet Déménagement');
    await p.keyboard.press('Enter');
    const newDate = inDays(20);
    await dlg.getByLabel('Nouvelle date de fin').fill('2000-01-01'); // date passée : refus de la fenêtre, rien n'est changé
    await dlg.getByRole('button', { name: 'Prolonger', exact: true }).click();
    await expect(dlg.getByRole('alert')).toBeVisible();
    await dlg.getByLabel('Nouvelle date de fin').fill(newDate);
    await dlg.getByRole('button', { name: 'Prolonger', exact: true }).click();
    await expect(dlg).toBeHidden();
    await expect(p.locator('#relay-result')).toContainText(`prolongé jusqu’au ${frDay(newDate)} sur ce poste`);
    await expect.poll(() => activeId(p)).toBe('relay-result');

    // Reprendre la main (au clavier) : motif demandé, le fichier donné reste dans le dossier.
    const filesBefore = readdirSync(reserved2).sort();
    const reclaim = p.getByRole('button', { name: 'Reprendre la main sur le projet Déménagement' });
    await tabUntilFocused(p, reclaim);
    await p.keyboard.press('Enter');
    await expect(dlg.getByRole('heading', { name: 'Reprendre la main sur le projet Déménagement' })).toBeVisible();
    await expect(dlg).toContainText('Le fichier donné reste dans le dossier partagé');
    await dlg.getByLabel(/Motif/).fill('x'); // trop court : refusé
    await dlg.getByRole('button', { name: 'Reprendre la main', exact: true }).click();
    await expect(dlg.getByRole('alert')).toBeVisible();
    await dlg.getByLabel(/Motif/).fill('Marie est absente, je continue seul');
    await dlg.getByRole('button', { name: 'Reprendre la main', exact: true }).click();
    await expect(dlg).toBeHidden();
    await expect(p.locator('#relay-result')).toContainText('Vous reprenez la main sur le projet « Déménagement »');
    await expect.poll(() => activeId(p)).toBe('relay-result');
    await expect(rows).toContainText('Main reprise');
    expect(readdirSync(reserved2).sort()).toEqual(filesBefore);
    await openProject(p, 'Déménagement');
    await expect(p.getByRole('note', { name: 'Partage de ce projet' })).toHaveCount(0);

    // Un fichier sans offre : le motif est requis ; l'instance réutilisée ne garde rien du fichier précédent.
    const other1 = await invoke(p, 'projects.create', { name: 'Autre chantier', code: 'AUT', methodKey: 'builtin.simple' });
    const other2 = await invoke(p, 'projects.create', { name: 'Troisième chantier', code: 'TRO', methodKey: 'builtin.simple' });
    await invoke(p, 'projectfile.deposit', { projectId: other1.id, plain: true });
    await invoke(p, 'projectfile.deposit', { projectId: other2.id, plain: true });
    await rubrique(m, 'Partage de projets');
    await m.getByRole('button', { name: 'Actualiser' }).click();
    await m.getByRole('button', { name: 'Voir ce que contient le fichier du projet Autre chantier' }).click();
    const reason = m.getByLabel(/Pourquoi reprenez-vous ce projet/);
    await expect(reason).toBeVisible();
    await expect(m.getByRole('button', { name: 'Reprendre', exact: true })).toBeDisabled();
    await reason.fill('Motif du premier fichier');
    await m.getByRole('button', { name: 'Retour à la liste' }).click();
    await m.getByRole('button', { name: 'Voir ce que contient le fichier du projet Troisième chantier' }).click();
    await expect(m.getByRole('heading', { name: 'Troisième chantier', level: 2 })).toBeVisible();
    await expect(m.getByLabel(/Pourquoi reprenez-vous ce projet/)).toHaveValue('');
    await expect(m.getByText('Motif du premier fichier')).toHaveCount(0);
    await m.getByLabel(/Pourquoi reprenez-vous ce projet/).fill('Paul est absent');
    await tabUntilFocused(m, m.getByRole('button', { name: 'Reprendre', exact: true }));
    await m.keyboard.press('Enter');
    const result = m.locator('#sharing-create-result');
    await expect(result).toContainText('Le projet « Troisième chantier » est repris sur ce poste');
    await expect(result).toContainText('enregistrez le projet dans le dossier partagé');
    await expect.poll(() => activeId(m)).toBe('sharing-create-result');
    const history = await invoke(m, 'history.list', { projectId: (await invoke(m, 'projects.list', {})).find((x: any) => x.name === 'Troisième chantier').id, limit: 100 });
    expect(history.some((e: any) => e.action === 'relay_taken_over' && e.changes.some((c: any) => c.after === 'Paul est absent'))).toBe(true);
  } finally {
    await marie.app.close();
    await paul.app.close();
  }
});
