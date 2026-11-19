/**
 * EDITEUR, étape 5 — ouverture confirmée d'un lien (`shell.openExternal`, demande EDITEUR-D1, CH-129) : le processus principal
 * rejuge l'adresse par la règle du noyau, pose LUI-MÊME la confirmation (hôte réel, adresse complète), n'ouvre que la forme
 * normalisée qu'il a calculée, une seule confirmation à la fois. Faux `dialog` et faux `shell` : le comportement des fenêtres
 * natives n'est pas vérifiable ici (il l'est par `tests/e2e/editeur-liens.spec.ts`).
 */
import { describe, expect, it } from 'vitest';
import { shellParams } from '../../src/core/contracts/api/shell';
import { PosError } from '../../src/core/contracts/errors';
import { confirmOpenExternal, createOpenExternal, type ExternalOpener, type SaveDialogs } from '../../src/main/shell-handlers';
import { ADRESSES_PERMISES, ADRESSES_REFUSEES } from '../fixtures/editeur/adresses';

interface Box { title?: string; message?: string; detail?: string; buttons?: string[]; defaultId?: number; cancelId?: number; noLink?: boolean; type?: string }

function fake(response: number | Promise<number> = 0) {
  const boxes: Box[] = [];
  const windows: unknown[] = [];
  const opened: string[] = [];
  const dialogs = {
    showMessageBox: async (...a: unknown[]) => {
      boxes.push(a.at(-1) as Box);
      windows.push(a.length > 1 ? a[0] : undefined);
      return { response: await response, checkboxChecked: false };
    },
  } as unknown as SaveDialogs;
  const opener: ExternalOpener = { openExternal: async (url) => void opened.push(url) };
  return { dialogs, opener, boxes, windows, opened };
}

describe('confirmOpenExternal : la fenêtre posée par le processus principal', () => {
  it('lien https : l’hôte seul en message, l’adresse complète normalisée en détail, « Ne pas ouvrir » par défaut et pour Échap', async () => {
    const f = fake(0);
    expect(await confirmOpenExternal(f.dialogs, undefined, 'HTTPS://Exemple.FR/chemin/long?q=1#ancre')).toBe('https://exemple.fr/chemin/long?q=1#ancre');
    expect(f.boxes).toEqual([
      {
        type: 'question',
        title: 'Ouvrir un lien',
        message: 'Ouvrir exemple.fr ?',
        detail: 'https://exemple.fr/chemin/long?q=1#ancre\n\nCe lien ouvre votre navigateur.',
        buttons: ['Ouvrir', 'Ne pas ouvrir'],
        defaultId: 1,
        cancelId: 1,
        noLink: true,
      },
    ]);
  });
  it('lien http : la confirmation dit en plus « adresse non chiffrée » ; un lien https ne le dit pas', async () => {
    const f = fake(0);
    expect(await confirmOpenExternal(f.dialogs, undefined, 'http://intranet.structure.example/page')).toBe('http://intranet.structure.example/page');
    expect(f.boxes[0]).toMatchObject({
      type: 'warning',
      message: 'Ouvrir intranet.structure.example ?',
      detail: 'http://intranet.structure.example/page\n\nCe lien ouvre votre navigateur.\nAdresse non chiffrée : ce que vous y envoyez peut être lu en chemin.',
      defaultId: 1,
      cancelId: 1,
    });
    const g = fake(0);
    await confirmOpenExternal(g.dialogs, undefined, 'https://intranet.structure.example/page');
    expect(g.boxes[0]!.detail).not.toMatch(/non chiffrée/);
  });
  it('lien de courriel : l’adresse de courriel en message, « votre messagerie » en détail', async () => {
    const f = fake(0);
    expect(await confirmOpenExternal(f.dialogs, undefined, 'mailto:jean.dupont@structure.example')).toBe('mailto:jean.dupont@structure.example');
    expect(f.boxes[0]).toMatchObject({ message: 'Écrire à jean.dupont@structure.example ?', detail: 'mailto:jean.dupont@structure.example\n\nCe lien ouvre votre messagerie.' });
  });
  it('« Ne pas ouvrir », Échap ou fenêtre fermée : rien à ouvrir', async () => {
    for (const response of [1, 2, -1, 99]) expect(await confirmOpenExternal(fake(response).dialogs, undefined, 'https://exemple.fr')).toBeNull();
  });
  it('l’adresse n’est jamais coupée, même très longue', async () => {
    const long = `https://exemple.fr/${'a'.repeat(2000)}`;
    const f = fake(0);
    expect(await confirmOpenExternal(f.dialogs, undefined, long)).toBe(long);
    expect(f.boxes[0]!.detail).toContain(long);
  });
  it('la fenêtre est attachée à la fenêtre principale quand elle existe', async () => {
    const f = fake(0);
    const window = { id: 1 };
    await confirmOpenExternal(f.dialogs, window as never, 'https://exemple.fr');
    expect(f.windows).toEqual([window]);
  });
  it('une adresse refusée ne pose aucune fenêtre', async () => {
    const f = fake(0);
    for (const adresse of ADRESSES_REFUSEES) expect(await confirmOpenExternal(f.dialogs, undefined, adresse), adresse).toBeNull();
    expect(f.boxes).toEqual([]);
  });
  it('l’hôte montré est l’hôte RÉEL : lettres sosies écrites xn--, adresse chiffrée écrite en clair', async () => {
    const f = fake(0);
    await confirmOpenExternal(f.dialogs, undefined, 'https://аpple.com/');
    await confirmOpenExternal(f.dialogs, undefined, 'https://0x7f.1');
    expect(f.boxes.map((b) => b.message)).toEqual(['Ouvrir xn--pple-43d.com ?', 'Ouvrir 127.0.0.1 ?']);
  });
});

describe('gestionnaire shell.openExternal', () => {
  it('table des adresses refusées : refus, aucune fenêtre, rien d’ouvert', async () => {
    const f = fake(0);
    const handler = createOpenExternal(f.dialogs, f.opener, () => null);
    for (const adresse of ADRESSES_REFUSEES) {
      const error = await handler({ url: adresse }).then(() => null, (e: unknown) => e);
      expect(error, adresse).toBeInstanceOf(PosError);
      expect((error as PosError).code).toBe('FORBIDDEN');
    }
    expect(f.boxes).toEqual([]);
    expect(f.opened).toEqual([]);
  });
  it('table des adresses permises : confirmée, la forme normalisée calculée ici est ouverte, une fois', async () => {
    for (const [adresse, href, shown] of ADRESSES_PERMISES) {
      const f = fake(0);
      expect(await createOpenExternal(f.dialogs, f.opener, () => null)({ url: adresse })).toEqual({ opened: true });
      expect(f.opened, adresse).toEqual([href]);
      expect(f.boxes).toHaveLength(1);
      expect(f.boxes[0]!.message).toContain(shown);
      expect(f.boxes[0]!.detail!.split('\n')[0]).toBe(href);
    }
  });
  it('la table rejouée avec http:// : mêmes refus ; permises avec l’avertissement', async () => {
    for (const adresse of ADRESSES_REFUSEES.filter((a) => /^https:/i.test(a))) {
      const f = fake(0);
      await expect(createOpenExternal(f.dialogs, f.opener, () => null)({ url: adresse.replace(/^https:/i, 'http:') })).rejects.toBeInstanceOf(PosError);
      expect(f.opened).toEqual([]);
    }
    for (const [adresse] of ADRESSES_PERMISES.filter(([a]) => /^https:/i.test(a))) {
      const f = fake(0);
      expect(await createOpenExternal(f.dialogs, f.opener, () => null)({ url: adresse.replace(/^https:/i, 'http:') })).toEqual({ opened: true });
      expect(f.boxes[0]!.detail).toContain('Adresse non chiffrée');
      expect(f.opened[0]).toMatch(/^http:\/\//);
    }
  });
  it('« Ne pas ouvrir » : rien n’est ouvert', async () => {
    const f = fake(1);
    expect(await createOpenExternal(f.dialogs, f.opener, () => null)({ url: 'https://exemple.fr' })).toEqual({ opened: false });
    expect(f.boxes).toHaveLength(1);
    expect(f.opened).toEqual([]);
  });
  it('une seule confirmation à la fois : un appel pendant qu’une est ouverte rend { opened: false } sans seconde fenêtre', async () => {
    let answer: (response: number) => void = () => undefined;
    const f = fake(new Promise<number>((resolve) => (answer = resolve)));
    const handler = createOpenExternal(f.dialogs, f.opener, () => null);
    const first = handler({ url: 'https://exemple.fr/un' });
    expect(await handler({ url: 'https://exemple.fr/deux' })).toEqual({ opened: false });
    expect(await handler({ url: 'https://autre.example/' })).toEqual({ opened: false });
    expect(f.boxes).toHaveLength(1);
    answer(0);
    expect(await first).toEqual({ opened: true });
    expect(f.opened).toEqual(['https://exemple.fr/un']);
    // La confirmation refermée, un nouvel appel est de nouveau demandé.
    const g = createOpenExternal(fake(0).dialogs, f.opener, () => null);
    expect(await g({ url: 'https://exemple.fr/trois' })).toEqual({ opened: true });
  });
  it('après un refus ou une erreur, la confirmation suivante est de nouveau possible', async () => {
    const f = fake(1);
    const handler = createOpenExternal(f.dialogs, f.opener, () => null);
    expect(await handler({ url: 'https://exemple.fr/a' })).toEqual({ opened: false });
    expect(await handler({ url: 'https://exemple.fr/b' })).toEqual({ opened: false });
    expect(f.boxes).toHaveLength(2);
    const broken = fake(0);
    const failing = createOpenExternal(broken.dialogs, { openExternal: async () => { throw new Error('aucune application'); } }, () => null);
    await expect(failing({ url: 'mailto:a@b.fr' })).rejects.toMatchObject({ code: 'INTERNAL' });
    await expect(failing({ url: 'mailto:a@b.fr' })).rejects.toMatchObject({ code: 'INTERNAL' });
    expect(broken.boxes).toHaveLength(2);
  });
  it('l’adresse ouverte est celle que le processus principal a calculée, jamais celle reçue telle quelle', async () => {
    const f = fake(0);
    await createOpenExternal(f.dialogs, f.opener, () => null)({ url: 'HTTPS://EXEMPLE.fr/a(b)/../c' });
    expect(f.opened).toEqual(['https://exemple.fr/c']);
  });
});

describe('contrat shell.openExternal', () => {
  const schema = shellParams['shell.openExternal'];
  it('un objet strict { url } de 1 à 2 048 signes', () => {
    expect(schema.safeParse({ url: 'https://exemple.fr' }).success).toBe(true);
    for (const bad of [{}, { url: '' }, { url: 'a'.repeat(2049) }, { url: 42 }, { url: 'https://exemple.fr', extra: 1 }, { href: 'https://exemple.fr' }, null, 'https://exemple.fr']) {
      expect(schema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });
});
