/** D-536 : textes et petites règles des écrans de l'équipe. Les écrans eux-mêmes sont joués par `tests/e2e/equipe-ecrans.spec.ts`. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { TeamActiveView, TeamExchangeView, TeamMemberView, TeamSharedProjectView } from '../../src/core/contracts/api/team';
import type { TeamAccess } from '../../src/core/contracts/team';
import { TEAM_BASE_PROFILES, TEAM_EXAMPLE_PROFILES, TEAM_RUBRICS } from '../../src/core/team/profiles';
import { bannedWordsIn, MAX_SENTENCE_WORDS, sentencesOf, wordCount } from '../../src/core/ui/lexique';
import { ToastProvider } from '../../src/renderer/components/toast';
import { MemberProjects } from '../../src/renderer/features/team/MemberProjects';
import { moveLabel } from '../../src/renderer/features/team/ExchangeLine';
import { sameProfileName, withRight } from '../../src/renderer/features/team/ProfilesPart';
import { accessChangesQuestion, accessChoices, accessKey, accessLabel, accessOf, accessQuestion, agoText, canChangeAccess, carriedNote, closeQuestion, defaultDeviceLabel, exchangeSummary, isBigPlace, keepOutQuestion, knownName, lastSeenOf, lateRestoreText, ofPerson, ownersText, placeRefusal, placeSizeText, problemTitle, problemToAnnounce, profileLines, relinkText, restartQuestion, restoreText, rightsLines, sharedWithText, sortMembers, waitingText } from '../../src/renderer/features/team/team-texts';

const NOW = Date.parse('2026-12-24T10:00:00.000Z');
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
const exchange = (plus: Partial<TeamExchangeView> = {}): TeamExchangeView => ({ place: { kind: 'folder', folderPath: 'P:\\Équipe' }, running: false, lastOkAt: ago(5), toSend: 0, waiting: 0, problem: null, ...plus });
const problem = (kind: 'unreachable' | 'full', since: string) => ({ kind, message: 'Le dossier ne répond pas.', since });

describe('état des échanges : une seule réponse', () => {
  it('à jour, à envoyer, en attente, jamais échangé', () => {
    expect(exchangeSummary(exchange(), NOW)).toEqual({ tone: 'ok', title: 'Tout est à jour', detail: 'Dernier échange il y a 5 minutes.' });
    expect(exchangeSummary(exchange({ toSend: 1 }), NOW).title).toBe('1 modification à envoyer');
    expect(exchangeSummary(exchange({ waiting: 3 }), NOW)).toMatchObject({ tone: 'busy', title: '3 modifications en attente' });
    expect(exchangeSummary(exchange({ lastOkAt: null }), NOW)).toMatchObject({ tone: 'busy', title: 'Premier échange à venir' });
  });

  it('des fichiers restent : jamais « à jour » ; leur nombre, dans les deux sens, et d’où viendra celui que personne n’a envoyé', () => {
    const files = (toSend: number, toReceive: number, expected: number, plus: Partial<TeamExchangeView> = {}) => exchangeSummary(exchange({ files: { toSend, toReceive, expected }, ...plus }), NOW);
    expect(files(1, 0, 0)).toEqual({ tone: 'busy', title: '1 fichier à envoyer', detail: 'Un gros fichier voyage en plusieurs fois, sans rien à faire. Dernier échange il y a 5 minutes.' });
    expect(files(0, 2, 0).title).toBe('2 fichiers à recevoir');
    expect(files(2, 1, 1)).toMatchObject({ title: '2 fichiers à envoyer, 1 à recevoir', detail: expect.stringContaining('Aussi 1 fichier attendu d’un autre ordinateur.') });
    expect(files(0, 0, 1)).toMatchObject({ tone: 'busy', title: '1 fichier attendu d’un autre ordinateur', detail: expect.stringContaining('demandez à la personne qui l’a ajouté') });
    expect(files(0, 0, 2)).toMatchObject({ title: '2 fichiers attendus d’un autre ordinateur', detail: expect.stringContaining('ne les a encore envoyés') });
    // Une modification à envoyer passe devant ; les fichiers se disent à la suite.
    expect(files(1, 0, 0, { toSend: 3 })).toMatchObject({ title: '3 modifications à envoyer', detail: '1 fichier à envoyer. Dernier échange il y a 5 minutes.' });
    expect(files(1, 0, 0, { running: true })).toMatchObject({ title: 'Échange en cours…', detail: '1 fichier à envoyer. Dernier échange il y a 5 minutes.' });
  });

  it('une longue réception dit où elle en est, et que l’arrêter ne perd rien', () => {
    const s = exchangeSummary(exchange({ running: true, incoming: { done: 1500, total: 8000 } }), NOW);
    expect(s).toMatchObject({ tone: 'busy', title: 'Réception en cours…' });
    expect(s.detail).toMatch(/^1\s500 modifications reçues, 6\s500 encore à recevoir\. .*la suite reprendra là où elle en est\.$/);
  });

  it('la taille du dossier se lit, et n’alerte qu’au-delà d’un gigaoctet', () => {
    expect(placeSizeText(exchange())).toBeNull();
    expect(placeSizeText(exchange({ placeBytes: 5 * 1024 ** 2 }))).toBe('Taille du dossier : 5 Mo.');
    expect(isBigPlace(exchange({ placeBytes: 1024 ** 3 }))).toBe(false);
    expect(placeSizeText(exchange({ placeBytes: 1024 ** 3 + 1 }))).toContain('Rien n’est bloqué');
  });

  it('une panne passe avant tout, et dit que rien n’est perdu', () => {
    const s = exchangeSummary(exchange({ running: true, toSend: 2, problem: problem('unreachable', ago(10)) }), NOW);
    expect(s).toEqual({ tone: 'problem', title: 'Dossier de l’équipe injoignable', detail: 'Le dossier ne répond pas. 2 modifications à envoyer, gardées ici en attendant. Dernier échange il y a 5 minutes.' });
  });

  it('une panne nomme l’endroit : dossier ou serveur', () => {
    const server = { kind: 'server', address: 'https://serveur-equipe:8743/' } as const;
    expect([problemTitle('unreachable', server), problemTitle('full', server), problemTitle('needsUpdate', server), problemTitle('unreachable', null)]).toEqual([
      'Serveur de l’équipe injoignable',
      'Serveur de l’équipe plein',
      'Project OS est à mettre à jour',
      'Dossier de l’équipe injoignable',
    ]);
    expect(exchangeSummary(exchange({ place: server, problem: problem('unreachable', ago(1)) }), NOW).title).toBe('Serveur de l’équipe injoignable');
  });

  it('le bouton qui répare paraît quand la phrase demande de montrer l’endroit', () => {
    expect(moveLabel(exchange())).toBeNull();
    expect(moveLabel(exchange({ place: null }))).toBe('Indiquer l’endroit…');
    expect(moveLabel(exchange({ problem: problem('unreachable', ago(5)) }))).toBe('Changer d’endroit…');
    expect(moveLabel(exchange({ place: { kind: 'server', address: 'https://192.0.2.10' }, problem: problem('unreachable', ago(5)) }))).toBeNull();
    expect(moveLabel(exchange({ problem: problem('full', ago(5)) }))).toBeNull();
  });

  it('un changement d’endroit incomplet se dit, et dit quoi faire', () => {
    expect(carriedNote('whole')).toBeNull();
    expect(carriedNote('partly')).toMatch(/abîmés ou mal signés.*Gardez l’ancien endroit/);
    expect(carriedNote('nothing')).toMatch(/rien n’en a été repris.*revenez-y, puis refaites/);
  });

  it('le bandeau tait un dossier injoignable pendant un jour ; une autre panne est dite tout de suite', () => {
    expect(problemToAnnounce(exchange(), NOW)).toBe(false);
    expect(problemToAnnounce(exchange({ problem: problem('unreachable', ago(23 * 60)) }), NOW)).toBe(false);
    expect(problemToAnnounce(exchange({ problem: problem('unreachable', ago(24 * 60)) }), NOW)).toBe(true);
    expect(problemToAnnounce(exchange({ problem: problem('full', ago(0)) }), NOW)).toBe(true);
  });

  it('un moment récent en mots', () => {
    expect([0, 1, 59, 60, 23 * 60].map((m) => agoText(ago(m), NOW))).toEqual(['à l’instant', 'il y a 1 minute', 'il y a 59 minutes', 'il y a 1 heure', 'il y a 23 heures']);
    expect(agoText(ago(-3), NOW)).toBe('à l’instant');
    expect(agoText(ago(48 * 60), NOW)).toMatch(/^le 22\/12\/2026 /);
  });
});

describe('personnes et ordinateurs', () => {
  const member = (name: string, me = false, seen: (string | null)[] = []): TeamMemberView => ({ id: name, name, personId: null, admin: false, founder: false, senior: false, me, suppliers: false, projectCount: 0, sheet: null, devices: seen.map((lastSeenAt, i) => ({ id: String(i), label: 'Poste', here: false, addedAt: ago(0), lastSeenAt })) });

  it('ordinateur à relier : le travail continue, et la page dit qui peut donner un code', () => {
    const moi = { ...member('Ana', true, [null]), admin: true };
    const autre = { ...member('Bruno', false, [null]), admin: true };
    const avec = relinkText({ relink: 'missing', members: [moi, autre] });
    expect([avec.title, avec.lines[0]]).toEqual(['Cet ordinateur n’est pas relié à l’équipe', expect.stringContaining('Vous pouvez continuer à travailler')]);
    expect(avec.lines[1]).toMatch(/^Demandez un code à un administrateur/);
    // Un administrateur parti de l'équipe ne peut plus donner de code.
    expect(relinkText({ relink: 'missing', members: [moi, { ...autre, devices: [] }] }).lines[1]).toMatch(/^Un autre de vos ordinateurs peut donner un code/);
    expect(relinkText({ relink: 'damaged', members: [moi] }).title).toBe('Cet ordinateur n’est plus relié à l’équipe');
  });

  it('en attendant les mots, la page nomme l’ordinateur à ouvrir', () => {
    const waitingFor = { name: 'Ana', deviceLabel: 'Portable', me: false };
    expect(waitingText({ teamName: 'Projets', waitingFor })).toBe('Nous attendons l’ordinateur « Portable » d’Ana. Project OS doit y être ouvert.');
    expect(waitingText({ teamName: 'Projets', waitingFor: { ...waitingFor, name: 'Bruno' } })).toContain('« Portable » de Bruno.');
    expect(waitingText({ teamName: 'Projets', waitingFor: { ...waitingFor, me: true } })).toBe('Nous attendons votre ordinateur « Portable ». Project OS doit y être ouvert.');
    expect(waitingText({ teamName: null, waitingFor: null })).toMatch(/^La réponse pour l’équipe s’affichera ici\./);
  });

  it('fermer l’équipe, ou garder sa copie à part : la question dit ce qui reste et ce qui ne servira plus', () => {
    const seul = { name: 'Projets', invitations: [], requests: [] };
    const invitation = { id: '1', name: 'Bruno', forMemberId: null, admin: false, createdAt: ago(0), expiresAt: ago(0) };
    const { place } = exchange();
    expect(closeQuestion(seul, null, 0)).toMatchObject({ title: 'Fermer l’équipe « Projets » ?', message: 'Vos projets restent ici, et vous pouvez toujours les modifier. Ils ne sont plus partagés.' });
    expect(closeQuestion({ ...seul, invitations: [invitation] }, place, 2).message).toMatch(/Les codes déjà donnés ne serviront plus\. Ce qui attend dans « À vérifier » disparaît aussi\. Le dossier de l’équipe garde les anciens envois : vous pourrez le supprimer\.$/);
    expect(closeQuestion(seul, { kind: 'server', address: 'https://serveur-equipe:8743/' }, 0).message).toMatch(/Le serveur de l’équipe garde les anciens envois\.$/);
    expect([keepOutQuestion(0).message, keepOutQuestion(1).message].map((m) => m.includes('À vérifier'))).toEqual([false, true]);
  });

  it('vous d’abord, puis par nom ; le dernier signe est celui de l’ordinateur le plus récent', () => {
    expect(sortMembers([member('Zoé'), member('Élodie'), member('Hugo', true), member('Eric')]).map((m) => m.name)).toEqual(['Hugo', 'Élodie', 'Eric', 'Zoé']);
    expect(lastSeenOf(member('A', false, [ago(50), null, ago(10)]))).toBe(ago(10));
    expect(lastSeenOf(member('A', false, [null]))).toBeNull();
  });

  it('rendre le travail d’un ordinateur nomme les projets, et rappelle le vol', () => {
    expect(restoreText('Bo', ['Site'])).toMatch(/^Le projet « Site » retrouve .*vive voix à Bo .*volé/);
    expect(restoreText('Bo', ['Site', 'Accueil'])).toMatch(/^Les projets « Site », « Accueil » retrouvent /);
    const question = lateRestoreText('Bo', ['Site']);
    expect(question.lost.effect).toMatch(/^Rien ne change/);
    expect(question.safe.effect).toMatch(/^Le projet « Site » retrouve tout ce qui a déjà été reçu ici .*hors de l’équipe/);
  });

  it('nom proposé pour l’ordinateur', () => {
    expect(['Camille', 'Inès', 'Élodie', 'Hugo', ' '].map(defaultDeviceLabel)).toEqual(['Ordinateur de Camille', 'Ordinateur d’Inès', 'Ordinateur d’Élodie', 'Ordinateur de Hugo', '']);
    expect(['Inès', 'Camille', 'Hugo', 'Œdipe', 'Yves', 'Yann', 'Éric'].map(ofPerson)).toEqual(['d’Inès', 'de Camille', 'de Hugo', 'd’Œdipe', 'd’Yves', 'de Yann', 'd’Éric']);
    expect([knownName('Utilisateur'), knownName(undefined), knownName('Camille')]).toEqual(['', '', 'Camille']);
  });
});

describe('droits et accès', () => {
  it('un profil se lit en une ou deux phrases', () => {
    expect(TEAM_BASE_PROFILES.map((p) => profileLines(p.cells))).toEqual([['Lire, sans rien modifier'], ['Modifier partout, sans supprimer'], ['Modifier et supprimer partout']]);
    expect(profileLines(TEAM_EXAMPLE_PROFILES[0]!.cells)).toEqual(['Modifier : Tâches, Risques', 'Lire le reste']);
    expect(rightsLines((r) => (r === 'budget' ? 'delete' : 'edit'))[0]).toBe('Modifier et supprimer : Budget');
  });

  it('deux noms de profil se confondent sans regarder majuscules ni accents, comme à l’enregistrement', () => {
    expect(sameProfileName('Contrôleur de budget', ' controleur de BUDGET ')).toBe(true);
    expect(sameProfileName('Lecture', 'Lecteur')).toBe(false);
  });

  it('une case remise en Lecture disparaît ; les autres ne changent pas', () => {
    const cells = withRight(withRight({}, 'budget', 'edit'), 'risques', 'delete');
    expect(cells).toEqual({ budget: 'edit', risques: 'delete' });
    expect(withRight(cells, 'risques', 'read')).toEqual({ budget: 'edit' });
    expect(Object.keys(TEAM_RUBRICS.reduce((c, r) => withRight(c, r, 'read'), cells))).toEqual([]);
  });

  it('le choix d’un accès revient tel quel ; un profil inconnu ici n’est pas pris pour un autre', () => {
    const team = { profiles: [{ id: 'p1', name: 'Lecture', cells: {}, usedBy: 0 }] };
    for (const c of accessChoices(team)) expect(accessKey(accessOf(c.value))).toBe(c.value);
    expect(accessLabel({ kind: 'profile', profileId: 'p1' }, team)).toBe('Lecture');
    expect(accessLabel({ kind: 'profile', profileId: 'ailleurs' }, team)).toBe('Profil inconnu ici');
  });

  it('un accès qui ne se reprend pas, ou qui donne la main, est confirmé ; un changement de profil part tout de suite', () => {
    const [none, owner, p1, p2] = [{ kind: 'none' }, { kind: 'owner' }, { kind: 'profile', profileId: 'p1' }, { kind: 'profile', profileId: 'p2' }] as const;
    const nadia = { name: 'Nadia', me: false };
    expect(accessQuestion(nadia, p1, p2)).toBeNull();
    expect([accessQuestion(nadia, owner, p1), accessQuestion({ name: 'Moi', me: true }, owner, p1)].map((q) => q?.title)).toEqual([`${nadia.name} ne sera plus responsable ?`, 'Ne plus être responsable ?']);
    expect([accessQuestion(nadia, none, p1), accessQuestion(nadia, p1, owner), accessQuestion(nadia, p1, none), accessQuestion({ name: 'Moi', me: true }, owner, none)].map((q) => q?.title)).toEqual([
      'Ouvrir ce projet à Nadia ?',
      'Nommer Nadia responsable ?',
      'Retirer l’accès de Nadia ?',
      'Retirer votre propre accès ?',
    ]);
  });

  it('faire repartir l’équipe : la question dit quand le faire, et qui doit ensuite choisir ce dossier', () => {
    const [ailleurs, surPlace] = [restartQuestion(false).message, restartQuestion(true).message];
    for (const texte of [ailleurs, surPlace]) expect(texte).toMatch(/seulement si le sien est perdu ou vidé.*Un seul administrateur/s);
    expect(ailleurs).toMatch(/choisira ensuite ce même dossier.*nouveau code/s);
    expect(surPlace).toContain('n’ont rien à faire');
    expect(surPlace).not.toContain('nouveau code');
  });

  it('dossier choisi : ce qui convient dépend du geste', () => {
    const at = (state: 'empty' | 'team' | 'unusable') => (['create', 'join', 'move'] as const).map((purpose) => placeRefusal({ state, message: state === 'unusable' ? 'Lecture seule.' : null }, purpose) === null);
    expect(at('empty')).toEqual([true, false, false]);
    expect(at('team')).toEqual([false, true, true]);
    expect(at('unusable')).toEqual([false, false, false]);
    expect(placeRefusal({ state: 'unusable', message: 'Lecture seule.' }, 'move')).toBe('Lecture seule.');
    expect(placeRefusal({ state: 'empty', message: null, canRestart: true }, 'move')).toBeNull();
    expect(placeRefusal({ state: 'empty', message: 'Demandez à un administrateur.', canRestart: false }, 'move')).toBe('Demandez à un administrateur.');
  });
});

describe('plusieurs projets pour une personne', () => {
  const [none, owner, p1, p2]: TeamAccess[] = [{ kind: 'none' }, { kind: 'owner' }, { kind: 'profile', profileId: 'p1' }, { kind: 'profile', profileId: 'p2' }];
  const change = (name: string, before: TeamAccess, after: TeamAccess) => ({ name, before, after });
  /** Phrases courtes, sans mot banni ni forme « (s) », tiret long ou flèche. */
  const plain = (text: string) => {
    for (const s of sentencesOf(text)) expect(wordCount(s), s).toBeLessThanOrEqual(MAX_SENTENCE_WORDS);
    expect(bannedWordsIn(text)).toEqual([]);
    expect(text).not.toMatch(/\(s\)|—|→|droits/u);
  };

  it('seulement d’autres profils : aucune question', () => {
    expect(accessChangesQuestion('Nadia', [change('A', p1!, p2!), change('B', owner!, p1!)])).toBeNull();
    expect(accessChangesQuestion('Nadia', [])).toBeNull();
  });

  it('des ouvertures seules : une question qui dit combien, et un bouton accordé', () => {
    expect(accessChangesQuestion('Nadia', [change('A', none!, p1!)])).toMatchObject({ title: 'Ouvrir 1 projet à Nadia ?', confirmLabel: 'Ouvrir le projet', danger: false });
    const many = accessChangesQuestion('Nadia', ['A', 'B', 'C', 'D', 'E'].map((n) => change(n, none!, p1!)))!;
    expect(many).toMatchObject({ title: 'Ouvrir 5 projets à Nadia ?', confirmLabel: 'Ouvrir les projets', cancelLabel: 'Revenir' });
    expect(many.message).toContain('À ouvrir : « A », « B », « C » et 2 autres.');
    expect(accessChangesQuestion('Nadia', ['A', 'B', 'C', 'D'].map((n) => change(n, none!, p1!)))!.message).toContain('À ouvrir : « A », « B », « C », « D ».');
    plain(many.message);
  });

  it('un retrait ou un responsable : tout est dit dans la même question', () => {
    const mixed = accessChangesQuestion('Inès', [change('A', none!, p1!), change('D', p1!, owner!), change('E', p1!, none!), change('F', p1!, p2!)])!;
    expect(mixed).toMatchObject({ title: 'Enregistrer les accès d’Inès ?', confirmLabel: 'Enregistrer les accès', danger: true });
    expect(mixed.message.split('\n\n')).toEqual([
      'À ouvrir : « A ».',
      'Responsable de : « D ». Un responsable peut tout changer dans le projet, et l’ouvrir à d’autres personnes de l’équipe.',
      'Accès retiré : « E ». Ce qui a déjà été reçu reste sur ses ordinateurs.',
      'Cette personne recevra tout le contenu des projets ouverts. Elle gardera ce qu’elle a reçu, même si vous retirez son accès ensuite.',
    ]);
    plain(mixed.message);
    // Déjà ouvert : nommer responsable ne lui envoie rien de neuf.
    const named = accessChangesQuestion('Camille', [change('D', p1!, owner!)])!;
    expect(named).toMatchObject({ title: 'Enregistrer les accès de Camille ?', danger: false });
    expect(named.message).not.toContain('recevra');
  });

  it('qui se règle, qui en est responsable, à combien le projet s’ouvre', () => {
    const at = (canManage: boolean, canNameOwners: boolean, access: TeamAccess) => ({ canManage, canNameOwners, access: [{ memberId: 'nadia', access }] });
    const [nadia, me] = [{ id: 'nadia', me: false }, { id: 'nadia', me: true }];
    // Sa propre ligne : un administrateur seulement.
    expect([true, false].map((admin) => canChangeAccess(at(true, true, owner!), { admin }, me))).toEqual([true, false]);
    // Responsable qui n'a pas partagé : les autres accès, pas celui d'un responsable.
    expect([p1!, none!, owner!].map((a) => canChangeAccess(at(true, false, a), { admin: false }, nadia))).toEqual([true, true, false]);
    expect(canChangeAccess(at(true, true, owner!), { admin: true }, nadia)).toBe(true);
    expect(canChangeAccess(at(false, false, p1!), { admin: false }, nadia)).toBe(false);
    expect([ownersText({ ownerNames: ['Ana'], here: true }), ownersText({ ownerNames: ['Ana', 'Bo'], here: false }), ownersText({ ownerNames: [], here: true })]).toEqual([
      'Responsable : Ana',
      'Responsables : Ana, Bo · pas encore reçu sur cet ordinateur',
      'Responsable : aucun',
    ]);
    expect([0, 1, 2].map(sharedWithText)).toEqual(['Personne d’autre ne verra ce projet pour le moment. Vous pourrez l’ouvrir plus tard.', 'Ce projet sera ouvert à 1 personne.', 'Ce projet sera ouvert à 2 personnes.']);
  });

  describe('la fenêtre « Ses projets… »', () => {
    const nadia: TeamMemberView = { id: 'nadia', name: 'Nadia Leroy', personId: null, admin: false, founder: false, senior: false, me: false, suppliers: false, projectCount: 0, devices: [{ id: 'd', label: 'Poste', here: false, addedAt: ago(0), lastSeenAt: null }], sheet: null };
    const shared = (name: string, access: TeamAccess, plus: Partial<TeamSharedProjectView> = {}): TeamSharedProjectView => ({ id: name, name, here: true, ownerNames: ['Ana'], holderIds: [], ownerIds: ['ana'], memberCount: 1, canManage: true, canNameOwners: true, access: [{ memberId: 'nadia', access }], ...plus });
    const shown = (projects: TeamSharedProjectView[], plus: Partial<TeamActiveView> = {}, member = nadia): string => {
      const team: TeamActiveView = { kind: 'active', id: 't', name: 'Équipe', admin: true, members: [member], profiles: [{ id: 'p1', name: 'Lecture', cells: {}, usedBy: 0 }], projects, invitations: [], requests: [], conflicts: [], disputes: [], restorable: [], relink: null, closable: false, alone: false, returns: [], ...plus };
      return renderToStaticMarkup(createElement(ToastProvider, null, createElement(MemberProjects, { team, member, onClose: () => undefined })));
    };
    const rows = (html: string) => [...html.matchAll(/data-access="([^"]*)"/g)].map((m) => m[1]);

    it('ce qui lui est ouvert, puis le reste, avec un choix pour tout le reste', () => {
      const html = shown([shared('A', none!), shared('B', p1!), shared('C', none!), shared('D', owner!)]);
      expect(html).toContain('Projets de Nadia Leroy');
      expect(html).toContain('<legend>A accès à 2 projets</legend>');
      expect(html).toContain('<legend>N’a pas accès à 2 projets</legend>');
      expect(rows(html)).toEqual(['B', 'D', 'A', 'C']);
      expect(html).toContain('aria-label="Accès à « A »"');
      // Nommer un responsable reste un choix projet par projet.
      const all = /<select aria-label="Même accès pour ces 2 projets".*?<\/select>/.exec(html)![0];
      expect(all).toContain('Lecture');
      expect(all).not.toContain('Responsable');
      expect(html).toContain('Enregistrer les accès');
      expect(html).not.toContain('Seuls ceux qui vous sont ouverts');
    });

    it('un seul projet à ouvrir : pas de ligne « Même accès »', () => {
      const html = shown([shared('A', none!), shared('B', p1!)]);
      expect(html).toContain('N’a pas accès à 1 projet<');
      expect(html).not.toContain('Même accès');
    });

    it('sans être administrateur : ce qui ne se règle pas se lit seulement, ou ne se montre pas', () => {
      const closed = { canManage: false, canNameOwners: false };
      const html = shown([shared('A', none!, closed), shared('B', p1!, closed), shared('C', none!, { canNameOwners: false })], { admin: false });
      expect(rows(html)).toEqual(['B', 'C']);
      expect(html).not.toContain('Accès à « B »');
      expect(html).toContain('Seuls ceux qui vous sont ouverts sont dans cette liste.');
      const read = shown([shared('B', p1!, closed)], { admin: false });
      expect(read).toContain('>Fermer</button>');
      expect(read).not.toContain('Enregistrer les accès');
    });

    it('une personne partie ne recevrait rien : seuls ses accès en place se montrent', () => {
      const gone = { ...nadia, devices: [] };
      expect(rows(shown([shared('A', none!), shared('B', p1!)], {}, gone))).toEqual(['B']);
      expect(shown([shared('A', none!)], {}, gone)).toContain('Aucun projet ne lui est ouvert.');
    });
  });
});
