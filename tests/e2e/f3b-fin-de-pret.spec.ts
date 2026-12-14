/**
 * F3B-PRET-CONFIRMATION partie B (UC-42 partiel, UC-03 partiel, UC-37) — message de fin de prêt, dans l'application assemblée :
 * deux applications Electron réelles (Paul et Marie, deux bacs à sable, le même dossier partagé), horloge réelle. Statut visé
 * « intégré (Linux), postes simulés ». Marie rend deux projets ; Paul RELANCE l'application : deux bandeaux (« rendu »), au clavier :
 * « Fermer » du premier, le focus passe au « Fermer » du second ; « Voir » ouvre « Partage de projets » (titre au focus) ; « Fermer »
 * du second d'un clic, le focus n'est pas perdu ; nouvelle relance : plus aucun bandeau (message fermé = réglage du poste) ;
 * une personne qui ne partage rien ne voit aucun bandeau (UC-02). Note honnête : écrit dans la même passe que le code de l'écran.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { ensureTestVault, launch, sandbox, type Sandbox } from './app';
import { tabUntilFocused } from './helpers/keyboard';
import { ongletProjet } from './helpers/onglets-projet';

test.describe.configure({ mode: 'serial' });

const paulBox = sandbox();
const marieBox = sandbox();
const soloBox = sandbox();
const share = join(paulBox.root, 'partage');
const reserved = join(share, 'projets-partages');
const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
const section = (page: Page, name: string) => nav(page).getByRole('button', { name, exact: true });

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
  await page.getByLabel('Nom de l’espace').fill(space);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, space));
  await page.getByLabel('Votre nom').fill(person);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(space);
}
async function chooseSharedFolder(app: ElectronApplication, page: Page): Promise<void> {
  await section(page, 'Dossier des documents').click();
  const screen = page.locator('.documents-folder');
  await expect(screen.getByRole('heading', { name: 'Dossier des documents' })).toBeVisible();
  await stubChoose(app, share);
  await screen.getByRole('button', { name: 'Choisir un dossier…' }).click();
  await expect(screen.getByRole('status')).toContainText('Réglage enregistré');
}
const inDays = (days: number): string => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const frDay = (iso: string): string => iso.split('-').reverse().join('/');

async function openProject(page: Page, name: string): Promise<void> {
  await section(page, 'Projets').click();
  await page.getByRole('link', { name: new RegExp(name) }).or(page.getByRole('button', { name: new RegExp(`^${name}`) })).first().click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
}
async function openItem(page: Page, title: string): Promise<void> {
  await ongletProjet(page, 'Actions');
  await page.getByRole('button', { name: title }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
}


test('Marie rend deux projets : Paul relance, voit deux messages, les ferme (clavier, clic), la relance ne les remontre pas', async () => {
  test.setTimeout(480_000);
  mkdirSync(share, { recursive: true });
  const until = inDays(10);
  let paul = await launch(paulBox);
  const marie = await launch(marieBox);
  try {
    let p = paul.page;
    await createSpace(p, paulBox, 'Espace de Paul', 'Paul');
    await ensureTestVault(p); // le sceau de ce poste vit dans le coffre (F1B)
    const a = await invoke(p, 'projects.create', { name: 'Déménagement', code: 'DEM', methodKey: 'builtin.simple' });
    const b = await invoke(p, 'projects.create', { name: 'Autre chantier', code: 'AUT', methodKey: 'builtin.simple' });
    await chooseSharedFolder(paul.app, p);
    await invoke(p, 'projectfile.give', { projectId: a.id, plain: true, to: 'Marie', until });
    await invoke(p, 'projectfile.give', { projectId: b.id, plain: true, to: 'Marie', until });

    /* Marie reprend les deux projets, puis les rend. */
    const m = marie.page;
    await createSpace(m, marieBox, 'Espace de Marie', 'Marie');
    await ensureTestVault(m);
    await chooseSharedFolder(marie.app, m);
    for (const name of ['Déménagement', 'Autre chantier']) {
      let found: { path: string; insp: any } | null = null;
      for (const f of readdirSync(reserved).filter((x) => x.endsWith('.posprojet') && x.includes('-don-'))) {
        await invoke(m, 'projectfile.recognize', { filePath: join(reserved, f), name: 'Paul' }); // Marie reconnaît Paul (vrai geste ; l'écran est prouvé par f1b)
        const insp = await invoke(m, 'projectfile.inspect', { filePath: join(reserved, f) });
        if (insp.project.name === name) found = { path: join(reserved, f), insp };
      }
      expect(found, `le don de « ${name} » doit être trouvé`).not.toBeNull();
      await invoke(m, 'projectfile.take', { filePath: found!.path, expected: { bodySha256: found!.insp.bodySha256, offerId: found!.insp.relay.offer?.relayId ?? null, motiveRequired: found!.insp.relay.motiveRequired, signerFingerprint: found!.insp.signature.fingerprint } });
    }
    for (const mp of await invoke<any[]>(m, 'projects.list', {})) await invoke(m, 'projectfile.handBack', { projectId: mp.id, plain: true });
    expect(readdirSync(reserved).filter((f) => f.includes('-retour-'))).toHaveLength(2);

    /* F1B (D-88) : un message de fin de prêt ne s'appuie que sur un fichier d'une personne reconnue. Paul reconnaît Marie par le vrai geste
       sur l'un de ses retours (les deux sont signés par le même ordinateur) ; sans cela il ne verrait aucun message. */
    const marieBack = readdirSync(reserved).find((f) => f.endsWith('.posprojet') && f.includes('-retour-'))!;
    await invoke(p, 'projectfile.recognize', { filePath: join(reserved, marieBack), name: 'Marie' });

    /* Paul n'a rien vu tant qu'il n'a pas relancé : les messages se lisent au lancement. */
    await expect(p.locator('[data-end-notices]')).toHaveCount(0);
    await paul.app.close();
    paul = await launch(paulBox);
    p = paul.page;
    await expect(p.locator('.sidebar-ws-name')).toHaveText('Espace de Paul');
    const notices = p.locator('[data-end-notice]');
    await expect(notices).toHaveCount(2);
    for (const n of await notices.all()) {
      await expect(n).toHaveAttribute('role', 'status');
      await expect(n).toContainText('Un fichier du dossier partagé dit que Marie vous a rendu le projet');
      await expect(n).not.toContainText(/motif|verrou|relais|paquet|empreinte/i);
    }

    /* Au clavier : « Fermer » du premier message ; le focus passe au « Fermer » du second. */
    const firstClose = notices.first().getByRole('button', { name: /^Fermer/ });
    await firstClose.focus();
    await p.keyboard.press('Enter');
    await expect(notices).toHaveCount(1);
    await expect.poll(() => activeLabel(p)).toMatch(/^Fermer le message sur/);

    /* « Voir » ouvre « Partage de projets » ; le titre reçoit le focus. */
    await notices.first().getByRole('button', { name: /^Voir/ }).click();
    await expect(p.getByRole('heading', { name: 'Partage de projets', level: 1 })).toBeVisible();
    await expect.poll(() => p.evaluate("document.activeElement && document.activeElement.tagName")).toBe('H1');
    await expect(notices).toHaveCount(1); // le bandeau reste : rien ne l'a fermé

    /* « Fermer » d'un clic : plus de bandeau, le focus n'est pas perdu sur la page. */
    await notices.first().getByRole('button', { name: /^Fermer/ }).click();
    await expect(notices).toHaveCount(0);
    await expect.poll(() => p.evaluate("document.activeElement === document.body")).toBe(false);

    /* Relance : les messages fermés ne reviennent pas (réglage du poste). On attend la fin de la lecture avant de conclure. */
    await paul.app.close();
    paul = await launch(paulBox);
    p = paul.page;
    await expect(p.locator('.sidebar-ws-name')).toHaveText('Espace de Paul');
    await expect.poll(async () => (await invoke(p, 'projectfile.endNotices', {})).notices.length).toBe(0);
    await expect(p.locator('[data-end-notice]')).toHaveCount(0);
    // Le prêt n'est pas fini pour autant : la ligne reste ouverte (le message ne ferme rien).
    const relays = await invoke<any[]>(p, 'projectfile.relays', {});
    expect(relays.filter((r) => r.state === 'open')).toHaveLength(2);
  } finally {
    await paul.app.close().catch(() => undefined);
    await marie.app.close().catch(() => undefined);
  }
});

test('une personne qui ne partage rien ne voit aucun bandeau de fin de prêt (UC-02)', async () => {
  const solo = await launch(soloBox);
  try {
    const p = solo.page;
    await createSpace(p, soloBox, 'Espace seul', 'Solo');
    await invoke(p, 'projects.create', { name: 'Seul', code: 'SEU', methodKey: 'builtin.simple' });
    await expect.poll(async () => (await invoke(p, 'projectfile.endNotices', {})).notices.length).toBe(0);
    await expect(p.locator('[data-end-notices]')).toHaveCount(0);
    await expect(p.getByText(/Un fichier du dossier partagé dit/)).toHaveCount(0);
  } finally {
    await solo.app.close();
  }
});
