/**
 * V-03 (vérification du 22/12/2026 des corrections de l'audit) — durée de conservation des projets clos (FDP-09, D-480) : la copie de
 * sécurité qui précède un effacement dure ; un geste fait pendant elle (geler, retirer ou allonger la règle, rouvrir) est accepté et
 * arrête l'effacement de ce qu'il vise. Une fois l'effacement fait, le refus dit ce qui s'est passé et où est la copie.
 */
import { randomUUID } from 'node:crypto';
import { readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { runRetentionTick } from '../../src/backend/modules/retention';
import { WorkspaceLock } from '../../src/backend/workspace/lock';
import { BACKUP_PORT, type BackupPort } from '../../src/core/backup/port';
import { TRASH_PORT, type TrashPort } from '../../src/core/trash/port';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let id: string;
let autre: string;
const clock = { t: 0 };
const at = (day: string) => {
  clock.t = Date.parse(`${day}T10:00:00.000Z`);
};
const existe = (projet = id) => app.requireSession().db.get('SELECT 1 AS x FROM projects WHERE id = ?', projet) !== undefined;
const copies = () => readdirSync(join(app.requireSession().info.directory, 'files', 'backup', 'auto')).filter((f) => f.startsWith('avant-effacement-'));
const rev = async (projet = id) => (await app.call('projects.get', { id: projet })).project.rev;

async function projetClos(name: string): Promise<string> {
  const p = (await app.call('projects.create', { name, methodKey: 'exemple.simple_pilotage' })).id;
  await app.call('projects.close', { id: p, rev: await rev(p), kind: 'approved', comment: 'Terminé' });
  return p;
}
async function regler(years: number, mode: 'announce' | 'erase') {
  const { fingerprint } = await app.call('retention.preview', { years, mode });
  return app.call('retention.setRule', { years, mode, fingerprint });
}

/** Deux projets clos, règle d'un an, annonce faite et vue : leur effacement est à échéance. */
beforeEach(async () => {
  env = testEnv();
  at('2024-01-10');
  app = env.makeApp({ clock: () => new Date(clock.t), secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS', password: randomUUID(), rememberOnStation: true });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  [id, autre] = [await projetClos('Ancien'), await projetClos('Autre')];
  at('2025-02-10');
  await regler(1, 'announce');
  await regler(1, 'erase');
  at('2025-03-05');
  await app.call('retention.reminderShown');
  at('2025-03-12');
});
afterEach(() => {
  vi.restoreAllMocks();
  env.cleanup();
});

/** Effacement (passage automatique par défaut) pendant lequel `geste` est demandé, juste après l'écriture de la copie de sécurité. */
async function passageAvec(geste: () => Promise<unknown>, effacement: () => Promise<unknown> = () => runRetentionTick(app)): Promise<string> {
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
  try {
    await effacement();
  } finally {
    port.safetyCopy = copier;
  }
  return reponse;
}

describe('geste demandé pendant la copie de sécurité qui précède un effacement', () => {
  it('projet rouvert : il n’est pas effacé, l’autre part', async () => {
    expect(await passageAvec(async () => app.call('projects.reopen', { id, rev: await rev(), reason: 'Reprise' }))).toBe('accepté');
    expect([existe(), existe(autre)]).toEqual([true, false]);
  });

  it('« Geler » : accepté ; ce projet n’est pas effacé, l’autre part, et la copie faite pour lui reste', async () => {
    expect(await passageAvec(() => app.call('retention.hold', { projectId: id, reason: 'Contentieux' }))).toBe('accepté');
    expect([existe(), existe(autre)]).toEqual([true, false]);
    const etat = await app.call('retention.state');
    expect(etat.projects.find((p) => p.id === id)?.hold).toMatchObject({ reason: 'Contentieux' });
    expect(etat.report).toMatchObject({ projects: 1 });
    expect(copies()).toHaveLength(1);
    // Et pas davantage au passage suivant.
    expect(await runRetentionTick(app)).toBe('idle');
    expect(existe()).toBe(true);
  });

  it('« Geler » les deux : rien ne part, la copie devenue inutile est retirée, sans message d’échec', async () => {
    const geler = (projectId: string) => app.call('retention.hold', { projectId, reason: 'Contentieux' });
    expect(await passageAvec(() => geler(id).then(() => geler(autre)))).toBe('accepté');
    expect([existe(), existe(autre), copies()]).toEqual([true, true, []]);
    expect((await app.call('retention.state')).blocked).toBeNull();
  });

  it('« Retirer la règle » : accepté ; rien ne part, ni maintenant ni plus tard, et la copie est retirée', async () => {
    expect(await passageAvec(() => app.call('retention.clearRule'))).toBe('accepté');
    expect([existe(), existe(autre), copies()]).toEqual([true, true, []]);
    expect(await app.call('retention.state')).toMatchObject({ rule: null, blocked: null, report: null });
    at('2030-01-01');
    expect(await runRetentionTick(app)).toBe('idle');
  });

  it('durée allongée, ou « signaler seulement » : accepté, rien ne part, et la copie est retirée', async () => {
    expect(await passageAvec(() => regler(5, 'erase'))).toBe('accepté');
    expect([existe(), existe(autre), copies()]).toEqual([true, true, []]);
    await regler(1, 'erase');
    at('2025-04-08');
    await app.call('retention.reminderShown');
    at('2025-04-20');
    expect(await passageAvec(() => regler(1, 'announce'))).toBe('accepté');
    expect([existe(), existe(autre), copies()]).toEqual([true, true, []]);
  });

  it('« Effacer maintenant » : gelé pendant la copie, le projet reste et le refus le dit ; règle retirée, de même', async () => {
    const effacer = () => app.call('retention.eraseNow', { projectId: id, confirmName: 'Ancien' });
    await expect(passageAvec(() => app.call('retention.hold', { projectId: id, reason: 'Contentieux' }), effacer)).rejects.toThrow(/gelé, prêté ou rouvert : rien n’a été effacé/);
    await app.call('retention.release', { projectId: id });
    await expect(passageAvec(() => app.call('retention.clearRule'), effacer)).rejects.toThrow(/Aucune durée de conservation n’est réglée : rien n’a été effacé/);
    expect([existe(), existe(autre), copies()]).toEqual([true, true, []]);
  });

  it('un second effacement pendant la copie du premier est refusé, avec une phrase vraie', async () => {
    expect(await passageAvec(() => app.call('retention.eraseNow', { projectId: autre, confirmName: 'Autre' }), () => app.call('retention.eraseNow', { projectId: id, confirmName: 'Ancien' }))).toMatch(
      /copie de sécurité d’un autre effacement est en cours.*Ce projet n’a pas été effacé/,
    );
    expect([existe(), existe(autre)]).toEqual([false, true]);
  });
});

describe('geste demandé une fois l’effacement commencé', () => {
  it('projet déjà effacé : « Geler » et « Dégeler » disent qu’il est trop tard et où est la copie, tant qu’elle est gardée', async () => {
    expect(await runRetentionTick(app)).toBe('erased');
    const [copie] = copies();
    for (const geste of [() => app.call('retention.hold', { projectId: id, reason: 'Contentieux' }), () => app.call('retention.release', { projectId: id })]) {
      const e = await geste().then(
        () => null,
        (x: Error) => x,
      );
      expect(e?.message).toMatch(/a été effacé par la durée de conservation : ce geste arrive trop tard/);
      expect(e?.message).toContain(`« ${copie} »`);
      expect(e?.message).toContain('files/backup/auto');
    }
    unlinkSync(join(app.requireSession().info.directory, 'files', 'backup', 'auto', copie!));
    await expect(app.call('retention.hold', { projectId: id, reason: 'Contentieux' })).rejects.toThrow(/trop tard et n’a rien changé\.$/);
    await expect(app.call('retention.hold', { projectId: randomUUID(), reason: 'Contentieux' })).rejects.toMatchObject({ code: 'NOT_FOUND', message: expect.not.stringContaining('trop tard') });
  });

  it('pendant l’effacement lui-même : refusé, rien ne change, et la copie est nommée', async () => {
    const service = app.requireSession().service<{ hold(p: string, r: string): unknown }>('retention', () => {
      throw new Error('absent');
    });
    const corbeille = app.requireSession().service<TrashPort>(TRASH_PORT, () => {
      throw new Error('absent');
    });
    const effacer = corbeille.eraseClosedProject;
    const refus: string[] = [];
    corbeille.eraseClosedProject = (projet, o) => {
      try {
        service.hold(autre, 'Contentieux');
      } catch (e) {
        refus.push((e as Error).message);
      }
      return effacer(projet, o);
    };
    expect(await runRetentionTick(app)).toBe('erased');
    expect(refus).toHaveLength(2);
    expect(refus[0]).toContain('Un effacement a déjà commencé');
    expect(refus[0]).toContain(`« ${copies()[0]} »`);
  });
});

it('espace repris ailleurs pendant la copie : rien n’est effacé, la copie est retirée ; ensuite, plus aucun passage', async () => {
  let repris = false;
  vi.spyOn(WorkspaceLock.prototype, 'stillOwned').mockImplementation(() => !repris);
  const reprendre = () => Promise.resolve((repris = true));
  await expect(passageAvec(reprendre, () => app.call('retention.eraseNow', { projectId: id, confirmName: 'Ancien' }))).rejects.toMatchObject({ code: 'WORKSPACE_LOCKED' });
  expect([existe(), copies()]).toEqual([true, []]);
  repris = false;
  expect(await passageAvec(reprendre)).toBe('accepté');
  // Déjà repris : ni copie de sécurité faite pour rien, ni vieille copie retirée dans l'espace d'un autre poste.
  const port = app.requireSession().service<BackupPort>(BACKUP_PORT, () => {
    throw new Error('sauvegarde absente');
  });
  const [copie, anciennes] = [vi.spyOn(port, 'safetyCopy'), vi.spyOn(port, 'safetyCopies')];
  expect(await runRetentionTick(app)).toBe('idle');
  await expect(app.call('retention.eraseNow', { projectId: id, confirmName: 'Ancien' })).rejects.toMatchObject({ code: 'WORKSPACE_LOCKED' });
  expect([copie.mock.calls.length, anciennes.mock.calls.length]).toEqual([0, 0]);
  expect([existe(), existe(autre), copies()]).toEqual([true, true, []]);
});
