/** D-598 — catalogue des méthodes : recherche, projets d'une méthode, méthode tirée d'un projet, fiche à imprimer. */
import { describe, expect, it } from 'vitest';
import type { Item, MethodVersionSummary, MigrationPlan } from '../../src/core/contracts/entities';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { methodPrintDocument } from '../../src/core/documents/method-print';
import { printHtml } from '../../src/core/documents/print-html';
import { phasesMethod, simpleMethod } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { isCompleteLibraryMethod } from '../../src/core/analyses/config';
import { buildGallery, contentKey, filterGallery, type CardContent } from '../../src/core/studio/gallery';
import { methodFromProject, STARTERS_MAX } from '../../src/core/studio/from-project';
import { latestPublished, methodUses, moveNotes, moveObstacles, moveTogether, type ProjectRef } from '../../src/core/studio/method-projects';
import { starterItems, starterPublicationIssues, withStarterItems } from '../../src/core/studio/starter-items';
import { methodeIncident } from '../fixtures/champs-sous-condition';

const summary = (key: string, version: string, over: Partial<MethodVersionSummary> = {}): MethodVersionSummary =>
  ({ key, version, name: key, status: 'published', origin: 'user', projectCount: 0, createdAt: '2026-12-01', ...over }) as MethodVersionSummary;

describe('recherche dans les méthodes', () => {
  const methods = [summary('builtin.phases', phasesMethod.version, { name: phasesMethod.name, origin: 'builtin' }), summary('user.velo', '1.0.0', { name: 'Achat d’un vélo' })];
  const contents = new Map<string, CardContent>([[contentKey('builtin.phases', phasesMethod.version), { state: 'read', definition: phasesMethod }]]);
  const gallery = buildGallery({ methods, contents });
  const names = (q: string) => filterGallery(gallery, q, contents).sections.flatMap((s) => s.cards.map((c) => c.name));
  it('sans accents ni casse, tous les mots exigés', () => {
    expect(names('VELO')).toEqual(['Achat d’un vélo']);
    expect(names('achat velo')).toEqual(['Achat d’un vélo']);
    expect(names('achat bateau')).toEqual([]);
    // Apostrophe du clavier, apostrophe d'imprimerie.
    expect(names("d'un vélo")).toEqual(['Achat d’un vélo']);
    // Une ligne de service de la carte (« Utilisée par aucun projet ») ne compte pas.
    expect(names('utilisée par')).toEqual([]);
  });
  it('par le nom d’une étape', () => {
    expect(names(phasesMethod.phases[0]!.label)).toContain(phasesMethod.name);
  });
  it('vide : la galerie telle quelle', () => {
    expect(filterGallery(gallery, '  ', contents)).toBe(gallery);
    // Le titre d'une rubrique compte les cartes montrées, pas toutes ses cartes.
    for (const part of filterGallery(gallery, 'zzz', contents).sections) expect(part.title).toMatch(/\(0\)$/);
  });
});

describe('projets d’une méthode', () => {
  const p = (id: string, over: Partial<ProjectRef> = {}): ProjectRef => ({ id, name: id, code: null, status: 'active', methodKey: 'm', methodVersion: '1.0.0', rev: 1, ...over }) as ProjectRef;
  it('la dernière version publiée, brouillons et archives écartés', () => {
    const list = [summary('m', '1.9.0'), summary('m', '1.10.0'), summary('m', '2.0.0', { status: 'draft' }), summary('m', '3.0.0', { status: 'deprecated' }), summary('x', '9.0.0')];
    expect(latestPublished(list, 'm')).toBe('1.10.0');
    expect(latestPublished(list, 'absente')).toBeNull();
  });
  it('les projets en retard d’abord ; un projet clôturé n’attend rien', () => {
    const uses = methodUses([p('b', { methodVersion: '1.1.0' }), p('z'), p('a', { status: 'closed' }), p('autre', { methodKey: 'x' })], 'm', '1.1.0');
    expect(uses.map((u) => [u.project.id, u.newer])).toEqual([['z', '1.1.0'], ['a', null], ['b', null]]);
  });
  it('un choix à faire empêche le passage groupé, et il est dit', () => {
    const plan = { blocking: [], stateMappings: [], dataLoss: [], ruleViolations: [], leftBehind: [], toVerify: [], lostTraits: [], fields: [] } as unknown as MigrationPlan;
    expect(moveObstacles(plan)).toEqual([]);
    expect(moveObstacles({ ...plan, blocking: ['Projet rendu.'] })).toEqual(['Projet rendu']);
    // Un vrai blocage n'est pas caché par une autre ligne.
    expect(moveObstacles({ ...plan, blocking: ['Projet rendu.'], dataLoss: [{}] as never })).toEqual(['Projet rendu', '1 valeur serait retirée']);
    expect(moveObstacles({ ...plan, lostTraits: [{ typeKey: 'x', label: 'Danger', trait: 'risk', itemCount: 2 }, { typeKey: 'y', label: 'Vide', trait: 'risk', itemCount: 0 }] })).toEqual([expect.stringMatching(/^« Danger » perdrait l’usage .*\(2 éléments\)$/)]);
    expect(moveObstacles({ ...plan, blocking: ['2 éléments à trancher'], leftBehind: [{}, {}] as never, dataLoss: [{}] as never })).toEqual(['2 éléments à trancher', '1 valeur serait retirée']);
  });
  it('un projet prêt dit ce qui changera pour lui', () => {
    const field = (change: string, affectedItems: number, typeKey: string | null = 't') => ({ typeKey, fieldKey: change, label: change, change, affectedItems });
    const plan = { impacts: ['Le document « Bilan » devient obligatoire.'], fields: [field('became_required', 2), field('added', 0), field('formula_changed', 1), field('added', 1, null)] } as unknown as MigrationPlan;
    expect(moveNotes(plan)).toEqual(['Le document « Bilan » devient obligatoire', '« became_required » à compléter dans 2 éléments', '« formula_changed » sera calculé dans 1 élément', '« added » à compléter dans la fiche projet']);
  });
  it('un échec n’arrête pas les suivants ; un choix apparu entre-temps arrête ce projet seul', async () => {
    const empty = { blocking: [], stateMappings: [], dataLoss: [], ruleViolations: [], lostTraits: [], fields: [] } as unknown as MigrationPlan;
    const migrated: [string, number][] = [];
    const out = new Map<string, unknown>();
    await moveTogether(
      ['a', 'b', 'c', 'd'],
      {
        rev: async () => 7,
        plan: async (id) => (id === 'b' ? { ...empty, dataLoss: [{}] as never } : empty),
        migrate: async (id, rev) => {
          if (id === 'a') throw new Error('Disque plein.');
          migrated.push([id, rev]);
        },
        reason: (e) => (e as Error).message,
      },
      (id, o) => out.set(id, o),
    );
    expect(migrated).toEqual([['c', 7], ['d', 7]]);
    expect(out.get('a')).toEqual({ ok: false, reason: 'Disque plein' });
    expect(out.get('b')).toEqual({ ok: false, reason: 'le projet a changé : 1 valeur serait retirée' });
    expect(out.get('d')).toEqual({ ok: true });
  });
});

describe('méthode tirée d’un projet', () => {
  const def = methodeIncident();
  let n = 0;
  const item = (title: string, fields: Item['fields'] = {}, over: Partial<Item> = {}): Item =>
    ({ id: `i${++n}`, ref: `INC-${n}`, typeKey: 'incident', title, fields, phase: null, state: 'ouvert', deletedAt: null, rank: `a${String(n).padStart(4, '0')}`, ...over }) as Item;
  const take = (items: Item[], withValues = false) => methodFromProject(def, items, { typeKeys: ['incident'], withValues });

  it('ni personne, ni date ; les valeurs seulement si on les demande', () => {
    const source = [item('Écran noir', { domaine: 'materiel', cause: 'panne', cout: 12, clos_par: 'Dana', cloture: '2026-12-01' })];
    expect(take(source).kept).toEqual([{ key: 'projet_1', typeKey: 'incident', title: 'Écran noir', phase: null }]);
    expect(take(source, true).kept[0]!.fields).toEqual({ domaine: 'materiel', cause: 'panne', cout: 12 });
    expect(JSON.stringify(take(source, true).definition)).not.toContain('Dana');
  });
  it('adresses et téléphones ne sont jamais repris', () => {
    expect(take([item('Écran', { contact: 'dana@exemple.org', cout: 3 })], true).kept[0]!.fields).toEqual({ cout: 3 });
  });
  it('sans les valeurs : seulement ce que l’élément de départ exigera lui-même', () => {
    // Le motif n'est exigé que par des valeurs qui restent dans le projet.
    expect(take([item('Serveur', { urgent: true, domaine: 'materiel', motif_urgence: 'Texte libre' })]).kept[0]!.fields).toBeUndefined();
    // Une liste liée obligatoire vient avec la liste dont elle dépend.
    const strict = structuredClone(def);
    strict.objectTypes[0]!.fields.find((f) => f.key === 'cause')!.required = true;
    const r = methodFromProject(strict, [item('Serveur', { domaine: 'materiel', cause: 'panne', cout: 4 })], { typeKeys: ['incident'], withValues: false });
    expect(r.left).toEqual([]);
    expect(r.kept[0]!.fields).toMatchObject({ domaine: 'materiel', cause: 'panne' });
    expect(r.kept[0]!.fields).not.toHaveProperty('cout');
  });
  it('les éléments de départ de la méthode restent, avec leurs valeurs d’exemple', () => {
    const own = [{ key: 'a', typeKey: 'incident', title: 'Écran noir', fields: { cout: 5 } }, { key: 'b', typeKey: 'incident', title: 'Oublié', fields: { cout: 9 } }];
    const source = withStarterItems(def, null, own);
    const from = (withValues: boolean, typeKeys = ['incident']) => methodFromProject(source, [item('Écran noir', { cout: 7 }), item('Nouveau')], { typeKeys, withValues });
    expect(starterItems(from(false).definition).map((s) => [s.key, s.fields])).toEqual([['a', { cout: 5 }], ['b', { cout: 9 }], ['projet_1', undefined]]);
    expect(starterItems(from(true).definition)[0]!.fields).toEqual({ cout: 7 });
    expect(from(false).already).toBe(1);
    expect(starterItems(from(false, []).definition)).toEqual(own);
  });
  it('depuis une méthode prête à l’emploi, l’onglet Analyses reste', () => {
    const library = METHOD_LIBRARY.find((e) => e.definition.key.startsWith('pret.') && e.definition.modules?.analyses === undefined && isCompleteLibraryMethod(e.definition.key))!.definition;
    expect(methodFromProject(library, [], { typeKeys: [], withValues: false }).definition.modules?.analyses).toEqual({});
  });
  it('un champ exigé dans la situation de l’élément est repris avec les valeurs', () => {
    const source = [item('Serveur', { urgent: true, domaine: 'materiel', motif_urgence: 'Accueil fermé' })];
    const r = take(source, true);
    expect(r.left).toEqual([]);
    expect(r.kept[0]!.fields).toMatchObject({ motif_urgence: 'Accueil fermé' });
  });
  it('supprimés ignorés ; doublons et dépassement laissés de côté avec leur raison', () => {
    const many = Array.from({ length: STARTERS_MAX + 1 }, (_, i) => item(`Élément ${i}`));
    const r = take([item('Élément 0', {}, { rank: 'a0000' }), ...many, item('Effacé', {}, { deletedAt: '2026-12-01' })]);
    expect(r.kept).toHaveLength(STARTERS_MAX);
    expect(r.left.map((l) => l.title)).toEqual(['Élément 0', `Élément ${STARTERS_MAX}`]);
  });
  it('la définition obtenue se publie, et garde l’explication d’un élément déjà proposé', () => {
    const first = take([item('Écran noir'), item('Lenteur')]).definition;
    starterItems(first)[0]!.description = 'x';
    const withNote = structuredClone(first) as typeof first & { modules: { starter: { items: { description?: string }[] } } };
    withNote.modules.starter.items[0]!.description = 'À faire en premier';
    const again = methodFromProject(withNote, [item('Écran noir'), item('Nouveau')], { typeKeys: ['incident'], withValues: false });
    expect(again.kept.map((k) => [k.key, k.description])).toEqual([['projet_1', 'À faire en premier'], ['projet_3', undefined]]);
    expect(starterItems(again.definition).map((k) => k.title)).toEqual(['Écran noir', 'Lenteur', 'Nouveau']);
    expect(validateMethodDefinition(again.definition).ok).toBe(true);
    expect(starterPublicationIssues(again.definition)).toEqual([]);
  });
  it('aucun élément retenu : le bloc disparaît', () => {
    expect(take([]).definition.modules?.starter).toBeUndefined();
  });
});

describe('fiche à imprimer', () => {
  const sheet = (definition: typeof simpleMethod) => methodPrintDocument({ name: definition.name, version: definition.version, status: 'published', definition } as Parameters<typeof methodPrintDocument>[0], 'Pied');
  it('dit les conditions, les demandes et les mises à jour en clair, sans nom interne', () => {
    const doc = sheet(methodeIncident());
    const text = JSON.stringify(doc.tables);
    expect(text).toContain('Sous condition');
    expect(text).toContain('demande Solution, Coût');
    expect(text).toContain('Clos le prend la date du jour s’il est vide');
    expect(text).not.toMatch(/motif_urgence|clos_par|"incident"/);
  });
  it('chaque méthode fournie ou prête à l’emploi s’imprime ; chaque ligne a toutes ses colonnes', () => {
    for (const definition of [simpleMethod, phasesMethod, ...METHOD_LIBRARY.map((e) => e.definition)]) {
      const doc = sheet(definition);
      for (const t of doc.tables) for (const r of t.rows) expect(r, `${definition.key} ${t.heading}`).toHaveLength(t.columns.length);
      expect(doc.tables.some((t) => t.rows.length === 0)).toBe(false);
      expect(printHtml(doc)).toContain('Pied');
    }
  });
});
