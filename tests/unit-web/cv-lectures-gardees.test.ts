/**
 * Lectures d'écran sans essai à elles (audit de la version 2, CV-06 ; D-668) : tâches de tous les projets, tâches des autres projets du plan de
 * l'équipe, projet lu avant d'être copié, dernier champ d'un modèle, rafraîchissement des documents.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { forgetSharedReads } from '../../src/renderer/api/shared-reads';
import { useAllTasks, type AllTasks } from '../../src/renderer/features/all-tasks/data';
import { concernsDocuments } from '../../src/renderer/features/documents/common';
import { useLastField, type LastField } from '../../src/renderer/features/documents/template-editor/last-field';
import { defaultScope, type MyWork } from '../../src/renderer/features/my-work/data';
import { readProjectSource } from '../../src/renderer/features/projects/project-copy/project-copy-run';
import { readOtherTasks } from '../../src/renderer/features/projects/views/team-others';
import { ecran, PontEssai, type Ecran } from './ecran-vivant';

const statuts = simpleMethod.workflows.find((w) => w.key === simpleMethod.objectTypes.find((t) => t.key === 'action')!.workflow)!;
const fini = statuts.states.find((s) => s.category === 'done')!.key;
const tache = (id: string, over: Record<string, unknown> = {}): Item =>
  ({ id, ref: id, typeKey: 'action', title: `Tâche ${id}`, state: statuts.initial, phase: null, rank: 1, parentId: null, deletedAt: null, fields: { debut: '2027-01-04', echeance: '2027-01-08', responsable: 'Camille' }, ...over }) as unknown as Item;
const projet = (id: string, name: string, over: Record<string, unknown> = {}) => ({ id, name, status: 'active', fields: {}, description: '', ...over });

/** Projets et éléments servis par l'essai ; un projet absent de `elements` ne se lit pas. */
const service = { projets: [] as ReturnType<typeof projet>[], elements: {} as Record<string, Item[]>, archive: [] as { itemId: string }[], refus: { code: 'INTERNAL', message: 'illisible' } };
const repond = (method: string, params: unknown): unknown => {
  const { id, projectId } = (params ?? {}) as { id?: string; projectId?: string };
  switch (method) {
    case 'projects.list':
      return service.projets;
    case 'projects.get':
      if (!service.elements[id!]) throw Object.assign(new Error(service.refus.message), { code: service.refus.code });
      return { project: service.projets.find((p) => p.id === id), method: { definition: simpleMethod }, boards: [] };
    case 'items.list':
      return service.elements[projectId!] ?? [];
    case 'board.getArchive':
      return { cards: service.archive, columns: [] };
    case 'board.getDone':
      return { done: [] };
    case 'board.getLook':
      return { covers: [] };
    case 'links.list':
      return [];
    case 'label.get':
      return { labels: [], assignments: [] };
    case 'phases.overview':
      return { phases: [] };
    case 'checklist.counts':
      return { counts: {} };
    case 'runsheet.list':
      return [];
    default:
      throw new Error(`Méthode non servie par l’essai : ${method}`);
  }
};
new PontEssai(repond);

const ouverts: Ecran[] = [];
beforeEach(() => {
  forgetSharedReads();
  Object.assign(service, { projets: [], elements: {}, archive: [], refus: { code: 'INTERNAL', message: 'illisible' } });
});
afterEach(() => {
  for (const e of ouverts.splice(0)) e.quitter();
});
/** Joue un crochet dans un composant sans contenu et rend sa dernière valeur. */
async function crochet<T>(use: () => T): Promise<() => T> {
  let vu: T | undefined;
  const Sonde = () => {
    vu = use();
    return null;
  };
  ouverts.push(await ecran(createElement(Sonde)));
  return () => vu as T;
}

describe('tâches de tous les projets', () => {
  it('projets rangés par nom, accents compris ; celui qui ne se lit pas est nommé, celui rendu est absent', async () => {
    service.projets = [projet('z', 'Zèbre'), projet('e', 'École'), projet('a', 'Archives'), projet('k', 'Kiosque'), projet('r', 'Rendu', { handedBack: '2027-01-01' })];
    service.elements = { z: [tache('z1')], e: [tache('e1')], a: [], r: [tache('r1')] };
    const lu = (await crochet(useAllTasks))().data as AllTasks;
    expect(lu.projects.map((p) => p.project.name)).toEqual(['Archives', 'École', 'Zèbre']);
    expect(lu.projects[1]!.tasks.map((t) => [t.item.id, t.person, t.due])).toEqual([['e1', 'Camille', '2027-01-08']]);
    expect(lu.failed).toEqual(['Kiosque']);
  });
});

describe('tâches des autres projets dans le plan de l’équipe', () => {
  beforeEach(() => {
    service.projets = [projet('ici', 'Ici'), projet('b', 'Autre'), projet('r', 'Rendu', { handedBack: '2027-01-01' })];
    service.elements = {
      ici: [tache('i1')],
      r: [tache('r1')],
      b: [tache('ouverte'), tache('finie', { state: fini }), tache('sans-personne', { fields: { debut: '2027-01-04', echeance: '2027-01-08' } }), tache('sans-date', { fields: { responsable: 'Camille' } }), tache('archivee')],
    };
    service.archive = [{ itemId: 'archivee' }];
  });
  it('les tâches ouvertes, datées et confiées des autres projets, sans l’archive ni un projet rendu', async () => {
    expect(await readOtherTasks('ici')).toEqual({ tasks: [{ id: 'ouverte', title: 'Tâche ouverte', project: 'Autre', person: 'Camille', start: '2027-01-04', end: '2027-01-08' }], unread: 0 });
  });
  it('un projet illisible est compté ; un projet retiré entre-temps, non', async () => {
    delete service.elements.b;
    expect(await readOtherTasks('ici')).toEqual({ tasks: [], unread: 1 });
    service.refus = { code: 'NOT_FOUND', message: 'absent' };
    expect(await readOtherTasks('ici')).toEqual({ tasks: [], unread: 0 });
  });
});

describe('projet lu avant d’être copié', () => {
  it('l’élément venu de la méthode garde son origine ; un autre n’en a pas', async () => {
    service.projets = [projet('p', 'Modèle')];
    service.elements = { p: [tache('m', { methodElement: 'depart-1' }), tache('n')] };
    const lu = await readProjectSource(async (m, p) => repond(m, p), 'p');
    const [m, n] = lu.input.items as unknown as Record<string, unknown>[];
    expect(m!.methodElement).toBe('depart-1');
    expect(n).not.toHaveProperty('methodElement');
  });
});

describe('« Mon travail » sans aucun projet', () => {
  it('s’ouvre sur ce qui me concerne, pas sur tous les projets', () => {
    const w = { me: null, activeCount: 0, projects: [] } as unknown as MyWork;
    expect(defaultScope(w, [])).toBe('mine');
    expect(defaultScope({ ...w, activeCount: 1 }, [])).toBe('all');
  });
});

describe('écran Documents : ce qui le fait relire', () => {
  it('le projet montré, un modèle de document ou une méthode ; pas un autre projet', () => {
    const avis = (projectId: string | null, entityKind: string) => [{ projectId, entityKind }] as unknown as Parameters<ReturnType<typeof concernsDocuments>>[0];
    const p1 = concernsDocuments('p1');
    expect([avis('p1', 'item'), avis(null, 'document_template'), avis(null, 'method')].map(p1)).toEqual([true, true, true]);
    expect([avis('p2', 'item'), avis(null, 'item')].map(p1)).toEqual([false, false]);
    expect(concernsDocuments(null)(avis(null, 'item'))).toBe(false);
  });
});

describe('« Insérer une donnée » dans le dernier champ écrit', () => {
  /** Champs de texte réduits à ce que l'aide emploie : valeur posée par le prototype, sélection, événements. */
  class Champ {
    #value = '';
    type = 'text';
    isConnected = true;
    disabled = false;
    readOnly = false;
    isContentEditable = false;
    evenements: string[] = [];
    interdit = false;
    selectionStart: number | null = null;
    selectionEnd: number | null = null;
    get value() {
      return this.#value;
    }
    set value(v: string) {
      this.#value = v;
    }
    dispatchEvent(e: Event) {
      this.evenements.push(e.type);
    }
    focus() {
      this.evenements.push('focus');
    }
    setSelectionRange(a: number, b: number) {
      [this.selectionStart, this.selectionEnd] = [a, b];
    }
    closest() {
      return this.interdit ? {} : null;
    }
  }
  class Zone extends Champ {
    override get value() {
      return super.value;
    }
    override set value(v: string) {
      super.value = v;
    }
  }
  const avant = { i: globalThis.HTMLInputElement, z: globalThis.HTMLTextAreaElement };
  beforeEach(() => void Object.assign(globalThis, { HTMLInputElement: Champ, HTMLTextAreaElement: Zone }));
  afterEach(() => void Object.assign(globalThis, { HTMLInputElement: avant.i, HTMLTextAreaElement: avant.z }));

  const viser = (l: LastField, cible: unknown) => l.onFocus({ target: cible } as unknown as Parameters<LastField['onFocus']>[0]);
  const champ = (C: typeof Champ, value: string, from: number | null = null, to = from) => Object.assign(new C(), { value, selectionStart: from, selectionEnd: to });

  it.each([
    ['un champ', Champ],
    ['une zone de texte', Zone],
  ])('%s : le texte remplace la sélection, l’écran est prévenu, le curseur suit', async (_nom, C) => {
    const l = (await crochet(useLastField))();
    expect(l.insert('x')).toBe(false);
    const f = champ(C, 'Bonjour monde !', 8, 13);
    viser(l, f);
    expect(l.insert('{{nom}}')).toBe(true);
    expect(f.value).toBe('Bonjour {{nom}} !');
    expect([f.selectionStart, f.selectionEnd]).toEqual([15, 15]);
    // Le focus d'abord : une case qui montre le nom des données replace elle-même le curseur après l'écriture (D-755).
    expect(f.evenements).toEqual(['focus', 'input']);
  });
  it('sans position connue : à la fin', async () => {
    const l = (await crochet(useLastField))();
    const f = champ(Champ, 'Objet : ');
    viser(l, f);
    l.insert('{{nom}}');
    expect(f.value).toBe('Objet : {{nom}}');
  });
  it('un champ qui n’accepte pas de donnée ne remplace pas le dernier ; un éditeur de page l’oublie', async () => {
    const l = (await crochet(useLastField))();
    const f = champ(Champ, '');
    viser(l, f);
    viser(l, Object.assign(new Champ(), { interdit: true }));
    viser(l, Object.assign(new Champ(), { type: 'checkbox' }));
    expect(l.insert('a')).toBe(true);
    expect(f.value).toBe('a');
    viser(l, { isContentEditable: true });
    expect(l.insert('b')).toBe(false);
  });
  it.each([['isConnected', false], ['disabled', true], ['readOnly', true]] as const)('champ devenu inutilisable (%s) : rien n’est écrit', async (cle, valeur) => {
    const l = (await crochet(useLastField))();
    const f = champ(Champ, 'a');
    viser(l, f);
    Object.assign(f, { [cle]: valeur });
    expect(l.insert('b')).toBe(false);
    expect(f.value).toBe('a');
  });
});
