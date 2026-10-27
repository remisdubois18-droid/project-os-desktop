/**
 * UC-36, tranche C2 (D-50, D-52, D-53) — code exigé par défaut en équipe, côté écrans, sans le noyau : textes exacts de la
 * conception (§2.3, §2.4, §2.5), règles d'état (bandeau, invite de rattrapage « Plus tard » pour la session seulement,
 * choix du parcours au passage en équipe), enchaînement atomique « passage en équipe + code » avec retour arrière, et
 * rendu statique du dialogue de retrait (titre, corps, case, champs étiquetés, bouton sûr au focus initial).
 * Aucun import de `src/backend`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import type { AccessStatus } from '../../src/core/contracts/api/access';
import {
  CATCH_UP_TEXT,
  FORGOTTEN_CODE_TEXT,
  REMOVAL_ACK,
  REMOVAL_BODY,
  REMOVAL_KEEP,
  REMOVAL_REASON_LABEL,
  REMOVAL_SUBMIT,
  REMOVAL_TITLE,
  catchUpState,
  codeStateUnknown,
  enableTeamWithCode,
  newCodeProblem,
  postponeCatchUp,
  removalReady,
  resetCatchUpForTests,
  retryMessage,
  teamStartPlan,
  waiverBannerText,
} from '../../src/renderer/features/access/code-defaut';
import { RemovalDialogView } from '../../src/renderer/features/access/CodeDefaut';

const requirement = (r: Partial<AccessStatus['codeRequirement']> & { source: AccessStatus['codeRequirement']['source'] }): AccessStatus['codeRequirement'] => ({ effective: r.source !== 'waived', ...r });
const base = (over: Partial<AccessStatus> = {}): Pick<AccessStatus, 'team' | 'currentAccount' | 'codeRequirement' | 'needsOwnCode'> => ({
  team: true,
  currentAccount: { id: 'a1', name: 'Camille' },
  codeRequirement: requirement({ source: 'team-default' }),
  needsOwnCode: true,
  ...over,
});
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '’').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

beforeEach(() => resetCatchUpForTests());

describe('textes exacts de la conception', () => {
  it('retrait (§2.4) et code oublié (§2.5) mot pour mot', () => {
    expect(REMOVAL_TITLE).toBe('Retirer l’exigence de code sur ce poste ?');
    expect(REMOVAL_BODY).toBe(
      'Aujourd’hui, choisir un compte de cet espace d’équipe demande un code. Si vous retirez cette exigence, toute personne qui utilise cet ordinateur pourra ouvrir n’importe quel compte qui n’a pas de code, y compris un compte administrateur, et agir sous son nom. Le Journal de l’espace gardera la trace de ce retrait (qui, quand, pour quelle raison). Les codes déjà définis restent demandés. Cette protection ne vaut que dans l’application : elle n’empêche pas d’ouvrir directement les fichiers de l’espace.',
    );
    expect(REMOVAL_ACK).toBe('Je comprends que n’importe quel utilisateur de ce poste pourra agir sous le nom d’un compte sans code.');
    expect(REMOVAL_REASON_LABEL).toBe('Raison du retrait');
    expect(REMOVAL_KEEP).toBe('Garder l’exigence');
    expect(REMOVAL_SUBMIT).toBe('Retirer l’exigence');
    expect(CATCH_UP_TEXT).toBe('Un code est désormais demandé en équipe sur ce poste. Définissez le vôtre.');
    expect(FORGOTTEN_CODE_TEXT).toBe(
      'Code oublié ? Demandez une nouvelle invitation à un administrateur de l’espace : il retire d’abord votre code puis vous remet une invitation (Membres et rôles, onglet Comptes, « Inviter… »). Vous choisirez alors un nouveau code.',
    );
  });
});

describe('bandeau « Sans code sur ce poste » (§2.4)', () => {
  it('seulement tant que la dérogation existe, avec qui et quand', () => {
    expect(waiverBannerText(requirement({ source: 'team-default' }))).toBeNull();
    expect(waiverBannerText(requirement({ source: 'station' }))).toBeNull();
    const text = waiverBannerText(requirement({ source: 'waived', waivedBy: 'Camille', waivedAt: '2026-10-27T09:30:00.000Z', reason: 'poste personnel' }));
    expect(text).toMatch(/^Sans code sur ce poste — retiré par Camille le /);
    expect(text).toContain('2026');
    expect(text).not.toContain('poste personnel');
  });
  it('dérogation sans date lisible : pas de « le » dans le vide', () => {
    expect(waiverBannerText(requirement({ source: 'waived', waivedBy: 'Camille' }))).toBe('Sans code sur ce poste — retiré par Camille');
  });
});

describe('rattrapage d’un poste déjà en équipe sans code (§2.3)', () => {
  it('bandeau et invite : équipe, exigence effective, compte courant sans code', () => {
    expect(catchUpState(base())).toEqual({ banner: true, prompt: true });
  });
  it('« Plus tard » écarte l’invite pour la session seulement ; le bandeau reste', () => {
    postponeCatchUp('a1');
    expect(catchUpState(base())).toEqual({ banner: true, prompt: false });
    expect(catchUpState(base({ currentAccount: { id: 'a2', name: 'Bob' } }))).toEqual({ banner: true, prompt: true });
  });
  it('rien hors équipe, sans compte courant, sans besoin de code, ni sous dérogation', () => {
    const none = { banner: false, prompt: false };
    expect(catchUpState(base({ team: false }))).toEqual(none);
    expect(catchUpState(base({ currentAccount: null }))).toEqual(none);
    expect(catchUpState(base({ needsOwnCode: false }))).toEqual(none);
    expect(catchUpState(base({ codeRequirement: requirement({ source: 'waived', waivedBy: 'X' }) }))).toEqual(none);
  });
});

describe('coffre verrouillé au lancement : état du code indéterminé', () => {
  const sel = (hasCode: boolean | null) => ({ selectableAccounts: [{ id: 'a1', name: 'Camille', hasCode }] });
  it('à relire tant que le code du compte courant est indéterminé (exigence en vigueur) ; le rattrapage n’est jamais deviné', () => {
    expect(codeStateUnknown({ ...base({ needsOwnCode: false }), ...sel(null) })).toBe(true);
    expect(catchUpState({ ...base({ needsOwnCode: false }), ...sel(null) })).toEqual({ banner: false, prompt: false });
  });
  it('rien à relire si l’état est connu, hors équipe, sans compte courant ou sous dérogation', () => {
    expect(codeStateUnknown({ ...base(), ...sel(true) })).toBe(false);
    expect(codeStateUnknown({ ...base(), ...sel(false) })).toBe(false);
    expect(codeStateUnknown({ ...base({ team: false }), ...sel(null) })).toBe(false);
    expect(codeStateUnknown({ ...base({ currentAccount: null }), ...sel(null) })).toBe(false);
    expect(codeStateUnknown({ ...base({ codeRequirement: requirement({ source: 'waived' }) }), ...sel(null) })).toBe(false);
  });
});

describe('passage en équipe : parcours selon le coffre (§2.2, O4)', () => {
  it.each([
    ['os-keyring', 'code'],
    ['app-vault-unlocked', 'code'],
    ['risk-accepted', 'code'],
    ['none', 'create-vault'],
    ['app-vault-locked', 'unlock-vault'],
  ] as const)('%s → %s', (status, plan) => {
    expect(teamStartPlan({ status })).toBe(plan);
  });
  it('état du coffre illisible : jamais « code » par défaut', () => {
    expect(teamStartPlan(null)).toBe('unknown');
  });
});

describe('saisie du code et temporisation (accessibilité §3.6)', () => {
  it('problème de saisie annoncé en clair, jamais d’identifiant technique', () => {
    expect(newCodeProblem('', '')).toBeNull();
    expect(newCodeProblem('abc', 'abc')).toBe('6 caractères au moins.');
    expect(newCodeProblem('abcde', 'abcde')).toBe('6 caractères au moins.');
    expect(newCodeProblem('abcdef', 'abcdef')).toBeNull();
    expect(newCodeProblem('code-1', 'code-2')).toBe('Les deux saisies ne correspondent pas.');
    expect(newCodeProblem('code-1', 'code-1')).toBeNull();
  });
  it('« Réessayez dans N secondes »', () => {
    expect(retryMessage(0)).toBeNull();
    expect(retryMessage(250)).toBe('Réessayez dans 1 seconde.');
    expect(retryMessage(2100)).toBe('Réessayez dans 3 secondes.');
  });
  it('retrait : bouton prêt seulement avec case, raison et, s’il y a un code, votre code', () => {
    const ok = { acknowledged: true, reason: 'poste personnel', needsCode: true, code: 'secret' };
    expect(removalReady(ok)).toBe(true);
    expect(removalReady({ ...ok, acknowledged: false })).toBe(false);
    expect(removalReady({ ...ok, reason: '   ' })).toBe(false);
    expect(removalReady({ ...ok, reason: 'x'.repeat(501) })).toBe(false);
    expect(removalReady({ ...ok, code: '' })).toBe(false);
    expect(removalReady({ ...ok, needsCode: false, code: '' })).toBe(true);
  });
});

describe('passage en équipe atomique avec le code (§2.2)', () => {
  const status = (source: AccessStatus['codeRequirement']['source'] = 'team-default') => ({ currentAccount: { id: 'me', name: 'Camille' }, codeRequirement: requirement({ source }) });
  function fakeApi(opts: { setFails?: boolean; waived?: boolean } = {}) {
    const calls: string[] = [];
    return {
      calls,
      api: {
        enableTeam: async () => (calls.push('enableTeam'), status(opts.waived ? 'waived' : 'team-default')),
        setAccountCode: async (p: { accountId: string; secret: string }) => {
          calls.push(`setAccountCode:${p.accountId}`);
          if (opts.setFails) throw new Error('Le coffre est verrouillé.');
        },
        disableTeam: async () => void calls.push('disableTeam'),
      },
    };
  }
  it('passage puis code du compte créé, dans cet ordre', async () => {
    const f = fakeApi();
    await enableTeamWithCode(f.api, { accountName: 'Camille', code: 'code-camille' });
    expect(f.calls).toEqual(['enableTeam', 'setAccountCode:me']);
  });
  it('code impossible à poser : le passage est défait, l’erreur remonte (pas de passage silencieux sans code)', async () => {
    const f = fakeApi({ setFails: true });
    await expect(enableTeamWithCode(f.api, { code: 'code-camille' })).rejects.toThrow('Le coffre est verrouillé.');
    expect(f.calls).toEqual(['enableTeam', 'setAccountCode:me', 'disableTeam']);
  });
  it('le noyau a dérogé seul (coffre inutilisable) alors qu’un code était voulu : défait et expliqué', async () => {
    const f = fakeApi({ waived: true });
    await expect(enableTeamWithCode(f.api, { code: 'code-camille' })).rejects.toThrow(/coffre/i);
    expect(f.calls).toEqual(['enableTeam', 'disableTeam']);
  });
  it('dérogation voulue (aucun code) : un seul appel, rien d’autre', async () => {
    const f = fakeApi({ waived: true });
    await enableTeamWithCode(f.api, { derogation: true });
    expect(f.calls).toEqual(['enableTeam']);
  });
});

describe('dialogue de retrait (rendu, §2.4 et §3.6)', () => {
  const render = (needsCode: boolean) =>
    renderToStaticMarkup(createElement(RemovalDialogView, { needsCode, acknowledged: false, reason: '', code: '', error: null, retryAfterMs: 0, busy: false, onChange: () => undefined, onKeep: () => undefined, onSubmit: () => undefined }));
  it('rôle de dialogue, titre, corps, case, champs étiquetés, boutons', () => {
    const html = render(true);
    expect(html).toContain('role="dialog"');
    const text = plain(html);
    expect(text).toContain(REMOVAL_TITLE);
    expect(text).toContain(REMOVAL_BODY);
    expect(text).toContain(REMOVAL_ACK);
    expect(html).toMatch(/<input[^>]*type="checkbox"/);
    expect(text).toContain('Raison du retrait');
    expect(text).toContain('Votre code');
    expect(html).toMatch(/<input[^>]*type="password"[^>]*autoComplete="off"|<input[^>]*autoComplete="off"[^>]*type="password"/i);
  });
  it('« Garder l’exigence » porte le focus initial ; « Retirer l’exigence » est désactivé tant que rien n’est rempli', () => {
    const html = render(true);
    expect(html).toMatch(/<button[^>]*data-autofocus[^>]*>[^<]*Garder l’exigence/);
    expect(html).toMatch(/<button[^>]*disabled[^>]*>[^<]*Retirer l’exigence/);
  });
  it('champ « Votre code » absent si l’administrateur n’a pas de code', () => {
    expect(plain(render(false))).not.toContain('Votre code');
  });
});
