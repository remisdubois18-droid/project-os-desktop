/**
 * Vérification des corrections de l'audit du 21/12/2026 (`docs/qualite/audit-2112/VERIFICATION.md`, défaut V-03) — durée de conservation
 * des projets clos (FDP-09, D-480) : « Geler » ou « Retirer la règle » demandé pendant l'écriture de la copie de sécurité est refusé,
 * puis le projet est effacé. Rouvrir le projet au même moment, lui, arrête bien l'effacement (témoin).
 *
 * `defautConnu` : l'attente juste échoue aujourd'hui. Quand le défaut est corrigé, l'essai rougit et demande de retirer l'enveloppe.
 */
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { runRetentionTick } from '../../src/backend/modules/retention';
import { BACKUP_PORT, type BackupPort } from '../../src/core/backup/port';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let id: string;
const clock = { t: 0 };
const at = (day: string) => {
  clock.t = Date.parse(`${day}T10:00:00.000Z`);
};
const existe = () => app.requireSession().db.get('SELECT 1 AS x FROM projects WHERE id = ?', id) !== undefined;
const rev = async () => (await app.call('projects.get', { id })).project.rev;

/** Réussit tant que `attendu` échoue ; rougit dès qu'il passe. */
function defautConnu(attendu: () => unknown): void {
  let corrige = true;
  try {
    attendu();
  } catch {
    corrige = false;
  }
  expect(corrige, 'Défaut corrigé : garder l’attente, retirer `defautConnu`.').toBe(false);
}

/** Projet clos, règle d'un an, annonce faite et vue : l'effacement est à échéance. */
beforeEach(async () => {
  env = testEnv();
  at('2024-01-10');
  app = env.makeApp({ clock: () => new Date(clock.t), secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS', password: randomUUID(), rememberOnStation: true });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  id = (await app.call('projects.create', { name: 'Ancien', methodKey: 'exemple.simple_pilotage' })).id;
  await app.call('projects.close', { id, rev: await rev(), kind: 'approved', comment: 'Terminé' });
  at('2025-02-10');
  for (const mode of ['announce', 'erase'] as const) {
    const { fingerprint } = await app.call('retention.preview', { years: 1, mode });
    await app.call('retention.setRule', { years: 1, mode, fingerprint });
  }
  at('2025-03-05');
  await app.call('retention.reminderShown');
  at('2025-03-12');
});
afterEach(() => env.cleanup());

/** Passage automatique pendant lequel `geste` est demandé, juste après l'écriture de la copie de sécurité. */
async function passageAvec(geste: () => Promise<unknown>): Promise<string> {
  const port = app.requireSession().service<BackupPort>(BACKUP_PORT, () => {
    throw new Error('sauvegarde absente');
  });
  const copier = port.safetyCopy.bind(port);
  let reponse = 'geste non demandé';
  port.safetyCopy = async () => {
    const copie = await copier();
    reponse = await geste().then(
      () => 'accepté',
      (e: Error) => e.message,
    );
    return copie;
  };
  await runRetentionTick(app);
  return reponse;
}

describe('geste demandé pendant la copie de sécurité qui précède un effacement', () => {
  it('témoin : projet rouvert, il n’est pas effacé', async () => {
    expect(await passageAvec(async () => app.call('projects.reopen', { id, rev: await rev(), reason: 'Reprise' }))).toBe('accepté');
    expect(existe()).toBe(true);
  });

  it('« Geler » : le projet n’est pas effacé', async () => {
    expect(await passageAvec(() => app.call('retention.hold', { projectId: id, reason: 'Contentieux' }))).not.toBe('geste non demandé');
    defautConnu(() => expect(existe()).toBe(true));
  });

  it('« Retirer la règle » : le projet n’est pas effacé', async () => {
    expect(await passageAvec(() => app.call('retention.clearRule'))).not.toBe('geste non demandé');
    defautConnu(() => expect(existe()).toBe(true));
  });
});
