/**
 * SEC-2c (REV-IA-3, SEC-5) — écran Journal, produit assemblé (Electron réel). Repris de la seconde relecture
 * (`scratchpad/sec2/revue2-2c.md`, §4).
 * Léa lit tout Alpha ; Bob, qui ne lit que « Projet caché », est refusé sur Alpha : Léa voit le refus, motif neutre.
 * Rémi (Journal + actions d'Alpha) est invité à « Copil secret » du projet caché : rien de la réunion à l'écran.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, sansCodeSurCePoste, shot } from './app';

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();
const invoke = <T = unknown>(page: Page, method: string, params?: unknown): Promise<T> =>
  page.evaluate(async ([m, p]) => {
    const r = await (globalThis as unknown as { projectOs: { invoke(method: string, params?: unknown): Promise<{ ok: boolean; data?: unknown; error?: { code: string; message: string } }> } }).projectOs.invoke(m, p);
    if (!r.ok) throw new Error(`${m} → ${r.error?.code} : ${r.error?.message}`);
    return r.data as T;
  }, [method, params] as const);
const tryInvoke = (page: Page, method: string, params?: unknown) => invoke(page, method, params).then(() => 'ok', (e: Error) => e.message);

async function useAccount(page: Page, name: string) {
  await nav(page, 'Membres et rôles');
  await page.getByLabel('Choisir mon compte').selectOption({ label: name });
  await page.getByRole('button', { name: 'Utiliser ce compte' }).click();
  await expect(page.getByTestId('access-current-account')).toHaveText(name);
}

test('Journal SEC-2c : motif d’un refus neutre, invité de réunion sans rien à l’écran', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Navigation de l’espace' })).toBeVisible();

  const alpha = await invoke<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const action = await invoke<{ id: string; rev: number }>(page, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action Alpha' });
  const cache = await invoke<{ id: string }>(page, 'projects.create', { name: 'Projet caché', methodKey: 'builtin.simple' });
  const { meeting } = await invoke<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: cache.id, title: 'Copil secret', date: '2026-10-10' });
  await invoke(page, 'meetings.updateNotes', { meetingId: meeting.id, generalNotes: 'Notes confidentielles' });
  await invoke(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const accounts = await invoke<{ id: string; name: string }[]>(page, 'access.accounts');
  const camille = accounts.find((a) => a.name === 'Camille Test')!;
  await invoke(page, 'access.selectAccount', { accountId: camille.id });
  const mk = async (name: string, permissions: unknown[], scope: unknown) => {
    const a = await invoke<{ id: string }>(page, 'access.createAccount', { name });
    const role = await invoke<{ id: string }>(page, 'access.createRole', { name: `Rôle ${name}`, permissions });
    await invoke(page, 'access.assign', { accountId: a.id, roleId: role.id, scope });
    return a;
  };
  const READ_ALL = { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } };
  await mk('Léa', [{ grant: { kind: 'group', group: 'history', nature: 'read' }, scope: { kind: 'workspace' } }, { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: alpha.id } }], { kind: 'workspace' });
  const bob = await mk('Bob', [READ_ALL], { kind: 'project', projectId: cache.id });
  const remi = await mk(
    'Rémi',
    [
      { grant: { kind: 'group', group: 'history', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'group', group: 'items', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: alpha.id } },
    ],
    { kind: 'workspace' },
  );
  await invoke(page, 'meetings.addParticipant', { meetingId: meeting.id, accountId: remi.id });
  // Refus de Bob sur Alpha. Attente changée par COORD-FUITES-D268 (fuite 4, relevée à la relance 1 : cet e2e n'avait pas été rejoué
  // avec la fuite 4) : Bob ne lit pas l'action, sa réponse est neutre (ni « Projet caché », ni Alpha) ; la trace garde le motif
  // rédigé pour lui (il nomme « Projet caché »), lue par l'administrateur seul — son refus n'est plus au Journal de Léa.
  await invoke(page, 'access.selectAccount', { accountId: bob.id });
  const neutre = await tryInvoke(page, 'items.get', { id: action.id });
  expect(neutre).toContain('élément introuvable, ou que le compte « Bob » ne lit pas');
  expect(neutre).not.toContain('Projet caché');
  // Refus ordinaire de Rémi (il lit l'action d'Alpha, sans pouvoir la modifier) : celui-ci reste au Journal du projet.
  await invoke(page, 'access.selectAccount', { accountId: remi.id });
  expect(await tryInvoke(page, 'items.update', { id: action.id, rev: action.rev, title: 'Refusé' })).toContain('FORBIDDEN');
  await invoke(page, 'access.selectAccount', { accountId: camille.id });

  // Léa : le refus ordinaire est listé (elle lit tout Alpha), motif neutre ; le refus rendu neutre à Bob n'y est pas ; rien du
  // projet caché, aucun oracle de texte.
  await useAccount(page, 'Léa');
  await nav(page, 'Journal');
  await expect(page.getByRole('heading', { name: 'Journal' })).toBeVisible();
  await expect(page.locator('tr[data-seq]').first()).toBeVisible();
  await expect(page.locator('tr[data-seq]').filter({ hasText: 'Refus : « Lire un objet » (items.get) pour le compte « Bob »' })).toHaveCount(0);
  const row = page.locator('tr[data-seq]').filter({ hasText: 'Refus : « Modifier un objet » (items.update) pour le compte « Rémi »' });
  await expect(row).toHaveCount(1);
  await row.getByRole('button', { name: /Détail/ }).click();
  await expect(page.locator('.history-audit-detail')).toContainText('Motif du refus non présenté');
  await expect(page.locator('body')).not.toContainText('Projet caché');
  await page.getByLabel('Texte', { exact: true }).fill('caché');
  await expect(page.locator('tr[data-seq]')).toHaveCount(0);
  await shot(page, 'sec2c-journal-lea');

  // Rémi : invité de la réunion (lecture dérivée de l'objet), rien de la réunion ni du projet caché à l'écran.
  await useAccount(page, 'Rémi');
  expect(await tryInvoke(page, 'items.get', { id: meeting.id })).toBe('ok');
  await nav(page, 'Journal');
  await expect(page.locator('tr[data-seq]').filter({ hasText: 'Alpha' }).first()).toBeVisible();
  await expect(page.locator('body')).not.toContainText('Copil secret');
  await expect(page.locator('body')).not.toContainText('Projet caché');
  await expect(page.getByLabel('Projet', { exact: true }).locator('option', { hasText: 'Projet caché' })).toHaveCount(0);
  await page.getByLabel('Texte', { exact: true }).fill('Copil');
  await expect(page.locator('tr[data-seq]')).toHaveCount(0);
  await shot(page, 'sec2c-journal-remi');

  // Administrateur : le motif d'origine reste lisible.
  await useAccount(page, 'Camille Test');
  await nav(page, 'Journal');
  const adminRow = page.locator('tr[data-seq]').filter({ hasText: 'Refus : « Lire un objet » (items.get) pour le compte « Bob »' });
  await adminRow.getByRole('button', { name: /Détail/ }).click();
  await expect(page.locator('.history-audit-detail')).toContainText('Projet caché');
  await app.close();
});
