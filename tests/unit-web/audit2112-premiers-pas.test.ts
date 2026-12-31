/**
 * Audit du 21/12/2026, chantier « Premiers pas et aide » : fiches « Comment faire… » (NOV-02), recherche (NOV-16), nom proposé
 * à la création de l'espace (NOV-10, FDP-15), « Moi » en tête des personnes, fenêtre « Nouveau projet » allégée (NOV-09,
 * ERG-08), restauration sur un poste neuf (FSE-15). Les contrôles qui lisent les sources sont dans
 * `tests/unit/audit2112-premiers-pas-sources.test.ts` (côté Node).
 */
import { describe, expect, it } from 'vitest';
import { workspacePasswordProblem } from '../../src/core/domain/workspace-password';
import { displayNameFromAccount } from '../../src/core/domain/account-name';
import { HOW_TO, PASSWORD_FORGOTTEN_TEXT } from '../../src/core/ui/how-to';
import { SPACES } from '../../src/core/ui/spaces';
import { findGestures } from '../../src/renderer/features/search/gestures';
import type { CurrentProjectNav } from '../../src/renderer/features/projects/current-project-nav';
import { onHelpRequest, requestGuideSearch, requestHelpTopic, takeHelpRequest } from '../../src/renderer/shell/menu/help-request';
import { routeOf } from '../../src/renderer/shell/menu/model';
import { peopleFrom, withPeopleList } from '../../src/renderer/components/people-context';
import { firstSentence, isKeyField } from '../../src/renderer/features/projects/NewProjectWizard';
import { defaultRestoreAsCopy } from '../../src/renderer/features/backup/RestoreBackupDialog';
import { howToFor } from '../../src/renderer/features/help/how-to-help';
import type { FieldDef } from '../../src/core/contracts/method';
import type { BackupInspection } from '../../src/core/contracts/api/backup';

describe('NOV-02 — fiches « Comment faire… »', () => {
  it('identifiants uniques, de trois à huit lignes ; les douze tâches de l’audit, l’équipe, les tâches et les risques de tous les projets', () => {
    expect(new Set(HOW_TO.map((t) => t.id)).size).toBe(HOW_TO.length);
    for (const t of HOW_TO) expect(t.steps.length, t.id).toBeGreaterThanOrEqual(3);
    for (const t of HOW_TO) expect(t.steps.length, t.id).toBeLessThanOrEqual(8);
    expect(HOW_TO.map((t) => t.id)).toEqual(['creer-projet', 'ajouter-tache', 'changer-date', 'joindre-fichier', 'temps-passe', 'cloturer-projet', 'preparer-reunion', 'compte-rendu', 'note-cadrage', 'budget', 'sauvegarde', 'rouvrir', 'mot-de-passe-oublie', 'creer-equipe', 'rejoindre-equipe', 'toutes-taches', 'tous-risques', 'fournisseurs-communs', 'creer-modele', 'ranger-modeles', 'modele-schema', 'charte', 'modele-projet', 'autre-modele', 'estimer-charge', 'corbeille', 'changer-nom', 'imprimer', 'me-rappeler', 'automatiser', 'annuler', 'langue', 'raccourcis-clavier']);
  });

  it('aucun mot interne : ni sigle de cas d’usage, ni numéro de décision, ni état de vérification', () => {
    const text = HOW_TO.flatMap((t) => [t.title, ...t.steps]).join('\n');
    expect(text).not.toMatch(/\bUC-\d|\bD-\d|Linux|e2e|vérifié \(|STATUS/);
  });

  it('« Y aller » mène à une rubrique connue ; la fiche s’ouvre d’emblée depuis sa rubrique', () => {
    const rubriques = SPACES.flatMap((s) => s.groups.flatMap((g) => [...g.entries]));
    for (const t of HOW_TO) if (t.entry) expect(rubriques, t.id).toContain(t.entry);
    expect(howToFor('backup')?.id).toBe('sauvegarde');
    expect(howToFor('shell:meetings')?.id).toBe('preparer-reunion');
    expect(howToFor('journal')).toBeUndefined();
    expect(howToFor(null)).toBeUndefined();
  });

  it('mot de passe oublié : la même phrase à l’accueil et dans l’Aide, sans promesse de récupération', () => {
    expect(HOW_TO.find((t) => t.id === 'mot-de-passe-oublie')!.steps[0]).toBe(PASSWORD_FORGOTTEN_TEXT);
    expect(PASSWORD_FORGOTTEN_TEXT).toContain('Personne ne peut retrouver ce mot de passe');
  });

  it('fiche demandée par la recherche : reprise une fois, ou reçue tout de suite par l’Aide affichée', () => {
    requestHelpTopic('budget', 1_000);
    expect(takeHelpRequest(2_000)).toEqual({ topic: 'budget' });
    expect(takeHelpRequest(2_000)).toBeNull();
    requestHelpTopic('budget', 1_000);
    expect(takeHelpRequest(20_000)).toBeNull();
    const got: unknown[] = [];
    const off = onHelpRequest((r) => got.push(r));
    requestHelpTopic('corbeille');
    requestGuideSearch(' jalon ');
    expect(got).toEqual([{ topic: 'corbeille' }, { guide: 'jalon' }]);
    expect(takeHelpRequest()).toBeNull();
    off();
  });
});

describe('NOV-16 — « Rechercher ou demander » hors d’un projet et avec un projet', () => {
  const entries = [
    { key: 'shell:my-work', label: 'Mon travail' },
    { key: 'shell:projects', label: 'Projets' },
    { key: 'shell:help', label: 'Aide' },
    { key: 'backup', label: 'Sauvegarde et restauration' },
  ];
  const project: CurrentProjectNav = {
    projectId: 'p1',
    projectName: 'Intranet',
    openTab: () => undefined,
    groups: [
      { key: 'taches', label: 'Tâches', tabs: [{ key: 'view:actions', label: 'Actions' }] },
      { key: 'budget', label: 'Budget et achats', tabs: [{ key: 'tab:finance', label: 'Budget' }] },
      { key: 'documents', label: 'Documents', tabs: [{ key: 'tab:documents', label: 'Documents' }] },
    ],
  };
  const find = (q: string, withProject = false) => findGestures(q, { entries, project: withProject ? project : null, routeOf });

  it('rappels, automatismes et raccourcis : la fiche de l’Aide, projet ouvert ou non (automv-3)', () => {
    for (const [q, topic] of [['rappel', 'me-rappeler'], ['me rappeler', 'me-rappeler'], ['raccourcis', 'raccourcis-clavier'], ['automatisme', 'automatiser']] as const)
      for (const inProject of [false, true]) expect(find(q, inProject).map((g) => g.helpTopic), q).toContain(topic);
  });

  it('« aide » mène à l’Aide', () => {
    const [first] = find('aide');
    expect(first).toMatchObject({ label: 'Ouvrir « Aide »', route: { kind: 'help' } });
  });

  it('hors d’un projet, « ajouter une tâche », « budget », « note de cadrage », « compte rendu » proposent la fiche de l’Aide', () => {
    expect(find('ajouter une tâche')[0]).toMatchObject({ label: 'Aide : Ajouter une tâche (une action)', route: { kind: 'help' }, helpTopic: 'ajouter-tache', where: 'Aide › Comment faire…' });
    expect(find('budget').map((g) => g.helpTopic)).toContain('budget');
    expect(find('note de cadrage').map((g) => g.helpTopic)).toContain('note-cadrage');
    expect(find('compte rendu').map((g) => g.helpTopic)).toContain('compte-rendu');
    expect(find('mot de passe oublié').map((g) => g.helpTopic)).toContain('mot-de-passe-oublie');
  });

  it('dans un projet, le geste qui mène à l’écran passe avant la fiche d’aide', () => {
    const r = find('ajouter une tâche', true);
    expect(r[0]).toMatchObject({ label: 'Ajouter une tâche (une action)', route: { kind: 'project', tab: 'view:actions' } });
    expect(r.map((g) => g.helpTopic)).toContain('ajouter-tache');
    expect(find('note de cadrage', true)[0]!.label).toBe('Ajouter ou générer un document');
  });

  it('sans entrée « Aide » dans le menu, aucune fiche n’est proposée', () => {
    expect(findGestures('budget', { entries: entries.filter((e) => e.key !== 'shell:help'), project: null, routeOf }).some((g) => g.helpTopic)).toBe(false);
  });

  it('l’exemple de la fenêtre parle à une personne qui débute ; les critères sont repliés', async () => {
    const m = await import('../../src/renderer/features/search/search-messages');
    expect(m.SEARCH_INTRO).toContain('« ajouter une tâche »');
    expect(m.SEARCH_INTRO).not.toContain('MS Project');
  });
});

describe('NOV-10, FDP-15 — nom proposé et « Moi » en tête', () => {
  it('nom lisible tiré de l’identifiant ; rien pour un identifiant technique', () => {
    expect(displayNameFromAccount('jean.dupont')).toBe('Jean Dupont');
    expect(displayNameFromAccount('MAISON\\agnes_dupont-martin')).toBe('Agnes Dupont Martin');
    expect(displayNameFromAccount('Hélène')).toBe('Hélène');
    expect(displayNameFromAccount('root')).toBe('');
    expect(displayNameFromAccount('Administrateur')).toBe('');
    expect(displayNameFromAccount('u12345')).toBe('');
    expect(displayNameFromAccount('')).toBe('');
    expect(displayNameFromAccount(undefined)).toBe('');
  });

  it('la personne du poste est en tête de liste, quel que soit l’ordre alphabétique', () => {
    const list = withPeopleList(peopleFrom({ name: 'Zoé Martin' }), { people: [{ id: 'a', name: 'Anne Roux', aliases: [], accountId: null }] } as never)!;
    expect(list.map((c) => c.name)).toEqual(['Zoé Martin', 'Anne Roux']);
    expect(list[0]!.self).toBe(true);
  });
});

describe('NOV-09, ERG-08 — « Nouveau projet »', () => {
  const f = (over: Partial<FieldDef>): FieldDef => ({ key: 'x', label: 'X', type: 'text', ...over }) as FieldDef;
  it('montrés d’emblée : obligatoires, responsable, date de fin ; le reste replié', () => {
    expect(isKeyField(f({ key: 'responsable', type: 'person' }))).toBe(true);
    expect(isKeyField(f({ key: 'date_fin', label: 'Date de fin prévue', type: 'date' }))).toBe(true);
    expect(isKeyField(f({ key: 'date_debut', label: 'Date de début', type: 'date' }))).toBe(false);
    expect(isKeyField(f({ key: 'objectif', type: 'longtext' }))).toBe(false);
    expect(isKeyField(f({ key: 'contexte', type: 'longtext', required: true }))).toBe(true);
  });

  it('une phrase par méthode, la suite sous « Voir le détail »', () => {
    expect(firstSentence('Pour un petit projet. Actions, décisions et réunions.')).toEqual({ head: 'Pour un petit projet.', rest: 'Actions, décisions et réunions.' });
    expect(firstSentence('Une seule phrase')).toEqual({ head: 'Une seule phrase', rest: '' });
    // « v1.2 » ou « p. ex. » ne coupent pas : une coupe se fait seulement avant une majuscule.
    expect(firstSentence('Méthode v1.2 pour tous. Suite.').head).toBe('Méthode v1.2 pour tous.');
  });

});

describe('FSE-15 — restauration sur un poste neuf', () => {
  const info = (shared = 0) => ({ sharedDocuments: shared }) as unknown as BackupInspection;
  it('poste sans espace : « À l’identique » proposé ; sinon « Comme copie », sauf documents partagés', () => {
    expect(defaultRestoreAsCopy(info(), true)).toBe(false);
    expect(defaultRestoreAsCopy(info(), false)).toBe(true);
    expect(defaultRestoreAsCopy(info())).toBe(true);
    expect(defaultRestoreAsCopy(info(2), false)).toBe(false);
  });
});

describe('ERG-17 — raison du refus du mot de passe dite une seule fois', () => {
  it('l’indicateur tait la raison quand le champ l’affiche déjà, et la dit sinon', async () => {
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { PasswordStrength } = await import('../../src/renderer/components/password-strength');
    // Assez long mais trop courant : la règle le refuse et dit pourquoi, sauf si le champ l'affiche déjà.
    const courant = 'a'.repeat(12);
    const raison = workspacePasswordProblem(courant)!;
    const alone = renderToStaticMarkup(createElement(PasswordStrength, { value: courant }));
    const withField = renderToStaticMarkup(createElement(PasswordStrength, { value: courant, problemShown: true }));
    expect(alone).toContain(raison);
    expect(withField).not.toContain(raison);
    expect(withField).not.toContain('phrase de quatre mots');
    expect(withField).toContain('Refusé');
  });

  it('NOV-08 : trop court, l’indicateur compte les caractères au lieu de dire « Refusé »', async () => {
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { PasswordStrength } = await import('../../src/renderer/components/password-strength');
    const html = (value: string) => renderToStaticMarkup(createElement(PasswordStrength, { value })).replace(/<!-- -->/g, '');
    expect(html('c')).toContain('1 caractère sur 12');
    expect(html('court')).toContain('5 caractères sur 12');
    expect(html('court')).not.toContain('Refusé');
  });
});
