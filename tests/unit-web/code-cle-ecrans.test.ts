/**
 * UC-36, tranche C6 — rendu (accessibilité) des écrans de la clé de récupération : affichage unique (valeur en grand à
 * chasse fixe, jamais dans un champ modifiable), case de rangement et saisie de contrôle obligatoires pour activer,
 * « Plus tard » toujours possible ; reprise (compte, clé, nouveau code deux fois). Et le client : `access.recoverAdministrator`
 * change le compte courant, il l'apprend de sa réponse. Le pont est simulé ; aucun import de `src/backend`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { call, resetExpectedAccount } from '../../src/renderer/api/client';
import { ToastProvider } from '../../src/renderer/components/toast';
import { RECOVERY_ACK, RECOVERY_WARNING, recoverProblem, recoverReady } from '../../src/renderer/features/access/code-cle';
import { RecoverAdministratorView, RecoveryKeyHost, RecoveryKeyView, presentRecoveryKey } from '../../src/renderer/features/access/RecoveryKey';

const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '’').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const KEY = 'K7MQ4-XWD9T-NPA3R-H2CVB-6S8ZF';

const keyView = (over: Partial<Parameters<typeof RecoveryKeyView>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(RecoveryKeyView, {
      recoveryKey: KEY,
      acknowledged: false,
      typed: '',
      copied: false,
      busy: false,
      error: null,
      note: null,
      onAcknowledge: () => undefined,
      onTyped: () => undefined,
      onCopy: () => undefined,
      onConfirm: () => undefined,
      onLater: () => undefined,
      ...over,
    }),
  );

describe('affichage unique de la clé', () => {
  it('dialogue : titre, avertissement tel qu’écrit, clé en grand à chasse fixe (jamais dans un champ), copier, case, saisie', () => {
    const html = keyView();
    expect(html).toContain('role="dialog"');
    const text = plain(html);
    expect(text).toContain('Votre clé de récupération');
    expect(text).toContain(RECOVERY_WARNING);
    expect(text).toContain(KEY);
    expect(html).toMatch(/<code[^>]*data-testid="recovery-key-value"/);
    expect(html).not.toMatch(/<input[^>]*value="K7MQ4/);
    expect(text).toContain('Copier');
    expect(text).toContain(RECOVERY_ACK);
    expect(text).toContain('Saisissez le 2ᵉ et le 4ᵉ groupe de votre copie');
    expect(text).toContain('Plus tard');
    expect(html).toMatch(/<input[^>]*type="checkbox"/);
    // Aucune porte d'impression : le moteur de rendu n'en a pas (le dit l'écran à la place d'un faux bouton).
    expect(text).not.toMatch(/Imprimer/);
  });

  it('« Confirmer » reste inactif sans la case, sans la saisie juste ; actif avec les deux ; « Plus tard » toujours actif', () => {
    const button = (h: string, label: RegExp) => (h.match(new RegExp(`<button[^>]*>\\s*${label.source}\\s*</button>`)) ?? [''])[0];
    const confirm = /Confirmer et activer la clé/;
    expect(button(keyView(), confirm)).toContain('disabled');
    expect(button(keyView({ acknowledged: true }), confirm)).toContain('disabled');
    expect(button(keyView({ acknowledged: true, typed: 'XWD9T-H2CVB' }), confirm)).not.toContain('disabled');
    expect(button(keyView({ acknowledged: false, typed: 'XWD9T-H2CVB' }), confirm)).toContain('disabled');
    expect(button(keyView({ busy: true, acknowledged: true, typed: 'XWD9T-H2CVB' }), confirm)).toContain('disabled');
    expect(button(keyView(), /Plus tard/)).not.toContain('disabled');
  });

  it('saisie fausse : l’écran le dit sans appeler le noyau (l’unique confirmation n’est pas gaspillée)', () => {
    expect(plain(keyView({ acknowledged: true, typed: 'AAAAA-BBBBB' }))).toMatch(/ne correspondent pas à la clé affichée/);
    expect(plain(keyView({ typed: 'XWD9T-H2CVB' }))).not.toMatch(/ne correspondent pas/);
    expect(plain(keyView({ typed: 'XW' }))).not.toMatch(/ne correspondent pas/);
  });

  it('note de copie (presse-papiers) et état « Copié »', () => {
    const t = plain(keyView({ copied: true, note: 'Le code est dans le presse-papiers ; il en sera effacé dans 60 secondes ou à la fermeture.' }));
    expect(t).toContain('Copié');
    expect(t).toContain('60 secondes');
  });
});

describe('hôte de l’affichage unique (le passage en équipe et la reprise remontent l’écran des membres)', () => {
  const host = () => renderToStaticMarkup(createElement(ToastProvider, null, createElement(RecoveryKeyHost, { reload: () => undefined })));
  it('rien tant qu’aucune clé n’est à présenter ; le dialogue de la clé générée dès qu’elle l’est', () => {
    expect(host()).not.toContain('role="dialog"');
    presentRecoveryKey({ recoveryKey: KEY, confirmGroups: [2, 4], expiresAt: '2026-10-27T10:10:00.000Z', replacing: false });
    const html = host();
    expect(html).toContain('role="dialog"');
    expect(plain(html)).toContain(KEY);
  });
});

describe('reprise avec la clé', () => {
  const accounts = [
    { id: 'a', name: 'Alice', hasCode: true },
    { id: 'b', name: 'Bob', hasCode: true },
  ];
  const recover = (over: Partial<Parameters<typeof RecoverAdministratorView>[0]> = {}) =>
    renderToStaticMarkup(
      createElement(RecoverAdministratorView, {
        accounts,
        accountId: 'a',
        recoveryKey: '',
        code: '',
        code2: '',
        error: null,
        busy: false,
        onChange: () => undefined,
        onClose: () => undefined,
        onSubmit: () => undefined,
        ...over,
      }),
    );

  it('quatre champs étiquetés, codes masqués, aide ; bouton inactif tant que la saisie est incomplète', () => {
    const html = recover();
    const text = plain(html);
    expect(text).toContain('Utiliser la clé de récupération');
    for (const l of ['Compte administrateur à reprendre', 'Clé de récupération', 'Choisissez votre nouveau code', 'Confirmez votre nouveau code']) expect(text).toContain(l);
    expect((html.match(/type="password"/g) ?? []).length).toBe(2);
    expect(html).toMatch(/<option[^>]*value="a"[^>]*selected/);
    expect(text).toMatch(/clé.*une seule fois|ne sert qu’une fois/);
    const btn = (h: string) => (h.match(/<button[^>]*>\s*Reprendre le compte\s*<\/button>/) ?? [''])[0];
    expect(btn(html)).toContain('disabled');
    expect(btn(recover({ recoveryKey: KEY, code: 'abcdef', code2: 'abcdef' }))).not.toContain('disabled');
    expect(btn(recover({ recoveryKey: KEY, code: 'abcde', code2: 'abcde' }))).toContain('disabled');
    expect(btn(recover({ recoveryKey: KEY, code: 'abcdef', code2: 'abcdeg' }))).toContain('disabled');
  });

  it('règles de saisie : 6 caractères au moins, deux saisies identiques, clé de 25 signes', () => {
    expect(recoverProblem({ recoveryKey: KEY, code: 'abc', code2: '' })).toBe('6 caractères au moins.');
    expect(recoverProblem({ recoveryKey: KEY, code: 'abcdef', code2: 'abcdeg' })).toBe('Les deux saisies ne correspondent pas.');
    expect(recoverProblem({ recoveryKey: KEY, code: 'abcdef', code2: 'abcdef' })).toBeNull();
    expect(recoverReady({ recoveryKey: 'K7MQ4-XWD9T', code: 'abcdef', code2: 'abcdef' })).toBe(false);
    expect(recoverReady({ recoveryKey: KEY.toLowerCase().replace(/-/g, ' '), code: 'abcdef', code2: 'abcdef' })).toBe(true);
  });
});

describe('client : compte appris de la reprise', () => {
  type Sent = { method: string; expected: string | null | undefined };
  afterEach(() => {
    resetExpectedAccount();
    (globalThis as unknown as { window: object }).window = {};
  });
  it('après access.recoverAdministrator, l’appel suivant annonce le compte repris (sans relire le statut)', async () => {
    const sent: Sent[] = [];
    const invoke = vi.fn(async (method: string, _p: unknown, options?: { expectedAccountId?: string | null }) => {
      sent.push({ method, expected: options?.expectedAccountId });
      if (method === 'access.recoverAdministrator') return { ok: true, data: { team: true, currentAccount: { id: 'compte-alice' }, newRecoveryKey: { recoveryKey: KEY } } };
      if (method === 'access.status') return { ok: true, data: { team: true, currentAccount: null } };
      return { ok: true, data: [] };
    });
    (globalThis as unknown as { window: { projectOs?: unknown } }).window = { projectOs: { invoke, on: () => () => undefined } };
    await call('access.status');
    await call('access.recoverAdministrator', { accountId: 'compte-alice', recoverySecret: KEY, secret: 'nouveau-code' });
    await call('projects.list');
    expect(sent.at(-1)).toEqual({ method: 'projects.list', expected: 'compte-alice' });
  });
});
