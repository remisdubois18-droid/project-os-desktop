/**
 * Chantier BAO-12 — aides d'essai de la matrice RACI : lire la matrice et appliquer un changement **par l'API réelle**, dans
 * l'ordre exact que rend `planRaciChange` (comme le fait l'écran : création d'abord, puis retraits, arrêt au premier refus).
 */
import type { BackendApp } from '../../../src/backend/app/backend-app';
import { computeRaciMatrix, isRaciKind, planRaciChange, resolveStakeholdersConfig, type RaciLetter, type RaciMatrix } from '../../../src/core/stakeholders';

export async function matriceDe(app: BackendApp, projectId: string): Promise<RaciMatrix> {
  const def = (await app.call('projects.get', { id: projectId })).method.definition;
  const items = await app.call('items.list', { projectId });
  const links = (await app.call('links.list', { projectId })).filter((l) => isRaciKind(l.kind));
  return computeRaciMatrix(def, resolveStakeholdersConfig(def).config!, items, links, { scope: 'all' });
}

export const lettres = (m: RaciMatrix, activityId: string, stakeholderId: string): string =>
  m.rows
    .find((r) => r.activity.id === activityId)!
    .cells.find((c) => c.stakeholderId === stakeholderId)!
    .letters.map((l) => l.letter)
    .join('');

/** Amène la cellule à la lettre voulue ; une étape refusée arrête la suite et l'erreur remonte. */
export async function poser(app: BackendApp, projectId: string, activityId: string, stakeholderId: string, target: RaciLetter | null): Promise<number> {
  const cell = (await matriceDe(app, projectId)).rows.find((r) => r.activity.id === activityId)!.cells.find((c) => c.stakeholderId === stakeholderId)!;
  const steps = planRaciChange(cell, target);
  for (const s of steps) {
    if (s.op === 'create') await app.call('links.create', { projectId, fromId: s.fromId, toId: s.toId, kind: s.kind });
    else await app.call('links.delete', { id: s.linkId });
  }
  return steps.length;
}
