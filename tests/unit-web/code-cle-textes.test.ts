/**
 * UC-36, tranche C6 (D-52 O5) — textes et règles d'écran de la clé de récupération, sans interface : avertissement du §3.6
 * **tel qu'écrit**, case de rangement, saisie de contrôle (2ᵉ et 4ᵉ groupe), bandeaux (« Aucune clé… », « Nouvelle clé à
 * ranger », « utilisée »), lien « Je ne connais plus aucun code d’administrateur », libellés du Journal. Aucun import de
 * `src/backend`.
 */
import { describe, expect, it } from 'vitest';
import {
  FORGOT_ADMIN_LINK,
  NO_KEY_BANNER,
  RECOVERY_ACK,
  RECOVERY_CONFIRM_LABEL,
  RECOVERY_LATER,
  RECOVERY_TITLE,
  RECOVERY_WARNING,
  USE_KEY_TITLE,
  confirmationMatches,
  recoveryNotices,
  recoveryStatusText,
  usedBannerText,
} from '../../src/renderer/features/access/code-cle';
import { journalActionText } from '../../src/renderer/features/projects/action-labels';
import { actionLabel } from '../../src/renderer/features/projects/history-text';
import { KIND_LABELS, elementTypeLabel } from '../../src/renderer/features/history/JournalPage';
import type { HistoryEvent } from '../../src/core/contracts/entities';

const KEY = 'K7MQ4-XWD9T-NPA3R-H2CVB-6S8ZF';
const base = {
  team: true,
  canManage: true,
  currentAccount: { id: 'a', name: 'Alice' },
  codeRequirement: { effective: true, source: 'team-default' as const },
};

describe('textes exacts (§3.6)', () => {
  it('titre, avertissement, case de rangement, saisie de contrôle', () => {
    expect(RECOVERY_TITLE).toBe('Votre clé de récupération');
    expect(RECOVERY_WARNING).toBe(
      'Cette clé permet de reprendre un compte administrateur de cet ordinateur si plus personne ne connaît son code. Elle ne s’affiche qu’une seule fois. Quiconque la détient peut agir sous le nom d’un administrateur : rangez-la comme un double de clé, dans un coffre-fort ou un endroit fermé, et non dans le même ordinateur. L’application n’en garde pas de copie : si elle est perdue, vous devrez en créer une autre. Chaque utilisation est inscrite au Journal. Cette protection ne vaut que dans l’application : elle n’empêche pas d’ouvrir directement les fichiers de l’espace.',
    );
    expect(RECOVERY_ACK).toBe('J’ai rangé cette clé hors de l’application');
    expect(RECOVERY_CONFIRM_LABEL).toBe('Saisissez le 2ᵉ et le 4ᵉ groupe de votre copie');
    expect(RECOVERY_LATER).toBe('Plus tard');
    expect(NO_KEY_BANNER).toBe('Aucune clé de récupération pour ce poste');
    expect(FORGOT_ADMIN_LINK).toBe('Je ne connais plus aucun code d’administrateur');
    expect(USE_KEY_TITLE).toBe('Utiliser la clé de récupération');
  });

  it('aucun identifiant technique à l’écran (ni « access. », ni nom de méthode, ni code d’erreur)', () => {
    for (const t of [RECOVERY_TITLE, RECOVERY_WARNING, RECOVERY_ACK, RECOVERY_CONFIRM_LABEL, NO_KEY_BANNER, FORGOT_ADMIN_LINK, USE_KEY_TITLE]) {
      expect(t).not.toMatch(/access\.|recovery|Secret|\bundefined\b|_/);
    }
  });
});

describe('saisie de contrôle : 2ᵉ et 4ᵉ groupe', () => {
  it('juste avec ou sans séparateurs et quelle que soit la casse ; faux pour un autre groupe', () => {
    expect(confirmationMatches(KEY, 'XWD9T-H2CVB')).toBe(true);
    expect(confirmationMatches(KEY, 'xwd9t h2cvb')).toBe(true);
    expect(confirmationMatches(KEY, ' XWD9TH2CVB ')).toBe(true);
    expect(confirmationMatches(KEY, 'H2CVB-XWD9T')).toBe(false);
    expect(confirmationMatches(KEY, 'K7MQ4-NPA3R')).toBe(false);
    expect(confirmationMatches(KEY, 'XWD9T')).toBe(false);
    expect(confirmationMatches(KEY, '')).toBe(false);
    expect(confirmationMatches(KEY, KEY)).toBe(false);
  });
});

describe('bandeaux (D-E : « plus tard » toléré, avec bandeau pour qui gère les comptes)', () => {
  const none = { present: false, confirmed: false, createdAt: null, createdBy: null };
  it('aucune clé : bandeau pour qui peut gérer les comptes, pas pour les autres, pas en dérogation, pas hors équipe', () => {
    expect(recoveryNotices({ ...base, recoveryKey: none }).map((n) => n.kind)).toEqual(['none']);
    expect(recoveryNotices({ ...base, recoveryKey: none })[0]!.text).toBe(NO_KEY_BANNER);
    expect(recoveryNotices({ ...base, canManage: false, recoveryKey: none })).toEqual([]);
    expect(recoveryNotices({ ...base, currentAccount: null, recoveryKey: none })).toEqual([]);
    expect(recoveryNotices({ ...base, codeRequirement: { effective: false, source: 'waived' }, recoveryKey: none })).toEqual([]);
    expect(recoveryNotices({ ...base, team: false, recoveryKey: none })).toEqual([]);
  });
  it('clé confirmée : aucun bandeau', () => {
    expect(recoveryNotices({ ...base, recoveryKey: { present: true, confirmed: true, createdAt: '2026-10-27T10:00:00.000Z', createdBy: 'Alice' } })).toEqual([]);
  });
  it('nouvelle clé émise après un usage et pas encore ressaisie : « Nouvelle clé à ranger » ; l’usage est dit au compte suivant', () => {
    const afterUse = { at: '2026-10-27T10:00:00.000Z', accountName: 'Alice' };
    const kinds = recoveryNotices({ ...base, recoveryKey: { present: true, confirmed: false, createdAt: afterUse.at, createdBy: 'Alice', afterUse } }).map((n) => n.kind);
    expect(kinds).toEqual(['unconfirmed', 'used']);
    const used = recoveryNotices({ ...base, recoveryKey: { present: true, confirmed: true, createdAt: afterUse.at, createdBy: 'Alice', afterUse } });
    expect(used.map((n) => n.kind)).toEqual(['used']);
    expect(usedBannerText(afterUse)).toMatch(/^La clé de récupération de ce poste a été utilisée le .+ pour reprendre le compte « Alice »\. Une nouvelle clé a été émise\./);
    expect(usedBannerText(afterUse)).toMatch(/Journal/);
  });
  it('ligne d’état de la clé dans l’écran des membres, sans valeur', () => {
    expect(recoveryStatusText(none)).toBe('Aucune clé de récupération pour ce poste');
    expect(recoveryStatusText({ present: true, confirmed: true, createdAt: '2026-10-27T10:00:00.000Z', createdBy: 'Alice' })).toMatch(/^Clé de récupération créée le .+ par Alice$/);
    expect(recoveryStatusText({ present: true, confirmed: false, createdAt: '2026-10-27T10:00:00.000Z', createdBy: 'Alice' })).toMatch(/pas encore confirmée/);
  });
});

describe('Journal (§3.4, §3.5)', () => {
  it('quatre libellés lisibles, sans identifiant technique', () => {
    expect(journalActionText('access.recovery_key_created', 'access_account')).toBe('Clé de récupération créée');
    expect(journalActionText('access.recovery_key_used', 'access_account')).toBe('Clé de récupération utilisée');
    expect(journalActionText('access.recovery_key_replaced', 'access_account')).toBe('Clé de récupération remplacée');
    expect(journalActionText('access.recovery_key_revoked', 'access_account')).toBe('Clé de récupération révoquée');
    const ev = (action: string) => ({ action, entityKind: 'access_recovery', changes: [], data: null }) as unknown as HistoryEvent;
    expect(actionLabel(ev('access.recovery_key_used'))).toBe('clé de récupération utilisée');
    // Genre d'historique propre au poste : jamais d'identifiant brut dans le filtre « Type d'élément » ni dans le tableau.
    expect(KIND_LABELS['access_recovery']).toBe('Clé de récupération');
    expect(elementTypeLabel({ value: 'access_recovery', label: 'access_recovery' })).toBe('Clé de récupération');
  });
});
