/**
 * UC-42 / UC-36, tranche C2 — « Rejoindre une équipe » : étape finale « Choisir mon compte et définir mon code » à la place
 * du renvoi vers Membres. État de l'étape (marqueur de la jonction valable pour la session, jamais écrit hors session),
 * parcours selon le compte choisi (code attendu ou première pose) et rendu statique de l'étape. Aucun import de `src/backend`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  FORGOTTEN_CODE_JOIN,
  JOIN_FINISH_TITLE,
  clearJoinPending,
  finishMode,
  finishVisible,
  isJoinPending,
  markJoinPending,
  vaultReadyForCode,
} from '../../src/renderer/features/team-setup/join-finish';
import { JoinFinishView } from '../../src/renderer/features/team-setup/JoinFinish';

const accounts = [
  { id: 'a', name: 'Alice', hasCode: true },
  { id: 'b', name: 'Bob', hasCode: false },
  { id: 'c', name: 'Chloé', hasCode: null },
];
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '’').replace(/\s+/g, ' ').trim();

beforeEach(() => clearJoinPending());

describe('étape finale de la jonction', () => {
  it('titre et texte du code oublié exacts (§2.5)', () => {
    expect(JOIN_FINISH_TITLE).toBe('Choisir mon compte et définir mon code');
    expect(FORGOTTEN_CODE_JOIN).toBe('Code oublié ? Demandez une nouvelle invitation à un administrateur de l’espace : il retire d’abord votre code puis vous remet une invitation (Membres et rôles, onglet Comptes, « Inviter… »). Vous choisirez alors un nouveau code.');
  });
  it('affichée seulement après une jonction, en équipe, sans compte choisi', () => {
    const team = { team: true, currentAccount: null, selectableAccounts: accounts };
    expect(finishVisible(team)).toBe(false);
    markJoinPending();
    expect(isJoinPending()).toBe(true);
    expect(finishVisible(team)).toBe(true);
    expect(finishVisible({ ...team, currentAccount: { id: 'a', name: 'Alice' } })).toBe(false);
    expect(finishVisible({ ...team, team: false })).toBe(false);
    expect(finishVisible({ ...team, selectableAccounts: [] })).toBe(false);
  });
  it('le marqueur ne survit pas à son effacement', () => {
    markJoinPending();
    clearJoinPending();
    expect(isJoinPending()).toBe(false);
  });
  it('compte avec code : le code est attendu ; sans code : première pose ; indéterminé : coffre à ouvrir', () => {
    expect(finishMode(accounts, 'a')).toBe('enter');
    expect(finishMode(accounts, 'b')).toBe('setup');
    expect(finishMode(accounts, 'c')).toBe('unknown');
    expect(finishMode(accounts, '')).toBe('none');
  });
  it('coffre utilisable pour un code', () => {
    expect(vaultReadyForCode({ status: 'os-keyring' })).toBe(true);
    expect(vaultReadyForCode({ status: 'app-vault-unlocked' })).toBe(true);
    expect(vaultReadyForCode({ status: 'none' })).toBe(false);
    expect(vaultReadyForCode({ status: 'app-vault-locked' })).toBe(false);
    expect(vaultReadyForCode(null)).toBe(false);
  });
});

describe('rendu de l’étape (accessibilité)', () => {
  const view = (over: Partial<Parameters<typeof JoinFinishView>[0]> = {}) =>
    renderToStaticMarkup(
      createElement(JoinFinishView, { accounts, chosen: 'b', code: '', code2: '', vaultReady: true, error: null, busy: false, onChange: () => undefined, onLater: () => undefined, onSubmit: () => undefined, onRecheck: () => undefined, ...over }),
    );
  it('dialogue étiqueté : compte, nouveau code et confirmation, « Plus tard »', () => {
    const html = view();
    expect(html).toContain('role="dialog"');
    const text = plain(html);
    expect(text).toContain(JOIN_FINISH_TITLE);
    expect(text).toContain('Mon compte');
    expect(text).toContain('Nouveau code');
    expect(text).toContain('Confirmer le code');
    expect(text).toContain('Plus tard');
    expect(html).toMatch(/type="password"/);
  });
  it('compte avec code : champ « Code » et texte du code oublié ; pas de confirmation', () => {
    const text = plain(view({ chosen: 'a' }));
    expect(text).toContain(FORGOTTEN_CODE_JOIN);
    expect(text).not.toContain('Confirmer le code');
  });
  it('coffre inutilisable : explication claire, pas de champ de code, aucun identifiant technique', () => {
    const text = plain(view({ vaultReady: false }));
    expect(text).toContain('Ce poste ne peut pas conserver de code');
    expect(text).toContain('Coffre des secrets');
    expect(text).toContain('Vérifier à nouveau');
    expect(text).not.toContain('Confirmer le code');
    expect(text).not.toMatch(/setup-required|no-vault/);
  });
});
