/** Un programme par emplacement partagé (D-490) : silence, réponse immédiate ensuite, un seul nouvel essai, programmes bloqués bornés. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SharedFolders, type Answer } from '../../src/backend/shared/folders';
import { SHARED_FOLDER_RULES as R } from '../../src/backend/shared/rules';
import type { RunnerEvents } from '../../src/backend/shared/runner';
import type { ToProgram } from '../../src/backend/shared/wire';

/** Programme joué à la main : ce qu'il a reçu, ce qu'il répond, quand il finit. */
interface Faux {
  events: RunnerEvents;
  recus: ToProgram[];
  arrete: boolean;
}
let programmes: Faux[];
let dossiers: SharedFolders;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  programmes = [];
  dossiers = new SharedFolders((events) => {
    const faux: Faux = { events, recus: [], arrete: false };
    programmes.push(faux);
    return { send: (m) => void faux.recus.push(m), stop: () => void (faux.arrete = true) };
  });
});
afterEach(() => {
  dossiers.stopAll();
  vi.useRealTimers();
});

const demande = (lieu: string, silenceMs = 1_000) => {
  const suivi: { recu: Answer<unknown> | Error | null } = { recu: null };
  void dossiers.run(lieu, `/${lieu}`, 'touch', { path: `/${lieu}` }, { silenceMs }).then(
    (a) => (suivi.recu = a),
    (e: Error) => (suivi.recu = e),
  );
  return suivi;
};
const passe = async (ms: number) => {
  await vi.advanceTimersByTimeAsync(ms);
  await new Promise((done) => setImmediate(done)); // tour de boucle laissé aux réponses déjà arrivées
};
const repond = async (p: Faux, i = p.recus.length - 1) => {
  p.events.message({ id: p.recus[i]!.id, value: null });
  await passe(0);
};

describe('emplacement muet', () => {
  it('son programme est arrêté au terme du silence ; les demandes suivantes ont leur réponse tout de suite ; un autre emplacement travaille', async () => {
    const lente = demande('A');
    const autre = demande('B');
    await passe(0);
    await repond(programmes[1]!);
    expect(autre.recu).toEqual({ value: null });
    await passe(999);
    expect(lente.recu).toBeNull();
    await passe(1);
    expect(lente.recu).toEqual({ silent: 'noAnswer' });
    expect(programmes[0]!.arrete).toBe(true);
    expect(programmes[1]!.arrete).toBe(false);
    const suivante = demande('A');
    await passe(0);
    expect(suivante.recu).toEqual({ silent: 'noAnswer' });
    expect(programmes).toHaveLength(2);
  });

  it('tant que le geste avance, il n’est pas coupé', async () => {
    const copie = demande('A');
    await passe(0);
    for (let i = 0; i < 5; i++) {
      await passe(900);
      programmes[0]!.events.message({ id: programmes[0]!.recus[0]!.id, alive: true });
    }
    expect(copie.recu).toBeNull();
    await repond(programmes[0]!);
    expect(copie.recu).toEqual({ value: null });
  });

  it('partie locale occupée ailleurs pendant tout le délai : la réponse déjà arrivée est lue, l’emplacement n’est pas dit muet', async () => {
    const suivi = demande('A');
    await passe(0);
    vi.setSystemTime(Date.now() + 5_000);
    await passe(1_000);
    expect(suivi.recu).toBeNull();
    await repond(programmes[0]!);
    expect(suivi.recu).toEqual({ value: null });
  });

  it('un seul nouvel essai, pour tous ceux qui attendent ; au retour, chacun a sa réponse', async () => {
    demande('A');
    await passe(1_000);
    await passe(R.unreachableForMs);
    const attente = [demande('A'), demande('A'), demande('A')];
    await passe(0);
    const essai = programmes[1]!;
    expect(essai.recus).toHaveLength(1);
    await repond(essai);
    expect(essai.recus).toHaveLength(4);
    for (const i of [1, 2, 3]) await repond(essai, i);
    expect(attente.map((a) => a.recu)).toEqual([{ value: null }, { value: null }, { value: null }]);
  });

  it('un geste seul en retard ne condamne pas l’emplacement : les autres répondent', async () => {
    const retard = demande('A');
    const court = demande('A');
    await passe(500);
    await repond(programmes[0]!, 1);
    await passe(500);
    expect(court.recu).toEqual({ value: null });
    expect(retard.recu).toEqual({ silent: 'notChecked' });
    expect(programmes[0]!.arrete).toBe(false);
    expect(programmes[0]!.recus.at(-1)).toMatchObject({ drop: true });
  });
});

describe('programmes arrêtés qui ne finissent pas', () => {
  /** Laisse `lieu` se taire une fois de plus. */
  const seTait = async (lieu: string) => {
    demande(lieu);
    await passe(R.probeMs + 1_000);
    await passe(R.unreachableForMs);
  };

  it(`au plus ${R.maxStuckPerLocation} par emplacement ; dès que l’un finit, un nouveau part`, async () => {
    for (let i = 0; i < 5; i++) await seTait('A');
    expect(programmes).toHaveLength(R.maxStuckPerLocation);
    const refuse = demande('A');
    await passe(0);
    expect(refuse.recu).toEqual({ silent: 'noAnswer' });
    programmes[0]!.events.ended();
    await passe(R.unreachableForMs);
    const reprise = demande('A');
    await passe(0);
    await repond(programmes[2]!);
    await repond(programmes[2]!);
    expect(reprise.recu).toEqual({ value: null });
  });

  it(`au plus ${R.maxStuck} en tout ; un emplacement de plus n’est pas dit muet`, async () => {
    for (let i = 0; i < R.maxStuck; i++) await seTait(`L${i}`);
    expect(programmes).toHaveLength(R.maxStuck);
    const autre = demande('Z');
    await passe(0);
    expect(autre.recu).toEqual({ silent: 'notChecked' });
  });
});

describe('fin d’un programme', () => {
  it('tombé tout seul : une erreur, pas un silence ; la demande suivante en lance un autre', async () => {
    const perdue = demande('A');
    await passe(0);
    programmes[0]!.events.ended();
    await passe(0);
    expect(perdue.recu).toMatchObject({ code: 'INTERNAL' });
    const suivante = demande('A');
    await passe(0);
    await repond(programmes[1]!);
    expect(suivante.recu).toEqual({ value: null });
  });

  it('sans demande, il s’arrête ; à la fermeture de l’application, tous s’arrêtent sans être attendus', async () => {
    demande('A');
    await passe(0);
    await repond(programmes[0]!);
    await passe(R.idleMs);
    expect(programmes[0]!.arrete).toBe(true);
    const enCours = demande('A');
    await passe(0);
    dossiers.stopAll();
    await passe(0);
    expect(programmes[1]!.arrete).toBe(true);
    expect(enCours.recu).toEqual({ silent: 'notChecked' });
  });
});
