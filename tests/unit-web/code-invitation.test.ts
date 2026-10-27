/**
 * UC-36 / UC-42, tranche C5 — écrans du code d'invitation (D-52 O2) : textes exacts de la conception (§2.5), état affiché par
 * compte (sans valeur), durée au choix, saisie tolérante, dialogue d'émission (valeur affichée une seule fois, case
 * « J’ai remis le code »), dialogue de prise du compte, code oublié (« demandez une nouvelle invitation »).
 * Aucun import de `src/backend`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  CLAIM_HELP,
  CLAIM_MIN_CODE,
  DEFAULT_VALIDITY_HOURS,
  INVITATION_ACK,
  INVITATION_VALIDITY_CHOICES,
  INVITE_ON_CREATE_DEFAULT,
  claimProblem,
  claimReady,
  claimTitle,
  formatInvitationInput,
  invitationBody,
  invitationStatusText,
  invitationTitle,
} from '../../src/renderer/features/access/code-invitation';
import { FORGOTTEN_CODE_TEXT } from '../../src/renderer/features/access/code-defaut';
import { ClaimAccountView, InvitationIssuedView } from '../../src/renderer/features/access/Invitation';
import { FORGOTTEN_CODE_JOIN } from '../../src/renderer/features/team-setup/join-finish';

const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '’').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

describe('textes exacts (§2.5)', () => {
  it('dialogue d’émission', () => {
    expect(invitationTitle('Marie Dupont')).toBe('Invitation pour Marie Dupont');
    expect(invitationBody('Marie Dupont', '30/10/2026 14:10')).toBe(
      'Remettez ce code à Marie Dupont en main propre ou par un canal que vous maîtrisez. Il sert une seule fois, sur cet ordinateur, jusqu’au 30/10/2026 14:10. Il ne s’affichera plus : si vous le perdez, émettez-en un autre. Vous ne connaîtrez jamais le code personnel de Marie Dupont : la personne le choisira elle-même.',
    );
    expect(INVITATION_ACK).toBe('J’ai remis le code');
  });
  it('prise du compte', () => {
    expect(claimTitle('Marie Dupont')).toBe('Prendre le compte Marie Dupont');
    expect(CLAIM_HELP).toBe(
      'Ce code d’invitation vous a été remis par un administrateur. Il ne sert qu’une fois. Une fois votre code choisi, vous seul pourrez ouvrir ce compte sur cet ordinateur.',
    );
  });
  it('code oublié : « demandez une nouvelle invitation » (écran de choix du compte et jonction)', () => {
    for (const t of [FORGOTTEN_CODE_TEXT, FORGOTTEN_CODE_JOIN]) {
      expect(t).toBe(
        'Code oublié ? Demandez une nouvelle invitation à un administrateur de l’espace : il retire d’abord votre code puis vous remet une invitation (Membres et rôles, onglet Comptes, « Inviter… »). Vous choisirez alors un nouveau code.',
      );
      expect(t).not.toMatch(/réinitialiser|Code…/);
    }
  });
});

describe('durée et état affiché par compte', () => {
  it('case « Remettre une invitation pour ce poste » : décochée par défaut (écart signalé à la conception §2.5)', () => {
    expect(INVITE_ON_CREATE_DEFAULT).toBe(false);
  });
  it('72 h par défaut ; choix de 24 h à 30 jours, pas davantage', () => {
    expect(DEFAULT_VALIDITY_HOURS).toBe(72);
    expect(INVITATION_VALIDITY_CHOICES.map((c) => c.hours)).toEqual([24, 72, 168, 720]);
    expect(INVITATION_VALIDITY_CHOICES.find((c) => c.hours === 72)!.label).toMatch(/par défaut/);
    expect(Math.max(...INVITATION_VALIDITY_CHOICES.map((c) => c.hours))).toBe(720);
  });
  it('ligne du compte : code défini, invitation en attente / expirée / annulée / à réémettre, jamais de valeur', () => {
    const at = '2026-10-30T14:10:00.000Z';
    const base = { issuedAt: '2026-10-27T14:10:00.000Z', expiresAt: at, issuedBy: 'Alice', failures: 0, remainingAttempts: 5 };
    expect(invitationStatusText(undefined, true).text).toBe('Code défini');
    expect(invitationStatusText(undefined, false).text).toBe('Sans code — aucune invitation');
    expect(invitationStatusText({ ...base, state: 'pending' }, false).text).toMatch(/^Sans code — invitation en attente jusqu’au /);
    expect(invitationStatusText({ ...base, state: 'expired' }, false).text).toBe('Sans code — invitation expirée');
    expect(invitationStatusText({ ...base, state: 'locked' }, false).text).toBe('Sans code — invitation annulée après trop d’essais');
    expect(invitationStatusText({ ...base, state: 'revoked' }, false).text).toBe('Sans code — invitation annulée');
    expect(invitationStatusText({ ...base, state: 'unusable' }, false).text).toBe('Sans code — invitation à réémettre (elle n’est plus utilisable sur cet ordinateur)');
    expect(invitationStatusText({ ...base, state: 'consumed' }, true).text).toBe('Code défini');
    expect(invitationStatusText(undefined, null).text).toMatch(/coffre/i);
    expect(invitationStatusText({ ...base, state: 'pending' }, false).tone).toBe('info');
    expect(invitationStatusText({ ...base, state: 'expired' }, false).tone).toBe('warning');
  });
});

describe('saisie', () => {
  it('le code se met en forme à la saisie (groupes de quatre, majuscules) sans corriger d’autres signes', () => {
    expect(formatInvitationInput('k7mq4xwd9tnp')).toBe('K7MQ-4XWD-9TNP');
    expect(formatInvitationInput('k7mq-4x')).toBe('K7MQ-4X');
    expect(formatInvitationInput(' k7mq 4xwd ')).toBe('K7MQ-4XWD');
    expect(formatInvitationInput('K7MQ4XWD9TN0EXTRA')).toBe('K7MQ-4XWD-9TN0-EXTR-A');
  });
  it('code personnel : 6 caractères au moins, deux saisies identiques', () => {
    expect(CLAIM_MIN_CODE).toBe(6);
    expect(claimProblem({ invitation: 'K7MQ-4XWD-9TNP', code: 'abc', code2: '', needInvitation: true })).toBe('6 caractères au moins.');
    expect(claimProblem({ invitation: 'K7MQ-4XWD-9TNP', code: 'abcdef', code2: 'abcdeg', needInvitation: true })).toBe('Les deux saisies ne correspondent pas.');
    expect(claimProblem({ invitation: 'K7MQ-4XWD-9TNP', code: 'abcdef', code2: 'abcdef', needInvitation: true })).toBeNull();
    expect(claimReady({ invitation: '', code: 'abcdef', code2: 'abcdef', needInvitation: true })).toBe(false);
    expect(claimReady({ invitation: '', code: 'abcdef', code2: 'abcdef', needInvitation: false })).toBe(true);
    expect(claimReady({ invitation: 'K7MQ-4XWD-9TNP', code: 'abcdef', code2: 'abcdef', needInvitation: true })).toBe(true);
    expect(claimReady({ invitation: 'K7MQ-4XWD-9TNP', code: 'abcde', code2: 'abcde', needInvitation: true })).toBe(false);
  });
});

describe('rendu (accessibilité)', () => {
  const issued = (over: Partial<Parameters<typeof InvitationIssuedView>[0]> = {}) =>
    renderToStaticMarkup(
      createElement(InvitationIssuedView, {
        accountName: 'Marie Dupont',
        invitation: 'K7MQ-4XWD-9TNP',
        expiresText: '30/10/2026 14:10',
        acknowledged: false,
        copied: false,
        busy: false,
        onAcknowledge: () => undefined,
        onCopy: () => undefined,
        onClose: () => undefined,
        onCancelInvitation: () => undefined,
        ...over,
      }),
    );

  it('dialogue d’émission : valeur en grand à chasse fixe, jamais dans un champ modifiable, case obligatoire pour fermer', () => {
    const html = issued();
    expect(html).toContain('role="dialog"');
    const text = plain(html);
    expect(text).toContain('Invitation pour Marie Dupont');
    expect(text).toContain('K7MQ-4XWD-9TNP');
    expect(html).toMatch(/<(code|output)[^>]*data-testid="invitation-value"/);
    expect(html).not.toMatch(/<input[^>]*value="K7MQ/);
    expect(text).toContain('Copier');
    expect(text).toContain(INVITATION_ACK);
    expect(text).toContain('Annuler l’invitation');
    // « Fermer » reste inactif tant que la case n'est pas cochée ; « Annuler l’invitation » reste possible.
    const closeButton = (h: string) => (h.match(/<button[^>]*>\s*Fermer\s*<\/button>/) ?? [''])[0];
    expect(closeButton(html)).toContain('disabled');
    expect(closeButton(issued({ acknowledged: true }))).not.toContain('disabled');
    expect(html).toMatch(/<input[^>]*type="checkbox"/);
  });

  it('prise du compte : trois champs étiquetés, aide, mots de passe masqués ; sans invitation requise (jeton du point), le champ disparaît', () => {
    const view = (over: Partial<Parameters<typeof ClaimAccountView>[0]> = {}) =>
      renderToStaticMarkup(
        createElement(ClaimAccountView, {
          accountName: 'Marie Dupont',
          invitation: '',
          code: '',
          code2: '',
          needInvitation: true,
          error: null,
          fieldError: null,
          busy: false,
          onChange: () => undefined,
          onClose: () => undefined,
          onSubmit: () => undefined,
          ...over,
        }),
      );
    const html = view();
    const text = plain(html);
    expect(html).toContain('role="dialog"');
    expect(text).toContain('Prendre le compte Marie Dupont');
    expect(text).toContain('Code d’invitation');
    expect(text).toContain('Choisissez votre code');
    expect(text).toContain('Confirmez votre code');
    expect(text).toContain(CLAIM_HELP);
    expect((html.match(/type="password"/g) ?? []).length).toBe(2);
    expect(html).toMatch(/autoComplete="off"|autocomplete="off"/);
    expect(plain(view({ needInvitation: false }))).not.toContain('Code d’invitation');
    // Aucun identifiant technique à l'écran.
    expect(text).not.toMatch(/setup-required|invitation-|claimAccount|invitationSecret/);
    expect(plain(view({ fieldError: 'Les deux saisies ne correspondent pas.' }))).toContain('Les deux saisies ne correspondent pas.');
  });
});
