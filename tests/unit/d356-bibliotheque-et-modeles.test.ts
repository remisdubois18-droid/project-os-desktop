/**
 * D-356 (suite de D-352) :
 * - `libraryChoices` : méthodes prêtes à l'emploi proposées dans « Nouveau projet » — dernière version de chaque méthode de la
 *   bibliothèque, seulement si l'espace n'en connaît aucune version ;
 * - `deliverableGaps` : rubriques des modèles de documents fournis que la méthode ne remplit pas (même règle que « Créer ce
 *   livrable »), saisies réservées à une personne jamais signalées, méthode sans type Document signalée.
 * Méthodes et modèles réels ; valeurs attendues écrites à la main.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { deliverableGaps } from '../../src/core/documents/deliverable-gaps';
import { PROJECT_DELIVERABLES } from '../../src/core/documents/library-deliverables';
import { blankMethod, boardMethod_1_2_0 as boardMethod, phasesMethod, simpleMethod } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { libraryChoices } from '../../src/core/studio/library';

const versionOf = (key: string) => libraryChoices([]).find((e) => e.definition.key === key)?.definition.version;

describe('D-356 — méthodes prêtes à l’emploi proposées dans « Nouveau projet »', () => {
  it('espace sans méthode de la bibliothèque : une entrée par méthode, sa dernière version', () => {
    const all = libraryChoices([]);
    const keys = [...new Set(METHOD_LIBRARY.map((e) => e.definition.key))];
    expect(all.map((e) => e.definition.key)).toEqual(keys);
    expect(all).toHaveLength(15);
    expect(versionOf('pret.cycle_v')).toBe('2.5.0');
    expect(versionOf('pret.agile')).toBe('1.6.0');
  });

  it('une méthode dont l’espace a une version (même ancienne, archivée ou en brouillon) n’est plus proposée', () => {
    const rest = libraryChoices([{ key: 'pret.cycle_v' }, { key: 'pret.agile' }, { key: 'builtin.simple' }]);
    expect(rest.map((e) => e.definition.key)).not.toContain('pret.cycle_v');
    expect(rest.map((e) => e.definition.key)).not.toContain('pret.agile');
    expect(rest).toHaveLength(13);
  });
});

const byKey = (def: MethodDefinition) => {
  const r = deliverableGaps(def);
  if (!r.documentType) throw new Error('type Document attendu');
  return Object.fromEntries(r.templates.map((t) => [t.key, t]));
};

describe('D-356 — modèles de documents fournis face à une méthode', () => {
  it('Méthode simple : la note de cadrage est entièrement remplie ; le procès-verbal de mise en production attend ce que la méthode ne fournit pas', () => {
    const t = byKey(simpleMethod as MethodDefinition);
    // Seulement les modèles que « Créer un livrable » sert : les autres (recette, fiche, bilan) se relient à la main.
    expect(Object.keys(t).sort()).toEqual(PROJECT_DELIVERABLES.map((x) => x.key).sort());
    expect(t['generique.note_cadrage']!.toWrite).toEqual([]);
    expect(t['generique.note_cadrage']!.toLink).toEqual([]);
    expect(t['generique.releve_decisions']!.toWrite).toEqual([]);
    // STU-08 (Méthode simple 1.14.0) : seules les réserves restent à rédiger (la méthode n'a pas de type réserve).
    expect(t['generique.pv_mep']!.toWrite).toEqual(['Réserves']);
    // Saisies réservées à une personne (décision, date, signataires) : jamais signalées.
    for (const tpl of Object.values(t)) for (const l of [...tpl.toWrite, ...tpl.toLink]) expect(['Décision', 'Date de la décision', 'Signataires']).not.toContain(l);
  });

  it('Méthode par phases : note de cadrage et relevé de décisions entièrement remplis, rien « à relier »', () => {
    const t = byKey(phasesMethod as MethodDefinition);
    expect(t['generique.note_cadrage']!.toWrite).toEqual([]);
    expect(t['generique.releve_decisions']!.toWrite).toEqual([]);
    for (const tpl of Object.values(t)) expect(tpl.toLink, tpl.key).toEqual([]);
  });

  it('« à relier » : une donnée de même nom présente deux fois arrête la liaison', () => {
    const def = structuredClone(phasesMethod) as MethodDefinition;
    // Deux champs de projet libellés « Contexte » : la rubrique ne se relie plus seule.
    def.projectFields.push({ ...def.projectFields.find((f) => f.key === 'contexte')!, key: 'contexte_bis' });
    const note = byKey(def)['generique.note_cadrage']!;
    expect(note.toLink).toEqual(['Contexte']);
    expect(note.toWrite).toEqual([]);
  });

  it('Méthode vierge : la note de cadrage attend toutes ses rubriques de fond, dans l’ordre du document, sans doublon', () => {
    const note = byKey(blankMethod as MethodDefinition)['generique.note_cadrage']!;
    expect(note.toWrite.slice(0, 3)).toEqual(['Responsable', 'Contexte', 'Besoin et objectifs']);
    expect(new Set(note.toWrite).size).toBe(note.toWrite.length);
    expect(note.total).toBeGreaterThan(note.toWrite.length);
  });

  it('méthode sans type Document : signalée, aucun modèle examiné', () => {
    expect(deliverableGaps(boardMethod as MethodDefinition)).toEqual({ documentType: false });
  });
});
