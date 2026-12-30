/** D-545 : ce que l'écran dit d'un retrait entre administrateurs. Les écrans sont joués par `tests/e2e/equipe-ecrans.spec.ts`. */
import { describe, expect, it } from 'vitest';
import type { TeamActiveView, TeamDisputeView, TeamMemberView } from '../../src/core/contracts/api/team';
import { adminsAdvice, afterChoice, disputeAdvice, disputeTitle, hasChosen, removalLine, removalQuestion } from '../../src/renderer/features/team/dispute-texts';
import { MAX_SENTENCE_WORDS, sentencesOf, wordCount } from '../../src/core/ui/lexique';

const at = '2026-12-24T09:00:00.000Z';
const member = (name: string, plus: Partial<TeamMemberView> = {}): TeamMemberView => ({ id: name, name, personId: null, admin: true, founder: false, senior: false, me: false, suppliers: false, projectCount: 0, devices: [{ id: `poste ${name}`, label: 'Poste', here: false, addedAt: at, lastSeenAt: null }], sheet: null, ...plus });
const team = (members: TeamMemberView[], disputes: TeamDisputeView[] = [], admin = true): TeamActiveView => ({ kind: 'active', id: 'e', name: 'É', admin, members, profiles: [], projects: [], invitations: [], requests: [], conflicts: [], disputes, relink: null, closable: false, alone: false, returns: [], restorable: [] });
const who = (name: string) => ({ memberId: name, name });
const party = (name: string, device: { id: string; label: string } | null = null) => ({ ...who(name), device });
const removal = (by: string, target: string, plus: Partial<TeamDisputeView['removals'][number]> = {}) => ({ by: who(by), target: who(target), device: null, rankOnly: false, at, ...plus });
const dispute = (names: string[], plus: Partial<TeamDisputeView> = {}): TeamDisputeView => ({ parties: names.map((n) => party(n)), removals: [], canSettle: false, voterNames: [], ...plus });
const [ana, bo, cy] = [member('Ana', { founder: true }), member('Bo'), member('Cy', { me: true })];
const all = team([ana, bo, cy]);

describe('deux administrateurs se sont retirés l’un l’autre', () => {
  it('le titre nomme chacun, et dit « vous » à qui est en cause', () => {
    expect(disputeTitle(all, dispute(['Ana', 'Bo']))).toBe('Ana et Bo se sont retirés l’un l’autre');
    expect(disputeTitle(all, dispute(['Ana', 'Cy']))).toBe('Vous et Ana vous êtes retirés l’un l’autre');
    expect(disputeTitle(all, dispute(['Ana', 'Bo', 'Cy']))).toBe('Vous, Ana et Bo vous êtes retirés les uns les autres');
    expect(disputeTitle(all, dispute(['Ana']))).toBe('Le retrait d’Ana est à confirmer');
    expect(disputeTitle(all, dispute(['Cy']))).toBe('Votre retrait est à confirmer');
  });

  it('chaque retrait se lit : la personne, un ordinateur, ou son rôle', () => {
    expect(removalLine(removal('Bo', 'Ana'))).toMatch(/^Bo a retiré Ana, le 24\/12\/2026/);
    expect(removalLine(removal('Bo', 'Ana', { device: { id: 'x', label: 'Portable' } }))).toMatch(/^Bo a retiré l’ordinateur « Portable » d’Ana, le /);
    expect(removalLine(removal('Bo', 'Ana', { rankOnly: true }))).toMatch(/^Bo a retiré le rôle d’administrateur d’Ana, le /);
  });

  it('le conseil dépend de qui lit : choisir, attendre un autre, ou refaire l’équipe', () => {
    expect(disputeAdvice(all, dispute(['Ana', 'Bo'], { canSettle: true, voterNames: ['Cy'] })).at(-1)).toMatch(/retirez la personne qui doit partir/);
    expect(disputeAdvice(all, dispute(['Ana', 'Cy'], { voterNames: ['Bo', 'Dan'] }))).toEqual([expect.stringMatching(/chacun reste/), expect.stringMatching(/peut ne pas arriver/), 'Bo ou Dan peut choisir qui reste.']);
    expect(disputeAdvice(all, dispute(['Ana', 'Bo'])).join(' ')).toMatch(/peut quitter l’équipe\. Sinon, créez une nouvelle équipe/);
  });

  it('un choix fait ne se redemande pas, et l’écran dit s’il en faut un autre', () => {
    const open = dispute(['Ana', 'Bo'], { canSettle: true, voterNames: ['Cy', 'Dan'], removals: [removal('Bo', 'Ana'), removal('Ana', 'Bo'), removal('Cy', 'Ana')] });
    expect(open.parties.map((p) => hasChosen(all, open, p))).toEqual([true, false]);
    expect(hasChosen(all, open, party('Ana', { id: 'x', label: 'Portable' }))).toBe(false);
    expect(afterChoice(team([ana, bo, cy], [open]), party('Ana'))).toMatch(/noté.*encore attendu/);
    expect(afterChoice(team([bo, cy]), party('Ana'))).toBe('Ana ne fait plus partie de l’équipe');
    expect(afterChoice(all, party('Ana', { id: 'x', label: 'Portable' }))).toBe('« Portable » est retiré');
  });
});

describe('avant de retirer quelqu’un', () => {
  it('la question dit qu’un administrateur ne peut pas s’y opposer, le créateur non plus', () => {
    expect(removalQuestion(ana)).toBe('Vous allez retirer Ana, qui a créé l’équipe. Cette personne ne peut pas s’y opposer. Elle perd l’accès aux projets partagés et garde ce qu’elle a déjà reçu. Pour revenir, il lui faudra une nouvelle invitation.');
    expect(removalQuestion(bo)).toMatch(/^Vous allez retirer Bo, qui est administrateur\./);
    expect(removalQuestion(member('Dan', { admin: false }))).toMatch(/^Plus rien ne lui sera envoyé\./);
  });

  it('trois administrateurs sont conseillés dès trois personnes, à ceux qui peuvent en nommer', () => {
    const simple = (name: string) => member(name, { admin: false });
    expect(adminsAdvice(team([ana, bo, simple('Cy')]))).toMatch(/Nommez trois administrateurs/);
    expect(adminsAdvice(team([ana, bo, simple('Cy')], [], false))).toBeNull();
    expect(adminsAdvice(team([ana, bo]))).toBeNull();
    expect(adminsAdvice(all)).toBeNull();
    // Parti, un administrateur ne compte plus.
    expect(adminsAdvice(team([member('Ana', { devices: [] }), bo, cy, simple('Dan')]))).not.toBeNull();
  });

  it('des phrases courtes partout', () => {
    const texts = [...disputeAdvice(all, dispute(['Ana', 'Bo'], { canSettle: true })), ...disputeAdvice(all, dispute(['Ana', 'Cy'])), ...[ana, bo].map(removalQuestion), adminsAdvice(team([ana, bo, member('Dan', { admin: false })]))!];
    expect(texts.flatMap(sentencesOf).filter((s) => wordCount(s) > MAX_SENTENCE_WORDS)).toEqual([]);
  });
});
