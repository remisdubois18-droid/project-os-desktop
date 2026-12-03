/**
 * EQUIPE-DROITS, S3a-1b — écart exact de la bascule, rôle système par rôle système (noyau, états en mémoire) : ce qu'un
 * compte tenait par la **ligne** du rôle (permissions de `access.0003`, lues avant la bascule) et ce qu'il tient par le
 * **calcul** (profil de base, lu depuis la bascule). Jamais plus qu'avant (obligation 5 de S3a) ; chaque perte est nommée.
 * Les mêmes écarts sont vérifiés sur le produit assemblé par `tests/integration/equipe-droits-s3a-bascule.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import {
  DELETE_SHARING_ROLE_ID,
  MANAGER_READ_PERMISSIONS,
  PROFILE_ASSISTANT_HISTORY_READS,
  PROFILE_DELETE_METHODS,
  PROFILE_WHOLE_PROJECT_METHODS,
  SHARING_ROLE_IDS,
  selectorCovers,
} from '../../src/core/access';
import { ALPHA, RULES, allowed, asg, withField, withoutField } from './equipe-droits-s3a-monde';

/**
 * Cibles qu'un appel réel peut produire (même règle que l'« écart exact » de S2a) : une méthode d'espace ne vise jamais un
 * projet (`resolveTarget`) ; la juger sur Alpha ne dirait rien d'un appel réel.
 */
const reachable = (granted: readonly string[]): string[] => granted.filter((g) => RULES.get(g.split(' @ ')[0]!)!.target.kind !== 'workspace' || g.endsWith(' @ espace'));
/** Méthodes accordées quelque part (Alpha, un type d'Alpha, l'espace). */
const methodsOf = (granted: readonly string[]): string[] => [...new Set(granted.map((g) => g.split(' @ ')[0]!))].sort();
const before = (roleId: string, who = 'paul') => reachable(allowed(withoutField([asg('1', 'paul', roleId, ALPHA)]), who));
const after = (roleId: string, who = 'paul') => reachable(allowed(withField([asg('1', 'paul', roleId, ALPHA)]), who));
/** Méthodes que le compte n'a plus **nulle part** (perdues sur une cible et gardées ailleurs : comptées par « jamais plus »). */
const lost = (was: readonly string[], is: readonly string[]): string[] => methodsOf(was).filter((m) => !methodsOf(is).includes(m));

/** Les sept lectures de l'assistant que la Lecture ne donne plus (conception § 3, cas 1). */
const ASSISTANT_READS = ['assistantFill.marks', 'assistantFill.preview', 'assistantSettings.dataClasses', 'providers.askPreview', 'providers.askRuns', 'providers.preview', 'providers.runs'];
/** Ce que « Partage : Modification » ne donne plus, hors suppression et gestes sur le projet entier (S2a, « écart exact »). */
const MODIFICATION_OTHER_LOSSES = [
  'people.remove', // cas 20
  'people.merge', // S2b : même droit que `people.remove`
  ...PROFILE_ASSISTANT_HISTORY_READS, // demande 3 de S2a
  'connectors.m365Archive', 'connectors.m365Connect', 'connectors.m365Create', 'connectors.m365Disconnect', 'connectors.m365Test', 'portfolio.setScore', 'extensions.panelAction',
];

describe('S3a-1b : écart exact de la bascule par rôle système', () => {
  it('« Partage : Lecture » : jamais plus ; perd les sept lectures de l’assistant et la liste des personnes, rien d’autre', () => {
    const was = before(SHARING_ROLE_IDS.read);
    const is = after(SHARING_ROLE_IDS.read);
    expect(is.filter((g) => !was.includes(g))).toEqual([]);
    expect(lost(was, is)).toEqual([...ASSISTANT_READS, 'people.list'].sort());
    // Aucune écriture, avant comme après (hors ce qui est permis à tout compte actif, sans rôle : son modèle de tableau…).
    expect(methodsOf(is).filter((m) => RULES.get(m)!.nature !== 'read' && RULES.get(m)!.anyAccount !== true)).toEqual([]);
    expect(methodsOf(was).filter((m) => RULES.get(m)!.nature !== 'read' && RULES.get(m)!.anyAccount !== true)).toEqual([]);
  });

  it('« Partage : Modification » : jamais plus ; perd la suppression, les gestes sur le projet entier et les pertes nommées de S2a', () => {
    const was = before(SHARING_ROLE_IDS.write);
    const is = after(SHARING_ROLE_IDS.write);
    expect(is.filter((g) => !was.includes(g))).toEqual([]);
    expect(lost(was, is)).toEqual([...PROFILE_DELETE_METHODS, ...PROFILE_WHOLE_PROJECT_METHODS, ...MODIFICATION_OTHER_LOSSES].sort());
    // Elle garde la liste des personnes et change toujours une tâche.
    expect(methodsOf(is)).toEqual(expect.arrayContaining(['people.list', 'items.update', 'items.create']));
  });

  it('« Partage : Suppression » : jamais plus que la Modification d’avant ; rend la suppression, pas les gestes sur le projet entier', () => {
    const was = before(SHARING_ROLE_IDS.write);
    const is = after(DELETE_SHARING_ROLE_ID);
    expect(is.filter((g) => !was.includes(g))).toEqual([]);
    expect(lost(was, is)).toEqual([...PROFILE_WHOLE_PROJECT_METHODS, ...MODIFICATION_OTHER_LOSSES].sort());
    expect(methodsOf(is)).toEqual(expect.arrayContaining([...PROFILE_DELETE_METHODS]));
  });

  it('« Partage : Propriétaire » : inchangé, octet pour octet (lu dans sa ligne avant comme après)', () => {
    expect(after(SHARING_ROLE_IDS.owner)).toEqual(before(SHARING_ROLE_IDS.owner));
  });

  it('N+1 (Sophie, responsable de Paul) : subordonné en Lecture, elle perd la liste des personnes, rien d’autre ; en Modification ou en Suppression, rien', () => {
    const readBefore = before(SHARING_ROLE_IDS.read, 'sophie');
    const readAfter = after(SHARING_ROLE_IDS.read, 'sophie');
    const writeBefore = before(SHARING_ROLE_IDS.write, 'sophie');
    const deleteAfter = after(DELETE_SHARING_ROLE_ID, 'sophie');
    expect(lost(readBefore, readAfter)).toEqual(['people.list']);
    expect(readAfter.filter((g) => !readBefore.includes(g))).toEqual([]);
    expect(after(SHARING_ROLE_IDS.write, 'sophie')).toEqual(writeBefore);
    expect(deleteAfter).toEqual(writeBefore);
    // Jamais une écriture par ce chemin, et rien hors des lectures du responsable.
    for (const g of deleteAfter) {
      const rule = RULES.get(g.split(' @ ')[0]!)!;
      // Permise à tout compte actif hors des projets (son propre modèle de tableau…) : ne doit rien au N+1.
      if (rule.anyAccount === true && g.endsWith(' @ espace')) continue;
      expect(rule.nature, g).toBe('read');
      expect(MANAGER_READ_PERMISSIONS.some((p) => selectorCovers(p.grant, rule)), g).toBe(true);
    }
  }, 180_000);

  /**
   * S3a-1b, relance 2 (demande 5) : les mêmes rôles attribués **sur tout l'espace** (`access.assign`, portée espace ; le partage simple ne le fait
   * jamais). Mesure, pas reprise d'une relecture : la liste exacte des méthodes perdues, et aucun gain.
   */
  it('attribués sur tout l’espace : la Modification perd les 53 de la portée projet plus onze méthodes d’espace (64) ; la Lecture, les mêmes 8 ; jamais plus', () => {
    const wasOf = (roleId: string) => reachable(allowed(withoutField([asg('1', 'paul', roleId, null)]), 'paul'));
    const isOf = (roleId: string) => reachable(allowed(withField([asg('1', 'paul', roleId, null)]), 'paul'));
    const SPACE_ONLY_LOSSES = [
      'documents.discardTemplateDraft', 'documents.setFolder', 'extensions.create', 'extensions.run', 'extensions.stop', 'methods.archiveDraft',
      'methods.deleteDraft', 'methods.restoreDraft', 'portfolio.archiveCriterion', 'providers.test', 'resources.setRate',
    ];
    const onProjectLosses = [...PROFILE_DELETE_METHODS, ...PROFILE_WHOLE_PROJECT_METHODS, ...MODIFICATION_OTHER_LOSSES];
    const writeWas = wasOf(SHARING_ROLE_IDS.write);
    const writeIs = isOf(SHARING_ROLE_IDS.write);
    expect(writeIs.filter((g) => !writeWas.includes(g))).toEqual([]);
    expect(lost(writeWas, writeIs)).toEqual([...onProjectLosses, ...SPACE_ONLY_LOSSES].sort());
    expect(onProjectLosses).toHaveLength(53);
    expect(lost(writeWas, writeIs)).toHaveLength(64);
    const readWas = wasOf(SHARING_ROLE_IDS.read);
    const readIs = isOf(SHARING_ROLE_IDS.read);
    expect(readIs.filter((g) => !readWas.includes(g))).toEqual([]);
    expect(lost(readWas, readIs)).toEqual([...ASSISTANT_READS, 'people.list'].sort());
    expect(lost(readWas, readIs)).toHaveLength(8);
  }, 180_000);
});
