/**
 * B2 (UC-25) — champs demandés à la génération d'un document : noyau pur (`generation-fields.ts`).
 * Une seule règle de validation : celle de `fields.ts` (`normalizeFieldValue`, `missingRequired`, `isEmpty`).
 */
import { describe, expect, it } from 'vitest';
import {
  checkGenerationValues,
  generationFieldGroups,
  generationStartValues,
  issuesByField,
  REQUIRED_MESSAGE,
  usedDocFieldKeys,
} from '../../src/core/documents/generation-fields';
import { champsMethod } from '../fixtures/modeles-champs/method';

const note = champsMethod().objectTypes.find((t) => t.key === 'note')!;
const defs = note.fields;

describe('champs demandés', () => {
  it('obligatoires et utilisés par le modèle en haut, les autres à part, jamais un champ calculé', () => {
    const g = generationFieldGroups(defs, ['echeance']);
    expect(g.main.map((d) => d.key)).toEqual(['nature', 'echeance', 'confidentiel']);
    expect(g.others.map((d) => d.key)).toEqual(['montant', 'redacteur', 'action_liee']);
    expect([...g.main, ...g.others].some((d) => d.key === 'double')).toBe(false);
  });

  it('un champ calculé utilisé par le modèle n’est pas demandé non plus', () => {
    expect(generationFieldGroups(defs, ['double']).main.map((d) => d.key)).toEqual(['nature', 'confidentiel']);
  });

  it('clés utilisées : sources doc.fields.<clé> des correspondances scalaires seulement', () => {
    expect(
      usedDocFieldKeys([
        { slot: 'a', kind: 'scalar', source: 'doc.fields.nature' },
        { slot: 'b', kind: 'scalar', source: 'project.fields.nature' },
        { slot: 'c', kind: 'scalar', source: 'doc.ref' },
        { slot: 'd', kind: 'list', typeKey: 'action' },
        { slot: 'e', kind: 'scalar', source: 'doc.fields.nature' },
      ] as never),
    ).toEqual(['nature']);
  });

  it('valeurs de départ : valeur par défaut de la définition, rien d’autre', () => {
    const withDefault = [...defs, { key: 'urgence', label: 'Urgence', type: 'text' as const, defaultValue: 'normale' }];
    expect(generationStartValues(withDefault)).toEqual({ urgence: 'normale' });
    expect(generationStartValues(defs)).toEqual({});
  });
});

describe('contrôle avant envoi', () => {
  const ok = { nature: 'info', confidentiel: false };

  it('zéro et « faux » sont des valeurs ; calculé retiré de l’envoi', () => {
    const r = checkGenerationValues(defs, { ...ok, montant: 0, double: 5 });
    expect(r.issues).toEqual([]);
    expect(r.values).toEqual({ nature: 'info', confidentiel: false, montant: 0 });
  });

  it('refuse un obligatoire absent, vide ou fait d’espaces, avec une phrase par champ', () => {
    const texte = [{ key: 't', label: 'Objet', type: 'text' as const, required: true }];
    expect(checkGenerationValues(texte, { t: '   ' }).issues).toEqual([{ path: 'fields.t', message: REQUIRED_MESSAGE }]);
    const r = checkGenerationValues(defs, { nature: '' });
    expect(r.issues).toEqual([
      { path: 'fields.nature', message: REQUIRED_MESSAGE },
      { path: 'fields.confidentiel', message: REQUIRED_MESSAGE },
    ]);
    expect(REQUIRED_MESSAGE).toBe('Ce champ est obligatoire.');
  });

  it('refuse une liste vide pour un choix multiple obligatoire, un nombre absent, une date absente', () => {
    const multi = [{ key: 'tags', label: 'Étiquettes', type: 'multienum' as const, required: true, options: [{ key: 'a', label: 'A' }] }];
    expect(checkGenerationValues(multi, { tags: [] }).issues).toHaveLength(1);
    const nb = [{ key: 'n', label: 'N', type: 'number' as const, required: true }];
    expect(checkGenerationValues(nb, { n: null }).issues).toEqual([{ path: 'fields.n', message: REQUIRED_MESSAGE }]);
    expect(checkGenerationValues(nb, {}).issues).toHaveLength(1);
    const dt = [{ key: 'd', label: 'D', type: 'date' as const, required: true }];
    expect(checkGenerationValues(dt, { d: '' }).issues).toHaveLength(1);
  });

  it('bornes et options inconnues : messages de normalizeFieldValue', () => {
    const r = checkGenerationValues(defs, { ...ok, montant: 5000, nature: 'autre' });
    expect(r.issues).toEqual(
      expect.arrayContaining([
        { path: 'fields.montant', message: '« Montant » doit être ≤ 1000.' },
        { path: 'fields.nature', message: '« Nature » : option inconnue.' },
      ]),
    );
  });

  it('un refus par champ : pas de doublon « obligatoire » quand la valeur est déjà invalide', () => {
    const r = checkGenerationValues(defs, { confidentiel: false, nature: 'autre' });
    expect(r.issues.filter((i) => i.path === 'fields.nature')).toHaveLength(1);
  });
});

describe('refus du serveur', () => {
  it('reportés par clé de champ', () => {
    expect(
      issuesByField([
        { path: 'fields.nature', message: 'Le champ « Nature » est obligatoire.' },
        { path: 'title', message: 'x' },
        { path: 'fields.montant', message: '« Montant » doit être ≤ 1000.' },
      ]),
    ).toEqual({ nature: 'Le champ « Nature » est obligatoire.', montant: '« Montant » doit être ≤ 1000.' });
  });
});
