/** D-1393 (UC-16) : règles de la fenêtre « à côté », sans l'ouvrir. */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiResult } from '../../src/core/contracts/api';
import type { ProjectTeamRights } from '../../src/core/contracts/entities';
import { closedNote, hasTeamRight, isBeside, isShared, ownsProject, projectWritable, shownBeside, teamRightNote } from '../../src/core/domain/project-writable';
import { TEAM_RUBRICS } from '../../src/core/team/profiles';
import { BESIDE_METHODS, sideBySide, stillAt } from '../../src/core/ui/beside';
import { launchRequestOf, parseBesideRequest, parseLaunchRequest } from '../../src/core/ui/launch-request';
import { asShownBeside, keepStationChoices, readingStorage } from '../../src/renderer/api/beside';
import { CopyButton } from '../../src/renderer/components/CopyButton';
import { readAndAdopt } from '../../src/renderer/components/old-meeting-notes';
import { ToastProvider } from '../../src/renderer/components/toast';
import { AccessLine } from '../../src/renderer/features/meetings/BeforeSession';
import { backupFeature } from '../../src/renderer/features/backup';
import { projectTemplatesFeature } from '../../src/renderer/features/projects/project-templates';
import { providersFeature } from '../../src/renderer/features/providers';
import { projectBeside } from '../../src/renderer/shell/beside/use-beside';

const ID = '3f2b8c1e-5d47-4a6b-9c0d-1e2f3a4b5c6d';
const equipe = (closed?: ProjectTeamRights['closed']): ProjectTeamRights => ({
  owner: true,
  rights: Object.fromEntries(TEAM_RUBRICS.map((r) => [r, 'delete'])) as ProjectTeamRights['rights'],
  ...(closed ? { closed } : {}),
});

type Montre = { teamRights?: ProjectTeamRights };

describe('projet montré à côté', () => {
  it('rien ne s’y modifie, même pour la personne responsable', () => {
    for (const p of [{ status: 'active' as const }, { status: 'active' as const, teamRights: equipe() }]) {
      const vu = shownBeside(p);
      expect(projectWritable(p)).toBe(true);
      expect(projectWritable(vu)).toBe(false);
      expect(TEAM_RUBRICS.some((r) => hasTeamRight(vu, r))).toBe(false);
      expect(ownsProject(vu)).toBe(false);
      expect(teamRightNote(vu, 'budget')).toBe('Cette fenêtre montre le projet en lecture. Pour le modifier, ouvrez-le dans la fenêtre principale.');
      expect(isBeside(p)).toBe(false);
      expect(isBeside(vu)).toBe(true);
    }
  });
  it('« Partagé » reste vrai pour un projet d’équipe, et lui seul', () => {
    expect(isShared(shownBeside<Montre>({}))).toBe(false);
    expect(isShared(shownBeside<Montre>({ teamRights: equipe() }))).toBe(true);
  });
  it('un projet fermé à cet ordinateur garde sa propre raison', () => {
    const parti = { why: 'left' as const, at: null, removable: true };
    const vu = shownBeside({ teamRights: equipe(parti) });
    expect(teamRightNote(vu)).toBe(closedNote(parti));
    expect(isShared(vu)).toBe(true);
    // Retirer la copie de cet ordinateur est un geste : il se fait dans la fenêtre principale.
    expect(vu.teamRights!.closed).toEqual({ ...parti, removable: false });
  });
});

describe('réponses qui disent ce que la personne peut changer', () => {
  it('réunion : ni l’ordre du jour ni le contenu ne se modifient', () => {
    const reunion = { editable: { agenda: true, content: true }, notes: 'Lu' } as unknown as NonNullable<ApiResult<'meetings.get'>>;
    expect(asShownBeside('meetings.get', reunion)).toEqual({ editable: { agenda: false, content: false }, notes: 'Lu' });
  });
  it('relecture d’un document : ni avis, ni inscription, avec la raison ; une raison déjà dite reste', () => {
    const relecteur = { name: 'Claire', canInscribe: true, canChange: true, canGive: true };
    const liste = (readOnly: string | null) => ({ readOnly, circuits: [{ id: 'c', reviewers: [relecteur] }] }) as unknown as ApiResult<'docReview.list'>;
    expect(asShownBeside('docReview.list', liste(null))).toEqual({
      readOnly: closedNote({ why: 'beside', at: null, removable: false }),
      circuits: [{ id: 'c', reviewers: [{ name: 'Claire', canInscribe: false, canChange: false }] }],
    });
    expect(asShownBeside('docReview.list', liste('Projet clôturé.')).readOnly).toBe('Projet clôturé.');
  });
  it('équipe du projet et réservations : rien à gérer', () => {
    const equipeVue = { canManage: true, canNameOwners: true, mine: equipe().rights } as unknown as ApiResult<'team.project'>;
    const vue = asShownBeside('team.project', equipeVue)!;
    expect([vue.canManage, vue.canNameOwners]).toEqual([false, false]);
    expect(Object.keys(vue.mine!)).toEqual([...TEAM_RUBRICS]);
    expect(new Set(Object.values(vue.mine!))).toEqual(new Set(['read']));
    expect(asShownBeside('bookings.list', [{ id: 'b', may: 'cancel' }] as unknown as ApiResult<'bookings.list'>)).toEqual([{ id: 'b', may: null }]);
  });
  it('projets, seuls ou en liste ; une autre lecture passe telle quelle', () => {
    const projet = { id: 'p', status: 'active' } as const;
    expect(projectWritable(asShownBeside('projects.get', { project: projet } as unknown as ApiResult<'projects.get'>)!.project)).toBe(false);
    expect(asShownBeside('projects.list', [projet] as unknown as ApiResult<'projects.list'>).map((p) => projectWritable(p))).toEqual([false]);
    const items = [{ id: 'i' }] as unknown as ApiResult<'items.list'>;
    expect(asShownBeside('items.list', items)).toBe(items);
  });
});

/** Le même écran dans la fenêtre principale, puis dans celle d'à côté. */
const aCote = <T>(lire: () => T): { principale: T; aCote: T } => {
  const principale = lire();
  vi.stubGlobal('projectOsBesideView', { projectId: ID, onShow: () => () => undefined, openInMain: () => undefined });
  return { principale, aCote: lire() };
};

describe('ce que cette fenêtre ne propose pas', () => {
  afterEach(() => vi.unstubAllGlobals());
  const html = (ecran: ReactElement) => () => renderToStaticMarkup(createElement(ToastProvider, null, ecran));

  it('aucune copie dans le presse-papiers ; l’adresse d’une réunion se lit seulement', () => {
    const copie = aCote(html(createElement(CopyButton, { text: 'x', label: 'Copier le lien' })));
    expect(copie.principale).toContain('Copier le lien');
    expect(copie.aCote).not.toContain('Copier');
    vi.unstubAllGlobals();
    const reunion = aCote(html(createElement(AccessLine, { modality: 'remote', accessLink: 'https://visio.example.org/salle' })));
    expect(reunion.principale.match(/<button/g)).toHaveLength(2);
    expect(reunion.aCote).toContain('visio.example.org');
    expect(reunion.aCote).not.toContain('<button');
  });

  it('ni réglage de l’IA, ni assistant, ni modèle, ni archive du projet', () => {
    const ctx = { project: { project: { id: ID }, moduleData: { providers: true } }, moduleData: { providers: true } } as never;
    const cartes = [...providersFeature.projectSheetPanels!, ...projectTemplatesFeature.projectSheetPanels!, ...backupFeature.projectSheetPanels!];
    expect(cartes.map((c) => c.key)).toEqual(['provider-project-rules', 'project-template-keep', 'backup-dossier-shortcut']);
    const fiche = aCote(() => [...cartes, ...providersFeature.itemFieldMarks!].map((c) => c.render(ctx) !== null));
    expect(fiche.principale).toEqual([true, true, true, true]);
    expect(fiche.aCote).toEqual([false, false, false, false]);
    vi.unstubAllGlobals();
    expect(aCote(() => providersFeature.projectTabs![0]!.isAvailable(ctx))).toEqual({ principale: true, aCote: false });
  });

  it('une copie de secours de réunion n’y est ni lue, ni reprise, ni retirée', async () => {
    const poste = new Map([['pos.reunion', 'Notes']]);
    const lu = vi.fn((k: string) => poste.get(k) ?? null);
    vi.stubGlobal('localStorage', { getItem: lu, setItem: vi.fn(), removeItem: (k: string) => poste.delete(k) });
    aCote(() => null);
    expect(await readAndAdopt('pos.reunion')).toEqual({ copy: null });
    expect(lu).not.toHaveBeenCalled();
    expect(poste.size).toBe(1);
  });
});

describe('choix du poste', () => {
  const poste = (depart: Record<string, string>) => {
    const garde = new Map(Object.entries(depart));
    const stockage = {
      get length() {
        return garde.size;
      },
      key: (i: number) => [...garde.keys()][i] ?? null,
      getItem: (k: string) => garde.get(k) ?? null,
      setItem: vi.fn(),
      removeItem: vi.fn(),
      clear: vi.fn(),
    };
    return stockage satisfies Storage;
  };
  beforeEach(() => vi.unstubAllGlobals());

  it('les choix se lisent ; ceux faits ici tiennent le temps de la fenêtre, sans rien écrire', () => {
    const vrai = poste({ theme: 'sombre', colonnes: '3' });
    const ici = readingStorage(vrai);
    expect([ici.getItem('theme'), ici.length, ici.key(1), ici.key(2)]).toEqual(['sombre', 2, 'colonnes', null]);
    ici.setItem('theme', 'clair');
    ici.setItem('taille', '16');
    ici.removeItem('colonnes');
    expect([ici.getItem('theme'), ici.getItem('taille'), ici.getItem('colonnes'), ici.length]).toEqual(['clair', '16', null, 2]);
    ici.clear();
    expect([ici.getItem('theme'), ici.length]).toEqual([null, 0]);
    for (const geste of [vrai.setItem, vrai.removeItem, vrai.clear]) expect(geste).not.toHaveBeenCalled();
    expect(vrai.getItem('theme')).toBe('sombre');
  });

  it('seule la fenêtre « à côté » est ainsi ; la fenêtre principale garde son stockage', () => {
    const vrai = poste({});
    const ecran = { localStorage: vrai } as unknown as Window;
    keepStationChoices(ecran);
    expect(ecran.localStorage).toBe(vrai);
    aCote(() => null);
    keepStationChoices(ecran);
    ecran.localStorage.setItem('theme', 'clair');
    expect(vrai.setItem).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe('partage de l’écran', () => {
  it('deux moitiés qui se touchent, sur l’écran de la fenêtre', () => {
    expect(sideBySide({ x: 1920, y: 24, width: 1367, height: 744 })).toEqual({
      main: { x: 1920, y: 24, width: 683, height: 744 },
      beside: { x: 2603, y: 24, width: 684, height: 744 },
    });
  });
  it('trop étroit pour deux : la fenêtre principale ne bouge pas', () => {
    expect(sideBySide({ x: 0, y: 0, width: 1279, height: 800 })).toBeNull();
    expect(sideBySide({ x: 0, y: 0, width: 1280, height: 800 })).not.toBeNull();
  });
  it('déplacée depuis par la personne, à quelques points près', () => {
    const place = { x: 0, y: 0, width: 960, height: 1040 };
    expect(stillAt({ x: -8, y: 0, width: 976, height: 1048 }, place)).toBe(true);
    expect(stillAt({ x: 0, y: 0, width: 1200, height: 1040 }, place)).toBe(false);
  });
});

describe('demandes de cette fenêtre', () => {
  it('un projet et une rubrique, rien d’autre', () => {
    expect(parseBesideRequest({ projectId: ID, tab: 'type:action', kind: 'item', itemId: ID })).toEqual({ kind: 'project', projectId: ID, tab: 'type:action' });
    expect(parseBesideRequest({ projectId: ID, tab: '<b>' })).toEqual({ kind: 'project', projectId: ID });
    for (const faux of [null, 'x', {}, { projectId: 'x' }, { projectId: 3 }, { projectId: `${ID}\n` }]) expect(parseBesideRequest(faux)).toBeNull();
    expect(parseLaunchRequest({ kind: 'project', projectId: ID })).toEqual({ kind: 'project', projectId: ID });
  });
  it('aucun lien venu de l’extérieur ne porte cette demande', () => {
    expect(launchRequestOf([`project-os://project/${ID}`])).toBeNull();
    expect(launchRequestOf(['--geste=project'])).toBeNull();
  });
  it('les appels permis ne contiennent aucun verbe d’écriture', () => {
    expect([...BESIDE_METHODS].filter((m) => /\.(add|create|update|remove|delete|set(?![a-z])|save|export|open[A-Z]?$|import|send|choose|move|undo|restore|archive$|close$|publish|apply|write|discard|keep|run|begin|finish)/.test(m))).toEqual([]);
  });
});

describe('projet proposé', () => {
  const actifs = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  it('le dernier autre projet ouvert, sinon le premier autre projet actif', () => {
    expect(projectBeside('a', ['a', 'c', 'b'], actifs)).toBe('c');
    expect(projectBeside('a', ['a', 'z'], actifs)).toBe('b');
    expect(projectBeside('a', ['a'], [{ id: 'a' }])).toBeNull();
    expect(projectBeside(null, [], [])).toBeNull();
  });
});
