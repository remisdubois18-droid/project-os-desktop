/**
 * EQUIPE-DROITS, S2b, point 3 — méthodes de module à cible « entité » (conception § 2.1, hypothèse à prouver ; liste : demande
 * G1a-D2 n° 2 de la fiche, dix-neuf méthodes dont trois lectures). Noyau pur : rien n'est branché.
 *
 * Une cible « entité » (point d'ordre du jour, participant, pièce jointe, proposition de réunion, relecteur ou circuit de visa)
 * se résout au **seul projet** par l'historique : `decide` ne connaît ni l'élément ni son type. La méthode ne s'ouvre donc sur
 * le projet que si le **service** prouve sur quel élément il agit (fichier et ligne : journal de S2b). Trois preuves :
 * - `module-rubric` : le service refuse tout élément dont le type ne porte pas le trait de sa rubrique — la rubrique suffit ;
 * - `trait-rubrics` : le service n'agit que sur un type de la méthode qui porte le trait — il faut le droit sur la rubrique
 *   de **chaque** type qui le porte (un type « réunion » et « document » est en Réunions) ;
 * - `all-elements` : le service ne vérifie pas le type de l'élément — au plus prudent, toutes les rubriques d'éléments.
 */
import { describe, expect, it } from 'vitest';
import { BASE_PROFILES, PROFILE_ELEMENT_RUBRICS, PROFILE_ENTITY_METHODS, SHARING_ROLE_IDS, SHARING_ROLE_PERMISSIONS, gridTargetTyping, profilePlaceOf, profileRightOf, type ProfileEntityProof } from '../../src/core/access';
import { ACCESS_RUBRICS, type AccessProfile, type AccessProfileCellRight, type AccessRubricKey } from '../../src/core/contracts/api/access';
import { ALPHA, BETA, RULES, TYPES, TYPES_TWO_TRAITS, UNRESOLVED, WORKSPACE, can, entity, every, onAlpha, onProject, prof, typed, world, type Types } from './equipe-droits-s2b-monde';

/** Les seize écritures : preuve retenue, rubrique, droit. Écrites ici en dur : une place qui change dans le noyau fait tomber l'essai. */
const SIXTEEN: readonly [string, ProfileEntityProof, AccessRubricKey, 'edit' | 'delete'][] = [
  ['meetings.updateAgendaPoint', 'module-rubric', 'reunions', 'edit'],
  ['meetings.moveAgendaPoint', 'module-rubric', 'reunions', 'edit'],
  ['meetings.removeAgendaPoint', 'module-rubric', 'reunions', 'edit'],
  ['meetings.updateParticipant', 'module-rubric', 'reunions', 'edit'],
  ['meetings.removeParticipant', 'module-rubric', 'reunions', 'edit'],
  ['meetings.removeAttachment', 'module-rubric', 'reunions', 'delete'],
  ['meetings.acceptProposal', 'module-rubric', 'reunions', 'edit'],
  ['meetings.rejectProposal', 'module-rubric', 'reunions', 'edit'],
  ['meetings.restoreAttachmentFile', 'all-elements', 'reunions', 'edit'],
  ['documents.generate', 'trait-rubrics', 'documents', 'edit'],
  ['documents.syncExternal', 'all-elements', 'documents', 'edit'],
  ['docReview.giveVisa', 'all-elements', 'documents', 'edit'],
  ['docReview.changeVisa', 'all-elements', 'documents', 'edit'],
  ['docReview.inscribeVisa', 'all-elements', 'documents', 'edit'],
  ['docReview.close', 'all-elements', 'documents', 'edit'],
  ['docReview.withdraw', 'all-elements', 'documents', 'delete'],
];
const THREE_READS = ['meetings.slideDeck', 'documents.reusePlan', 'documents.inspectFile'];
const OF = (proof: ProfileEntityProof) => SIXTEEN.filter(([, p]) => p === proof);
/** Cibles sans type d'un appel réel : l'entité résolue au seul projet, et le projet lui-même (`documents.*` sans `documentId`). */
const bare = (projectId: string) => [entity(projectId), onProject(projectId)];
const openOn = (profile: AccessProfile | null, method: string, types: Types = TYPES): boolean[] => bare(ALPHA).map((t) => can(onAlpha(profile, types), method, t));
const lower = (right: 'edit' | 'delete'): AccessProfileCellRight | undefined => (right === 'delete' ? 'edit' : undefined);
/** Toutes les rubriques au droit voulu, sauf une, laissée au droit juste en dessous (Lecture, ou Modification pour une Suppression). */
const allBut = (right: 'edit' | 'delete', missing: AccessRubricKey): AccessProfile => {
  const cells = { ...every(right).cells };
  const below = lower(right);
  if (below) cells[missing] = below;
  else delete cells[missing];
  return prof(cells);
};
const MODIFICATION_TODAY = world(SHARING_ROLE_PERMISSIONS[SHARING_ROLE_IDS.write], { kind: 'project', projectId: ALPHA });

describe('S2b, point 3 : la liste des dix-neuf', () => {
  it('seize écritures, chacune avec sa preuve, sa rubrique et son droit ; rien d’autre dans la liste', () => {
    expect(Object.keys(PROFILE_ENTITY_METHODS).sort()).toEqual(SIXTEEN.map(([m]) => m).sort());
    for (const [m, proof, rubric, right] of SIXTEEN) {
      expect(PROFILE_ENTITY_METHODS[m], m).toBe(proof);
      expect(profilePlaceOf(m, RULES.get(m)), m).toMatchObject({ kind: 'rubric', rubric });
      expect(profileRightOf(m), m).toBe(right);
      expect(RULES.get(m)?.nature, m).toBe('write');
    }
  });

  it('exhaustif : toute écriture d’une ligne d’éléments dont la cible peut se résoudre au seul projet est dans la liste (une nouvelle venue reste refusée, et l’essai la nomme)', () => {
    const found: string[] = [];
    for (const r of RULES.values()) {
      const place = profilePlaceOf(r.method, r);
      if (place.kind === 'rubric' && ['phases', 'reunions', 'documents', 'livrables'].includes(place.line) && gridTargetTyping(r.target) === 'mixed') found.push(r.method);
    }
    expect(found.sort()).toEqual(SIXTEEN.map(([m]) => m).sort());
  });

  it('trois lectures : déjà dans la Lecture du projet entier, rien à ouvrir', () => {
    for (const m of THREE_READS) {
      expect(RULES.get(m)?.nature, m).toBe('read');
      expect(profilePlaceOf(m, RULES.get(m)), m).toEqual({ kind: 'read' });
      expect(PROFILE_ENTITY_METHODS[m], m).toBeUndefined();
      expect(can(onAlpha(BASE_PROFILES.read), m, entity(ALPHA)), m).toBe(true);
    }
  });
});

describe('S2b, point 3 : accordée avec la rubrique en entier, refusée sans elle', () => {
  it.each(OF('module-rubric'))('%s : la rubrique seule suffit (%s)', (m, _proof, rubric, right) => {
    expect(openOn(prof({ [rubric]: right }), m), 'la rubrique seule').toEqual([true, true]);
    // Sans elle : toutes les autres rubriques au droit voulu n'y changent rien.
    expect(openOn(allBut(right, rubric), m), 'toutes sauf elle').toEqual([false, false]);
    expect(openOn(BASE_PROFILES.read, m), 'Lecture').toEqual([false, false]);
    expect(openOn(null, m), 'profil illisible').toEqual([false, false]);
  });

  it.each(OF('all-elements'))('%s : le service ne vérifie pas le type de l’élément — toutes les rubriques d’éléments, pas la rubrique seule', (m, _proof, rubric, right) => {
    expect(openOn(prof({ [rubric]: right }), m), 'la rubrique seule').toEqual([false, false]);
    expect(openOn(every(right, PROFILE_ELEMENT_RUBRICS), m), 'les huit rubriques d’éléments').toEqual([true, true]);
    for (const r of PROFILE_ELEMENT_RUBRICS) expect(openOn(allBut(right, r), m), `sans ${r}`).toEqual([false, false]);
    // Temps n'est pas une rubrique d'éléments.
    expect(openOn(allBut(right, 'temps'), m), 'sans Temps').toEqual([true, true]);
    // Sur un élément de la rubrique, la rubrique seule suffit toujours (S2a, inchangé).
    expect(can(onAlpha(prof({ [rubric]: right })), m, typed(ALPHA, rubric === 'reunions' ? 'reunion' : 'document')), 'élément de la rubrique').toBe(true);
  });

  it('`documents.generate` sans document (création) : la rubrique de chaque type « document » de la méthode', () => {
    const m = 'documents.generate';
    expect(openOn(prof({ documents: 'edit' }), m)).toEqual([true, true]);
    expect(openOn(allBut('edit', 'documents'), m)).toEqual([false, false]);
    // Type à deux traits (« réunion » et « document », rangé en Réunions) : Documents seule ne suffit plus.
    expect(openOn(prof({ documents: 'edit' }), m, TYPES_TWO_TRAITS)).toEqual([false, false]);
    expect(openOn(prof({ reunions: 'edit' }), m, TYPES_TWO_TRAITS)).toEqual([false, false]);
    expect(openOn(prof({ documents: 'edit', reunions: 'edit' }), m, TYPES_TWO_TRAITS)).toEqual([true, true]);
    // Méthode sans aucun type « document » : rien à générer, rien d'ouvert.
    const none = TYPES.filter((t) => !t.traits.includes('document')) as unknown as Types;
    expect(openOn(BASE_PROFILES.delete, m, none)).toEqual([false, false]);
  });

  it('le droit voulu : la Modification partout n’ouvre ni `meetings.removeAttachment` ni `docReview.withdraw` ; la Suppression les ouvre', () => {
    for (const [m, , , right] of SIXTEEN) {
      expect(openOn(BASE_PROFILES.write, m), `${m} en Modification partout`).toEqual(right === 'delete' ? [false, false] : [true, true]);
      expect(openOn(BASE_PROFILES.delete, m), `${m} en Suppression partout`).toEqual([true, true]);
    }
  });
});

describe('S2b, point 3 : type à deux traits (« réunion » et « document », rangé en Réunions)', () => {
  const TWO = typed(ALPHA, 'seance-dossier');
  const documentsOnly = onAlpha(prof({ documents: 'delete' }), TYPES_TWO_TRAITS);
  const DOCS = SIXTEEN.filter(([m]) => m.startsWith('docReview.') || m.startsWith('documents.')).map(([m]) => m);

  it('Documents seule : aucune méthode `docReview.*` ni `documents.*` de la liste n’est ouverte au projet ; aucune n’agit sur l’élément à deux traits', () => {
    for (const m of DOCS) {
      for (const t of [...bare(ALPHA), TWO]) expect(can(documentsOnly, m, t), `${m} sur ${t.typeKey ?? 'le projet'}`).toBe(false);
      // Sur un élément de la rubrique Documents, elle reste ouverte.
      expect(can(documentsOnly, m, typed(ALPHA, 'document')), m).toBe(true);
    }
  });

  it('Documents seule : aucune méthode de la rubrique Documents à cible d’élément n’est ouverte sur le type à deux traits', () => {
    for (const r of RULES.values()) {
      const place = profilePlaceOf(r.method, r);
      if (place.kind !== 'rubric' || place.rubric !== 'documents' || gridTargetTyping(r.target) === 'untyped') continue;
      expect(can(documentsOnly, r.method, TWO), r.method).toBe(false);
    }
  });

  it('Réunions seule : les méthodes de réunion prouvées s’ouvrent (le type à deux traits est une réunion) ; rien de `docReview.*` ni de `documents.*` au projet', () => {
    const meetingsOnly = onAlpha(prof({ reunions: 'delete' }), TYPES_TWO_TRAITS);
    for (const [m] of OF('module-rubric')) for (const t of [...bare(ALPHA), TWO]) expect(can(meetingsOnly, m, t), m).toBe(true);
    for (const m of DOCS) for (const t of bare(ALPHA)) expect(can(meetingsOnly, m, t), m).toBe(false);
  });
});

describe('S2b, point 3 : aucune élévation', () => {
  const FAMILY: [string, AccessProfile | null][] = [
    ['illisible', null],
    ['Lecture', BASE_PROFILES.read],
    ['Modification', BASE_PROFILES.write],
    ['Suppression', BASE_PROFILES.delete],
    ['éléments en Suppression', every('delete', PROFILE_ELEMENT_RUBRICS)],
    ...ACCESS_RUBRICS.flatMap((r): [string, AccessProfile][] => [
      [`${r} en Modification`, prof({ [r]: 'edit' })],
      [`${r} en Suppression`, prof({ [r]: 'delete' })],
      [`tout sauf ${r}`, allBut('delete', r)],
    ]),
  ];

  it('rien sur Bêta (mêmes clés de type), rien sur l’espace, rien sur une cible non résolue', () => {
    for (const [name, profile] of FAMILY) {
      for (const types of [TYPES, TYPES_TWO_TRAITS]) {
        const state = onAlpha(profile, types);
        for (const [m] of SIXTEEN) for (const t of [...bare(BETA), typed(BETA, 'reunion'), typed(BETA, 'document'), WORKSPACE, UNRESOLVED]) expect(can(state, m, t), `${name} : ${m}`).toBe(false);
      }
    }
  });

  it('tout profil ⊆ « Partage : Modification » d’aujourd’hui, méthode par méthode, sur le projet et sur l’entité', () => {
    for (const [name, profile] of FAMILY) {
      const state = onAlpha(profile, TYPES_TWO_TRAITS);
      for (const [m] of SIXTEEN) for (const t of bare(ALPHA)) if (can(state, m, t)) expect(can(MODIFICATION_TODAY, m, t), `${name} : ${m}`).toBe(true);
    }
  });

  it('les permissions ajoutées portent toutes le projet ; aucune règle, aucune portée d’espace', async () => {
    const { compileProfile } = await import('../../src/core/access');
    const added = compileProfile(BASE_PROFILES.delete, ALPHA, TYPES_TWO_TRAITS).filter((p) => p.grant.kind === 'capability' && p.grant.method in PROFILE_ENTITY_METHODS);
    expect(added.filter((p) => p.scope.kind === 'project')).toHaveLength(16);
    for (const p of added) {
      expect(p.scope.kind === 'project' || p.scope.kind === 'type').toBe(true);
      expect((p.scope as { projectId?: string }).projectId).toBe(ALPHA);
      expect('rule' in p).toBe(false);
    }
  });
});
