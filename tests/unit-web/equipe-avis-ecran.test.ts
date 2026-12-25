/** D-618 : phrases des avis de l'équipe, une par sorte. L'application assemblée est jouée par `tests/e2e/equipe-avis.spec.ts`. */
import { describe, expect, it } from 'vitest';
import type { TeamNotice, TeamNoticeKind } from '../../src/core/contracts/api/team-life';
import { TEAM_BASE_PROFILES } from '../../src/core/team/profiles';
import { bannedWordsIn, MAX_SENTENCE_WORDS, sentencesOf, wordCount } from '../../src/core/ui/lexique';
import { projectDeletedMessage, trashedChipLabel } from '../../src/renderer/features/projects/project-trash-model';
import { isLoss, noticeText, othersText, projectToOpen, TRASHED_PLACE } from '../../src/renderer/features/team/notice-texts';

const NOMS = ['Site public', 'Archives', 'Voirie', 'Accueil', 'Paie', 'Téléphonie', 'Écoles', 'Musée', 'Piscine', 'Parking'];
const SANS_PROJET: readonly TeamNoticeKind[] = ['rivals', 'removed', 'deviceRemoved', 'out', 'adminGiven', 'adminTaken'];
const TOUTES: readonly TeamNoticeKind[] = [...SANS_PROJET, 'erased', 'trashed', 'stopped', 'closed', 'changed', 'profile', 'restored', 'opened'];
const PROFIL = { kind: 'profile', name: 'Modification' } as const;

function avis(kind: TeamNoticeKind, nombre = 1, plus: Partial<TeamNotice> = {}): TeamNotice {
  const count = SANS_PROJET.includes(kind) ? 0 : nombre;
  const projects = kind === 'erased' ? [] : NOMS.slice(0, count).map((name, i) => ({ id: `p${i}`, name }));
  return {
    mark: 'm', kind, by: 'Ana', teamName: 'Équipe projets', projects, count,
    access: count === 1 && ['changed', 'restored', 'opened'].includes(kind) ? PROFIL : null,
    profile: kind === 'profile' ? { name: 'Modification', cells: TEAM_BASE_PROFILES[1]!.cells } : null,
    ...plus,
  };
}
const phrase = (n: TeamNotice): string => {
  const { what, then } = noticeText(n);
  // Un guillemet ne se retrouve jamais seul en début de ligne.
  expect(what).not.toMatch(/« | »/);
  return (then === '' ? what : `${what} ${then}`).replaceAll('\u00a0', ' ');
};
const lire = (kind: TeamNoticeKind, nombre?: number, plus?: Partial<TeamNotice>) => phrase(avis(kind, nombre, plus));
const seul = { by: null };

describe('ce que dit chaque avis', () => {
  it('un projet ouvert', () => {
    expect(lire('opened')).toBe('Ana vous a ouvert « Site public », avec le profil « Modification ».');
    expect(lire('opened', 1, { access: { kind: 'owner' } })).toBe('Ana vous a nommé responsable de « Site public ».');
    expect(lire('opened', 1, { access: null })).toBe('Ana vous a ouvert « Site public ».');
    expect(lire('opened', 2)).toBe('Ana vous a ouvert 2 projets : « Site public » et « Archives ».');
    expect(lire('opened', 3)).toBe('Ana vous a ouvert 3 projets : « Site public », « Archives » et « Voirie ».');
    expect(lire('opened', 4)).toBe('Ana vous a ouvert 4 projets : « Site public », « Archives », « Voirie » et 1 autre.');
    expect(lire('opened', 10)).toBe('Ana vous a ouvert 10 projets : « Site public », « Archives », « Voirie » et 7 autres.');
    expect(lire('opened', 1, seul)).toBe('« Site public » vous est maintenant ouvert, avec le profil « Modification ».');
    expect(lire('opened', 1, { ...seul, access: { kind: 'owner' } })).toBe('Vous êtes maintenant responsable de « Site public ».');
    expect(lire('opened', 2, seul)).toBe('2 projets vous sont maintenant ouverts : « Site public » et « Archives ».');
  });
  it('un accès changé ou retiré', () => {
    expect(lire('changed')).toBe('Ana a changé votre accès à « Site public ». Votre profil est maintenant « Modification ».');
    expect(lire('changed', 1, { access: { kind: 'owner' } })).toBe('Ana vous a nommé responsable de « Site public ».');
    expect(lire('changed', 1, { access: null })).toBe('Ana a changé votre accès à « Site public ».');
    expect(lire('changed', 3)).toBe('Ana a changé votre accès à 3 projets : « Site public », « Archives » et « Voirie ».');
    expect(lire('changed', 1, seul)).toBe('Votre accès à « Site public » a changé. Votre profil est maintenant « Modification ».');
    expect(lire('changed', 2, seul)).toBe('Votre accès à 2 projets a changé : « Site public » et « Archives ».');
    expect(lire('closed')).toBe('Ana a retiré votre accès à « Site public ». Vous n’en recevez plus rien. Ce que vous avez déjà reçu reste ici.');
    expect(lire('closed', 2)).toBe('Ana a retiré votre accès à 2 projets : « Site public » et « Archives ». Vous n’en recevez plus rien. Ce que vous avez déjà reçu reste ici.');
    expect(lire('closed', 1, seul)).toBe('« Site public » ne vous est plus ouvert. Vous n’en recevez plus rien. Ce que vous avez déjà reçu reste ici.');
    expect(lire('closed', 2, seul)).toBe('2 projets ne vous sont plus ouverts : « Site public » et « Archives ». Vous n’en recevez plus rien. Ce que vous avez déjà reçu reste ici.');
  });
  it('un partage arrêté', () => {
    expect(lire('stopped')).toBe('Ana a arrêté le partage de « Site public ». Votre copie reste ici. Ce que vous y changez n’est plus envoyé à personne.');
    expect(lire('stopped', 2)).toBe('Ana a arrêté le partage de 2 projets : « Site public » et « Archives ». Vos copies restent ici. Ce que vous y changez n’est plus envoyé à personne.');
    expect(lire('stopped', 1, seul)).toBe('« Site public » n’est plus partagé. Votre copie reste ici. Ce que vous y changez n’est plus envoyé à personne.');
    expect(lire('stopped', 2, seul)).toBe('2 projets ne sont plus partagés : « Site public » et « Archives ». Vos copies restent ici. Ce que vous y changez n’est plus envoyé à personne.');
  });
  it('un projet supprimé, restauré, effacé', () => {
    expect(lire('trashed')).toBe('Ana a supprimé « Site public ». Vous le trouverez dans « Projets », rubrique « Supprimés ».');
    expect(lire('trashed', 2)).toBe('Ana a supprimé 2 projets : « Site public » et « Archives ». Vous les trouverez dans « Projets », rubrique « Supprimés ».');
    expect(lire('trashed', 1, seul)).toBe('« Site public » a été supprimé. Vous le trouverez dans « Projets », rubrique « Supprimés ».');
    expect(lire('trashed', 2, seul)).toBe('2 projets ont été supprimés : « Site public » et « Archives ». Vous les trouverez dans « Projets », rubrique « Supprimés ».');
    expect(lire('restored')).toBe('Ana a restauré « Site public ». Il est de nouveau dans vos projets, avec le profil « Modification ».');
    expect(lire('restored', 1, { access: { kind: 'owner' } })).toBe('Ana a restauré « Site public ». Il est de nouveau dans vos projets.');
    expect(lire('restored', 2)).toBe('Ana a restauré 2 projets : « Site public » et « Archives ». Ils sont de nouveau dans vos projets.');
    expect(lire('restored', 1, { ...seul, access: null })).toBe('« Site public » a été restauré. Il est de nouveau dans vos projets.');
    expect(lire('restored', 2, seul)).toBe('2 projets ont été restaurés : « Site public » et « Archives ». Ils sont de nouveau dans vos projets.');
    expect(lire('erased')).toBe('Ana a effacé pour de bon un projet partagé. Il n’est plus sur cet ordinateur et ne peut pas être retrouvé ici.');
    expect(lire('erased', 3)).toBe('Ana a effacé pour de bon 3 projets partagés. Ils ne sont plus sur cet ordinateur et ne peuvent pas être retrouvés ici.');
    expect(lire('erased', 1, seul)).toBe('Un projet partagé a été effacé pour de bon. Il n’est plus sur cet ordinateur et ne peut pas être retrouvé ici.');
    expect(lire('erased', 2, seul)).toBe('2 projets partagés ont été effacés pour de bon. Ils ne sont plus sur cet ordinateur et ne peuvent pas être retrouvés ici.');
  });
  it('un profil changé', () => {
    expect(lire('profile')).toBe('Ana a changé le profil « Modification », le vôtre dans « Site public ». Il permet maintenant : Modifier partout, sans supprimer.');
    expect(lire('profile', 3, { profile: { name: 'Budget', cells: { budget: 'edit' } } })).toBe('Ana a changé le profil « Budget », le vôtre dans 3 projets. Il permet maintenant : Modifier : Budget · Lire le reste.');
    expect(lire('profile', 3, seul)).toBe('Le profil « Modification », le vôtre dans 3 projets, a changé. Il permet maintenant : Modifier partout, sans supprimer.');
  });
  it('la place dans l’équipe et le rôle d’administrateur', () => {
    expect(lire('removed')).toBe('Ana vous a retiré de l’équipe « Équipe projets ». Plus rien ne s’échange. Les projets déjà reçus restent ici.');
    expect(lire('removed', 0, seul)).toBe('Vous ne faites plus partie de l’équipe « Équipe projets ». Plus rien ne s’échange. Les projets déjà reçus restent ici.');
    expect(lire('deviceRemoved')).toBe('Ana a retiré cet ordinateur de l’équipe « Équipe projets ». Plus rien ne s’échange ici. Les projets déjà reçus restent ici.');
    expect(lire('rivals', 0, seul)).toBe('Deux de vos ordinateurs se sont retirés l’un l’autre. Dites à un administrateur lequel est perdu.');
    expect(lire('out', 0, seul)).toBe('Cet ordinateur ne fait plus partie de l’équipe « Équipe projets ». Plus rien ne s’échange ici.');
    expect(lire('adminGiven')).toBe('Ana vous a nommé administrateur de l’équipe. Vous pouvez inviter et retirer des personnes.');
    expect(lire('adminGiven', 0, seul)).toBe('Vous êtes maintenant administrateur de l’équipe. Vous pouvez inviter et retirer des personnes.');
    expect(lire('adminTaken')).toBe('Ana a mis fin à votre rôle d’administrateur de l’équipe. Vos accès aux projets ne changent pas.');
    expect(lire('adminTaken', 0, seul)).toBe('Vous n’êtes plus administrateur de l’équipe. Vos accès aux projets ne changent pas.');
  });
});

it('toutes les phrases sont courtes, sans mot banni, sans « droits », sans tiret long, sans flèche ni pluriel entre parenthèses', () => {
  const cases = { pilotage: 'delete', taches: 'delete', risques: 'delete', decisions: 'edit', budget: 'edit', temps: 'edit', reunions: 'edit', documents: 'edit' } as const;
  const long = { profile: { name: 'Contrôleur de budget', cells: cases } };
  for (const kind of TOUTES) {
    for (const nombre of [1, 2, 3, 4, 10]) {
      for (const plus of [{}, seul, { access: null }, { access: { kind: 'owner' as const } }, long]) {
        const texte = lire(kind, nombre, plus);
        expect(texte).not.toMatch(/droits|[—–→←⇒]|\(s\)|undefined|null| {2}/u);
        expect(bannedWordsIn(texte)).toEqual([]);
        for (const p of sentencesOf(texte)) expect([p, wordCount(p) <= MAX_SENTENCE_WORDS]).toEqual([p, true]);
      }
    }
  }
});

it('un projet supprimé se retrouve là où la page « Projets » le range', () => {
  expect(projectDeletedMessage('X')).toContain(TRASHED_PLACE);
  expect(TRASHED_PLACE).toContain(`« ${trashedChipLabel(1).replace(' (1)', '')} »`);
});

it('ce que l’avis propose, sa couleur, et combien d’autres attendent', () => {
  const ouvrables = TOUTES.filter((k) => projectToOpen(avis(k)) !== null);
  expect(ouvrables).toEqual(['changed', 'restored', 'opened']);
  expect(projectToOpen(avis('opened', 2))).toBeNull();
  expect(TOUTES.filter((k) => isLoss(avis(k)))).toEqual(['rivals', 'removed', 'deviceRemoved', 'out', 'erased', 'stopped', 'closed']);
  expect([0, 1, 2].map(othersText)).toEqual(['', '1 autre avis', '2 autres avis']);
});
