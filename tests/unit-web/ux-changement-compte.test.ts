/**
 * Chantier U — LIV-20261006-0735-U (MC82-M-1) : changement de compte pendant le chargement de « Mon travail » et de
 * « Réunions ». Piste du relecteur, confirmée par cet essai sur le code d'avant : les droits sont lus sous le premier
 * compte, puis les appels partis après le changement s'exécutent sous le nouveau compte, qui n'a pas ce droit : un refus
 * est inscrit au Journal. L'essai simule le noyau (compte courant, refus inscrits) et change de compte après la lecture
 * des droits. Comme l'écran, il relit à la notification du changement (ou quitte l'écran). Attendu : le chargement
 * dépassé n'appelle plus le noyau, aucun refus n'est inscrit, la relecture donne les données du nouveau compte.
 * Limite (écrite dans `components/permissions.ts`) : un appel déjà parti quand le compte change ne peut pas être rappelé.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface Account {
  team: boolean;
  id: string | null;
  /** Projets lisibles (en équipe) ; `null` : tout. */
  readable: string[] | null;
}

const OWNER: Account = { team: false, id: null, readable: null };
const BOB: Account = { team: true, id: 'bob', readable: ['alpha'] };
const READS = ['projects.get', 'items.list', 'meetings.list', 'proposals.list'];

let current: Account = OWNER;
/** Appel après lequel le compte change (simule `access.selectAccount` fait par la personne ou l'essai). */
let switchAfter: string | null = null;
/** Réaction de l'écran à la notification du changement de compte (relecture ou départ de l'écran). */
let onSwitch: () => void = () => undefined;
/** Projet dont la lecture des droits échoue (erreur technique, pas un refus). */
let rightsFailFor: string | null = null;
const denials: string[] = [];
const dataCalls: string[] = [];

vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: vi.fn(async (method: string, params?: { projectId?: string; id?: string }) => {
    await Promise.resolve();
    const projectId = params?.projectId ?? params?.id;
    const key = `${method}:${projectId ?? ''}`;
    try {
      if (method === 'access.status') return { team: current.team, currentAccount: current.id ? { id: current.id, name: current.id } : null };
      if (method === 'access.myPermissions') {
        if (params?.projectId && params.projectId === rightsFailFor) throw new Error('lecture impossible');
        const ok = !params?.projectId ? current.readable === null : current.readable === null || current.readable.includes(params.projectId);
        return { account: current.id ? { id: current.id, name: current.id, active: true } : null, capabilities: READS.map((m) => ({ method: m, decision: ok ? 'granted' : 'denied' })) };
      }
      if (method === 'projects.list') return ['alpha', 'beta', 'gamma'].map((id) => ({ id, name: id }));
      // Lecture d'un projet : le noyau refuse (et inscrit le refus) si le compte courant ne lit pas ce projet.
      dataCalls.push(`${key}@${current.id ?? 'individuel'}`);
      if (current.team && current.readable && projectId && !current.readable.includes(projectId)) {
        denials.push(`${key}@${current.id}`);
        throw new Error('refusé');
      }
      if (method === 'projects.get') return { method: { definition: { types: [], workflows: [] } } };
      return [];
    } finally {
      if (switchAfter === key) {
        switchAfter = null;
        current = BOB;
        onSwitch();
      }
    }
  }),
}));

vi.mock('../../src/core/domain/cockpit', () => ({ computeCockpit: () => ({ overdue: [], pendingDecisions: [] }) }));

const { cancelMyWork, loadMyWork } = await import('../../src/renderer/features/my-work/data');
const { loadAllMeetings } = await import('../../src/renderer/features/meetings/AllMeetingsPage');

beforeEach(() => {
  current = OWNER;
  switchAfter = null;
  denials.length = 0;
  dataCalls.length = 0;
  onSwitch = () => undefined;
  rightsFailFor = null;
});

describe('changement de compte pendant un chargement', () => {
  it('« Mon travail » : le chargement dépassé s’arrête ; aucun refus ; relecture sous le nouveau compte', async () => {
    let reload: Promise<Awaited<ReturnType<typeof loadMyWork>>> | null = null;
    switchAfter = 'projects.list:';
    onSwitch = () => (reload = loadMyWork());
    await expect(loadMyWork()).rejects.toMatchObject({ name: 'SupersededLoadError' });
    const w = await reload!;
    expect(denials).toEqual([]);
    expect(w.projects.find((p) => p.project.id === 'alpha')!.skipped).toEqual([]);
    expect(w.projects.find((p) => p.project.id === 'beta')!.skipped).toEqual(READS);
  });

  it('« Mon travail » quitté pendant le chargement : plus aucun appel', async () => {
    switchAfter = 'projects.list:';
    onSwitch = () => cancelMyWork();
    await expect(loadMyWork()).rejects.toMatchObject({ name: 'SupersededLoadError' });
    expect(dataCalls).toEqual([]);
    expect(denials).toEqual([]);
  });

  it('« Réunions » : le chargement dépassé s’arrête ; aucun refus ; projets non lisibles comptés', async () => {
    let reload: Promise<Awaited<ReturnType<typeof loadAllMeetings>>> | null = null;
    switchAfter = 'projects.list:';
    onSwitch = () => (reload = loadAllMeetings());
    await expect(loadAllMeetings()).rejects.toMatchObject({ name: 'SupersededLoadError' });
    expect((await reload!).refused).toBe(2);
    expect(denials).toEqual([]);
  });

  it('« Réunions » : une erreur de lecture des droits d’un projet le compte en échec, sans abattre l’écran (MC84-U-2)', async () => {
    current = BOB;
    rightsFailFor = 'beta';
    const r = await loadAllMeetings();
    expect(r).toMatchObject({ refused: 1, failed: 1 });
    expect(denials).toEqual([]);
  });

  it('sans changement de compte : une seule lecture de chaque donnée', async () => {
    await loadMyWork();
    expect(dataCalls).toHaveLength(12);
    expect(denials).toEqual([]);
  });
});
