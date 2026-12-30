/**
 * W5-1 (D-222, Demande W4-4-D1) — les gardes de sortie sont asynchrones et passent par la fenêtre de l'application :
 * plus aucun `window.confirm` dans `src/renderer` ; rien ne change d'écran avant la réponse ; une seule fenêtre même si
 * l'on sollicite deux fois la garde ; « Continuer » laisse l'écran intact.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const askConfirm = vi.fn<(r: unknown) => Promise<boolean>>();
vi.mock('../../src/renderer/components/confirm-dialog', () => ({ askConfirm: (r: unknown) => askConfirm(r) }));

const leaveGuard = await import('../../src/renderer/components/leave-guard');
const { confirmLeaveGuards, registerDirtyGuard, LEAVE_FORM_MESSAGE } = leaveGuard;
const { guardedNavigator, closeWorkspaceGuarded } = await import('../../src/renderer/shell/menu/model');

// Lecture des sources (le projet web n'a pas les types de Node : import par nom variable, comme `w4-4-confirmations`).
const nodeFs = 'node:fs';
const fs = (await import(nodeFs)) as {
  readdirSync(d: string, o: { withFileTypes: true }): { name: string; isDirectory(): boolean }[];
  readFileSync(f: string, e: 'utf8'): string;
};
// `fileURLToPath` (comme t12-sans-methode-cachee) : sous Windows, `pathname` d'une URL `file:` rend « /D:/… », qui n'est pas un chemin
// du système (lecteur, dossier partagé `\\serveur\…`, caractères encodés) ; sous Linux, même chaîne que `decodeURIComponent(pathname)`.
const nodeUrl = 'node:url';
const { fileURLToPath } = (await import(nodeUrl)) as { fileURLToPath(u: URL): string };
const RENDERER = fileURLToPath(new URL('../../src/renderer', import.meta.url)).replace(/[\\/]$/, '');
function fichiers(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = `${dir}/${e.name}`;
    return e.isDirectory() ? fichiers(p) : /\.(ts|tsx)$/.test(e.name) ? [p] : [];
  });
}

afterEach(() => askConfirm.mockReset());

describe('W5-1 — plus aucune boîte du système', () => {
  it('zéro window.confirm dans src/renderer', () => {
    const trouvees = fichiers(RENDERER).filter((f) => /window\.confirm\(/.test(fs.readFileSync(f, 'utf8')));
    expect(trouvees).toEqual([]);
  });
});

describe('W5-1 — confirmLeaveGuards', () => {
  it('rien de sale : aucune fenêtre, réponse vraie', async () => {
    expect(await confirmLeaveGuards()).toBe(true);
    expect(askConfirm).not.toHaveBeenCalled();
  });

  it('saisie sale : fenêtre de l’application, mots du geste ; Continuer = faux, Quitter = vrai', async () => {
    const off = registerDirtyGuard({ dirty: () => true });
    askConfirm.mockResolvedValueOnce(false);
    expect(await confirmLeaveGuards()).toBe(false);
    askConfirm.mockResolvedValueOnce(true);
    expect(await confirmLeaveGuards()).toBe(true);
    expect(askConfirm.mock.calls[0]![0]).toEqual({
      title: 'Quitter sans enregistrer ?',
      message: LEAVE_FORM_MESSAGE,
      confirmLabel: 'Quitter sans enregistrer',
      cancelLabel: 'Continuer la saisie',
    });
    off();
  });

  it('deux demandes pendant que la fenêtre est ouverte : une seule fenêtre, même réponse', async () => {
    const off = registerDirtyGuard({ dirty: () => true });
    let repondre!: (v: boolean) => void;
    askConfirm.mockReturnValueOnce(new Promise<boolean>((r) => (repondre = r)));
    const a = confirmLeaveGuards();
    const b = confirmLeaveGuards();
    repondre(true);
    expect([await a, await b]).toEqual([true, true]);
    expect(askConfirm).toHaveBeenCalledTimes(1);
    off();
  });

  it('« Enregistrer et quitter » (D-1298) : proposé si chaque saisie sait s’enregistrer ; un refus garde sur l’écran', async () => {
    type Request = { message: string; save?: { label: string; run(): Promise<boolean> } };
    const asked = () => askConfirm.mock.calls.at(-1)![0] as Request;
    let ok = true;
    const saves: string[] = [];
    const guard = (name: string) => registerDirtyGuard({ dirty: () => true, save: async () => (saves.push(name), ok) });
    const offs = [guard('fiche'), guard('temps')];
    askConfirm.mockResolvedValue(false);
    await confirmLeaveGuards();
    expect(asked()).toMatchObject({ message: 'Des modifications ne sont pas enregistrées. Que souhaitez-vous faire ?', save: { label: 'Enregistrer et quitter' } });
    expect(await asked().save!.run()).toBe(true);
    expect(saves).toEqual(['fiche', 'temps']);
    ok = false;
    expect(await asked().save!.run()).toBe(false);
    // Un enregistrement qui échoue sans réponse vaut un refus.
    offs.push(registerDirtyGuard({ dirty: () => true, save: () => Promise.reject(new Error('coupé')) }));
    ok = true;
    expect(await asked().save!.run()).toBe(false);
    // Suite qui dépend de ce qui était affiché avant : l'ancienne question.
    await confirmLeaveGuards(false);
    expect(asked().save).toBeUndefined();
    // Une seule saisie sans enregistrement : l'ancienne question.
    offs.push(registerDirtyGuard({ dirty: () => true }));
    await confirmLeaveGuards();
    expect(asked()).toEqual({ title: 'Quitter sans enregistrer ?', message: LEAVE_FORM_MESSAGE, confirmLabel: 'Quitter sans enregistrer', cancelLabel: 'Continuer la saisie' });
    for (const off of offs) off();
  });
});

// RCI-05 (audit du 21/12/2026) : `confirmLeaveDraft` est retiré ; l'éditeur de méthode déclare sa garde au registre commun et
// « Retour aux méthodes » passe par `afterLeaveGuards`. Même intention qu'avant, sur la nouvelle structure.
describe('W5-1 — sortie de l’éditeur de méthode (registre commun)', () => {
  const { afterLeaveGuards } = leaveGuard;
  it('propre : sans fenêtre, on part ; sale : fenêtre de l’application avec la phrase actuelle, refus = on reste', async () => {
    let parti = 0;
    afterLeaveGuards(() => void (parti += 1));
    await new Promise((r) => setTimeout(r, 0));
    expect(parti).toBe(1);
    expect(askConfirm).not.toHaveBeenCalled();
    let sale = true;
    const off = registerDirtyGuard({ dirty: () => sale });
    askConfirm.mockResolvedValueOnce(false);
    afterLeaveGuards(() => void (parti += 1));
    await new Promise((r) => setTimeout(r, 0));
    expect(parti).toBe(1);
    expect(askConfirm.mock.calls[0]![0]).toEqual({
      title: 'Quitter sans enregistrer ?',
      message: LEAVE_FORM_MESSAGE,
      confirmLabel: 'Quitter sans enregistrer',
      cancelLabel: 'Continuer la saisie',
    });
    askConfirm.mockResolvedValueOnce(true);
    afterLeaveGuards(() => void (parti += 1));
    await new Promise((r) => setTimeout(r, 0));
    expect(parti).toBe(2);
    sale = false;
    off();
  });
});

describe('W5-1 — navigation gardée asynchrone', () => {
  const depart = { kind: 'my-work' } as const;
  function nav() {
    let route: import('../../src/renderer/shell/navigation').Route = depart;
    const writes: unknown[] = [];
    const n = guardedNavigator(() => route, (r) => ((route = r), writes.push(r)));
    return { n, writes };
  }

  it('rien ne change d’écran avant la réponse ; refus = rien ; accord = on part, garde retirée', async () => {
    const { n, writes } = nav();
    let repondre!: (v: boolean) => void;
    n.setGuard(() => new Promise<boolean>((r) => (repondre = r)));
    const p = n.go({ kind: 'meetings' });
    await Promise.resolve();
    expect(writes).toHaveLength(0);
    repondre(false);
    expect(await p).toBe(false);
    expect(writes).toHaveLength(0);
    const q = n.go({ kind: 'meetings' });
    repondre(true);
    expect(await q).toBe(true);
    expect(writes).toEqual([{ kind: 'meetings' }]);
  });

  it('une demande de plus pendant la consultation est ignorée (une seule fenêtre)', async () => {
    const { n, writes } = nav();
    let appels = 0;
    let repondre!: (v: boolean) => void;
    n.setGuard(() => (appels++, new Promise<boolean>((r) => (repondre = r))));
    const a = n.go({ kind: 'meetings' });
    const b = n.go({ kind: 'help' });
    repondre(true);
    expect([await a, await b]).toEqual([true, false]);
    expect(appels).toBe(1);
    expect(writes).toEqual([{ kind: 'meetings' }]);
  });

  it('« Changer d’espace » et nouveau clic attendent la réponse', async () => {
    const { n } = nav();
    n.setGuard(() => Promise.resolve(false));
    expect(await n.reselect()).toBe(false);
    expect(await closeWorkspaceGuarded(n, async () => undefined)).toEqual({ outcome: 'refused' });
  });
});
