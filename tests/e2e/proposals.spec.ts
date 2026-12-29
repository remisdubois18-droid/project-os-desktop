/**
 * Pré-câblage P3-6 (D-08, D2-8) — onglet « Propositions » d'un projet, dans l'application assemblée : une proposition
 * de modification (avant et après) et une proposition de transition (état de départ et état visé) faites au nom d'une
 * extension sont validées par une personne ; une proposition périmée (ce qu'elle change a changé depuis, D-584) ne s'accepte
 * pas et se rejette ; un changement de statut bloqué se débloque dès que la fiche est remplie ; une transition à commentaire obligatoire exige
 * une note (revue P3-6, P36-3) ; une proposition de création d'une réunion renvoie à l'écran de la réunion, nommée et ouverte d'ici ; réunion
 * à la corbeille : la proposition se rejette ici.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

interface ItemLike {
  id: string;
  rev: number;
  title: string;
  state: string;
}

test('propositions de modification et de transition validées dans l’onglet « Propositions » ; proposition périmée rejetée', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace propositions');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace propositions'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace propositions');

    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    const a = await api<ItemLike>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Recenser les besoins', fields: { priorite: 'normale' } });
    const b = await api<ItemLike>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Rédiger le cahier des charges' });
    const to = (await api<{ to: string; allowed: boolean }[]>(page, 'items.availableTransitions', { id: b.id })).find((t) => t.allowed)!.to;
    const src = { projectId: project.id, sourceKind: 'extension', sourceExcerpt: 'Extension « essai » 1.0.0' };
    await api(page, 'proposals.create', { ...src, kind: 'update', itemId: a.id, baseRev: a.rev, payload: { title: 'Recenser et prioriser les besoins', fields: { priorite: 'haute' } } });
    await api(page, 'proposals.create', { ...src, kind: 'transition', itemId: b.id, baseRev: b.rev, to });
    const d = await api<ItemLike>(page, 'items.create', { projectId: project.id, typeKey: 'decision', title: 'Choisir l’hébergement' });
    await api(page, 'proposals.create', { ...src, kind: 'transition', itemId: d.id, baseRev: d.rev, to: 'abandonnee' });
    await api(page, 'proposals.create', { projectId: project.id, sourceKind: 'meeting', targetTypeKey: 'action', payload: { title: 'Action notée en réunion' } });
    // Modification proposée en réunion (se valide ici : seule une création est renvoyée à la réunion), puis rendue périmée.
    const c = await api<ItemLike>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Préparer la recette', fields: { priorite: 'normale' } });
    await api(page, 'proposals.create', { projectId: project.id, sourceKind: 'meeting', kind: 'update', itemId: c.id, baseRev: c.rev, payload: { fields: { priorite: 'haute' } } });
    await api(page, 'items.update', { id: c.id, rev: c.rev, fields: { priorite: 'basse' } });

    await ouvrirProjet(page, 'Refonte intranet');
    await expect(page.getByRole('heading', { name: /Refonte intranet/ })).toBeVisible();
    await ongletProjet(page, 'Propositions', { exact: true });
    await expect(page.getByRole('heading', { name: 'Propositions à valider (5)' })).toBeVisible();

    // Modification d'une réunion, périmée : colonne « Actuel », boutons présents (pas de renvoi), « Accepter » absent.
    const fromMeeting = page.locator('[data-testid="proposal"][data-kind="update"]', { hasText: 'Préparer la recette' });
    await expect(fromMeeting.getByTestId('proposal-changes').getByRole('columnheader', { name: 'Actuel' })).toBeVisible();
    await expect(fromMeeting.getByTestId('proposal-changes').getByRole('row', { name: /Priorité Normale Basse Haute/ })).toBeVisible();
    await expect(fromMeeting.getByText('À valider dans l’écran de la réunion.')).toHaveCount(0);
    await expect(fromMeeting.getByRole('button', { name: /Accepter/ })).toHaveCount(0);
    await fromMeeting.getByRole('button', { name: /Rejeter/ }).click();
    await expect(page.getByRole('heading', { name: 'Propositions à valider (4)' })).toBeVisible();

    // Proposition de création d'une réunion : validée dans l'écran de la réunion, aucune action ici.
    const meeting = page.locator('[data-testid="proposal"]', { hasText: 'Action notée en réunion' });
    await expect(meeting.getByText('À valider dans l’écran de la réunion.')).toBeVisible();
    await expect(meeting.getByRole('button')).toHaveCount(0);

    // Transition à commentaire obligatoire : « Accepter » reste inactif sans note, puis la note devient le commentaire.
    const abandon = page.locator('[data-testid="proposal"][data-kind="transition"]', { hasText: 'Choisir l’hébergement' });
    await expect(abandon.getByRole('button', { name: /Accepter/ })).toBeDisabled();
    await abandon.getByLabel(/Note de décision/).fill('Hébergement retenu ailleurs');
    await abandon.getByRole('button', { name: /Accepter/ }).click();
    await expect(page.getByText('Proposition acceptée')).toBeVisible();
    expect((await api<ItemLike>(page, 'items.get', { id: d.id })).state).toBe('abandonnee');
    await expect(page.getByRole('heading', { name: 'Propositions à valider (3)' })).toBeVisible();

    // Modification : avant et après, puis acceptation.
    const update = page.locator('[data-testid="proposal"][data-kind="update"][data-status="pending"]', { hasText: 'Recenser' });
    const changes = update.getByTestId('proposal-changes');
    await expect(changes.getByRole('row', { name: /Titre Recenser les besoins Recenser et prioriser les besoins/ })).toBeVisible();
    await expect(changes.getByRole('row', { name: /Priorité Normale Haute/ })).toBeVisible();
    await update.getByRole('button', { name: /Accepter/ }).click();
    await expect(page.getByRole('heading', { name: 'Propositions à valider (2)' })).toBeVisible();
    expect((await api<ItemLike>(page, 'items.get', { id: a.id })).title).toBe('Recenser et prioriser les besoins');

    // Un autre changement de l'élément (son titre) ne périme pas la transition (D-584) ; un changement de statut, si.
    const current = await api<ItemLike>(page, 'items.get', { id: b.id });
    const renamed = await api<ItemLike>(page, 'items.update', { id: b.id, rev: current.rev, title: 'Rédiger le cahier des charges (v2)' });
    const waiting = page.locator('[data-testid="proposal"][data-kind="transition"]', { hasText: 'Rédiger le cahier des charges (v2)' });
    await expect(waiting.getByRole('button', { name: /Accepter/ })).toBeEnabled();
    await expect(waiting.getByText('Périmée')).toHaveCount(0);
    const other = (await api<{ to: string; allowed: boolean; commentRequired?: boolean }[]>(page, 'items.availableTransitions', { id: b.id })).find((t) => t.allowed && t.to !== to)!;
    const moved = await api<ItemLike>(page, 'items.transition', { id: b.id, rev: renamed.rev, to: other.to, ...(other.commentRequired ? { comment: 'Décidé hors proposition' } : {}) });
    const transition = page.locator('[data-testid="proposal"][data-kind="transition"]', { hasText: 'Rédiger le cahier des charges' });
    await expect(transition.getByTestId('proposal-transition')).toContainText('→');
    await expect(transition.getByText('Périmée')).toBeVisible();
    await expect(transition.getByRole('button', { name: /Accepter/ })).toHaveCount(0);
    await expect(transition.getByText(/Ce que la proposition change a été modifié depuis/)).toBeVisible();
    await transition.getByLabel(/Note de décision/).fill('Objet modifié depuis');
    await transition.getByRole('button', { name: /Rejeter/ }).click();
    await expect(page.getByRole('heading', { name: 'Propositions à valider (1)' })).toBeVisible();
    await expect(page.getByText(/Rejetée par Camille Test .* — «\sObjet modifié depuis\s»/)).toBeVisible();
    expect((await api<ItemLike>(page, 'items.get', { id: b.id })).state).toBe(moved.state);

    // Changement de statut bloqué : la raison est dite ; la fiche remplie, la même proposition s'accepte sans quitter l'écran.
    const risk = await api<ItemLike>(page, 'items.create', { projectId: project.id, typeKey: 'risque', title: 'Livraison en retard' });
    await api(page, 'proposals.create', { ...src, kind: 'transition', itemId: risk.id, baseRev: risk.rev, to: 'en_traitement' });
    const blocked = page.locator('[data-testid="proposal"][data-kind="transition"]', { hasText: 'Livraison en retard' });
    await expect(blocked.getByTestId('proposal-blocked')).toContainText('Changement de statut actuellement bloqué : Choisissez une stratégie de traitement. La proposition');
    await expect(blocked.getByRole('button', { name: /Accepter/ })).toBeDisabled();
    await api(page, 'items.update', { id: risk.id, rev: risk.rev, fields: { strategie: 'reduire' } });
    await expect(blocked.getByTestId('proposal-blocked')).toHaveCount(0);
    await blocked.getByRole('button', { name: /Accepter/ }).click();
    await expect.poll(async () => (await api<ItemLike>(page, 'items.get', { id: risk.id })).state).toBe('en_traitement');
  } finally {
    await app.close();
  }
});

test('proposition née en réunion : la réunion est nommée et s’ouvre ; à la corbeille, la proposition se rejette avec un motif', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace propositions');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace propositions'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace propositions');

    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    const { meeting } = await api<{ meeting: ItemLike }>(page, 'meetings.schedule', { projectId: project.id, title: 'Point d’équipe', date: '2026-12-17' });
    await api(page, 'meetings.createProposal', { meetingId: meeting.id, targetTypeKey: 'action', title: 'Relancer le fournisseur' });

    await ouvrirProjet(page, 'Refonte intranet');
    await ongletProjet(page, 'Propositions', { exact: true });
    const row = page.locator('[data-testid="proposal"]', { hasText: 'Relancer le fournisseur' });
    await expect(row.getByTestId('proposal-meeting')).toContainText('R-1 « Point d’équipe », 17/12/2026');
    await row.getByRole('button', { name: 'Ouvrir la réunion R-1 — Relancer le fournisseur' }).click();
    await expect(page.locator('.meetings-meeting[data-meeting-ref="R-1"]')).toBeVisible();

    const now = await api<ItemLike>(page, 'items.get', { id: meeting.id });
    await api(page, 'items.delete', { id: now.id, rev: now.rev });
    await ongletProjet(page, 'Propositions', { exact: true });
    await expect(row.getByText(/Cette réunion est à la corbeille/)).toBeVisible();
    await expect(row.getByRole('button', { name: /Rejeter/ })).toBeDisabled();
    await row.getByLabel(/Motif du rejet/).fill('Fournisseur déjà relancé');
    await row.getByRole('button', { name: /Rejeter/ }).click();
    await expect(page.getByRole('heading', { name: 'Propositions à valider (0)' })).toBeVisible();
    await expect(page.getByText(/Rejetée par Camille Test .* — «\sFournisseur déjà relancé\s»/)).toBeVisible();
  } finally {
    await app.close();
  }
});
