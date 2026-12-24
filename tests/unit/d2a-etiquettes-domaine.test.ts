/**
 * D2a, étape 1 (UC-37, UC-42) : noyau pur des étiquettes (`src/core/domain/labels.ts`). Palette de huit couleurs nommées,
 * validation d'un nom, bornes, ordre d'affichage, étiquettes d'une carte, phrases du Journal. Aucune importation hors du noyau.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  LABELS_PER_CARD_MAX,
  LABELS_PER_PROJECT_MAX,
  LABEL_COLORS,
  LABEL_NAME_MAX,
  attachedSummary,
  cardsWithLabel,
  createdSummary,
  detachedSummary,
  displayColor,
  isLabelColor,
  labelColorName,
  labelsOfItem,
  removedSummary,
  sortLabels,
  updatedSummary,
  validateAttachCount,
  validateLabelName,
  validateNewLabelCount,
} from '../../src/core/domain/labels';

const INTERNAL = /(?<![\p{L}\p{N}])(?:workflows?|transitions?|rangs?|revs?|clés?|identifiants?|builtin|wip|tags?|badges?|labels?)(?![\p{L}\p{N}])|\(s\)|[0-9a-f]{8}-[0-9a-f]{4}-/iu;

describe('palette', () => {
  it('huit clés, huit noms français distincts', () => {
    expect(LABEL_COLORS.map((c) => c.key)).toEqual(['bleu', 'vert', 'jaune', 'orange', 'rouge', 'violet', 'rose', 'gris']);
    expect(LABEL_COLORS.map((c) => c.name)).toEqual(['Bleu', 'Vert', 'Jaune', 'Orange', 'Rouge', 'Violet', 'Rose', 'Gris']);
    expect(new Set(LABEL_COLORS.map((c) => c.name)).size).toBe(8);
  });
  it('une clé inconnue s’affiche en « Gris »', () => {
    expect(isLabelColor('rouge')).toBe(true);
    expect(isLabelColor('turquoise')).toBe(false);
    expect(labelColorName('rouge')).toBe('Rouge');
    expect(labelColorName('turquoise')).toBe('Gris');
    expect(displayColor('turquoise')).toBe('gris');
    expect(displayColor('violet')).toBe('violet');
  });
});

describe('nom d’une étiquette', () => {
  it('retire les blancs de bord', () => {
    expect(validateLabelName('  Urgent  ', [])).toEqual({ ok: true, name: 'Urgent' });
  });
  it('refuse un nom vide ou fait de blancs', () => {
    for (const raw of ['', '   ', '\t']) {
      const r = validateLabelName(raw, []);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.message).toBe('Le nom de l’étiquette est obligatoire.');
    }
  });
  it('40 signes acceptés, 41 refusés', () => {
    expect(LABEL_NAME_MAX).toBe(40);
    expect(validateLabelName('a'.repeat(40), []).ok).toBe(true);
    const r = validateLabelName('a'.repeat(41), []);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toBe('Le nom d’une étiquette tient en 40 signes au plus.');
  });
  it('doublon refusé sans tenir compte de la casse ni des accents, avec la phrase de la fiche', () => {
    const others = [{ name: 'Urgent' }, { name: 'À traiter' }];
    const r = validateLabelName('  urgent ', others);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toBe('Une étiquette « Urgent » existe déjà : posez-la plutôt.');
    const r2 = validateLabelName('A TRAITER', others);
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.message).toBe('Une étiquette « À traiter » existe déjà : posez-la plutôt.');
    expect(validateLabelName('Client', others).ok).toBe(true);
  });
  it('aucun mot interne dans les phrases de refus', () => {
    const msgs = [validateLabelName('', []), validateLabelName('a'.repeat(41), []), validateLabelName('x', [{ name: 'X' }])]
      .map((r) => (r.ok ? '' : r.message))
      .concat([validateNewLabelCount(30) ?? '', validateAttachCount(10) ?? '']);
    for (const m of msgs) expect(m).not.toMatch(INTERNAL);
  });
});

describe('bornes', () => {
  it('30 étiquettes par projet : la trentième se crée, la trente et unième est refusée', () => {
    expect(LABELS_PER_PROJECT_MAX).toBe(30);
    expect(validateNewLabelCount(29)).toBeNull();
    expect(validateNewLabelCount(30)).toBe('Un projet porte au plus 30 étiquettes : retirez-en une avant d’en créer une autre.');
  });
  it('10 étiquettes par carte : la dixième se pose, la onzième est refusée', () => {
    expect(LABELS_PER_CARD_MAX).toBe(10);
    expect(validateAttachCount(9)).toBeNull();
    expect(validateAttachCount(10)).toBe('Un élément porte au plus 10 étiquettes : enlevez-en une avant d’en poser une autre.');
  });
});

describe('ordre d’affichage, étiquettes d’une carte', () => {
  const l = (id: string, name: string, color = 'bleu') => ({ id, name, color });
  it('nom plié (sans accents ni casse) puis identifiant', () => {
    const sorted = sortLabels([l('3', 'zèbre'), l('2', 'Éclair'), l('1', 'eclair'), l('4', 'Alpha')]);
    expect(sorted.map((x) => x.id)).toEqual(['4', '1', '2', '3']);
  });
  it('ne modifie pas le tableau reçu', () => {
    const src = [l('2', 'b'), l('1', 'a')];
    sortLabels(src);
    expect(src.map((x) => x.id)).toEqual(['2', '1']);
  });
  it('étiquettes d’une carte, dans l’ordre d’affichage ; une pose sans étiquette est ignorée', () => {
    const labels = [l('a', 'Urgent'), l('b', 'Client'), l('c', 'Autre')];
    const poses = [
      { itemId: 'x', labelId: 'a' },
      { itemId: 'x', labelId: 'b' },
      { itemId: 'y', labelId: 'c' },
      { itemId: 'x', labelId: 'fantome' },
    ];
    expect(labelsOfItem(labels, poses, 'x').map((x) => x.name)).toEqual(['Client', 'Urgent']);
    expect(labelsOfItem(labels, poses, 'z')).toEqual([]);
  });
  it('nombre de cartes qui portent une étiquette (une pose par carte)', () => {
    const poses = [
      { itemId: 'x', labelId: 'a' },
      { itemId: 'y', labelId: 'a' },
      { itemId: 'y', labelId: 'b' },
    ];
    expect(cardsWithLabel(poses, 'a')).toBe(2);
    expect(cardsWithLabel(poses, 'b')).toBe(1);
    expect(cardsWithLabel(poses, 'c')).toBe(0);
  });
});

describe('phrases du Journal (ancienne et nouvelle valeur dans la phrase, aucun mot interne)', () => {
  it('création', () => {
    expect(createdSummary('Urgent', 'rouge')).toBe('Étiquette « Urgent » (Rouge) créée');
  });
  it('renommer, recolorer, les deux', () => {
    expect(updatedSummary({ name: 'Urgent', color: 'rouge' }, { name: 'À traiter', color: 'rouge' })).toBe('Étiquette « Urgent » renommée « À traiter »');
    expect(updatedSummary({ name: 'Urgent', color: 'rouge' }, { name: 'Urgent', color: 'bleu' })).toBe('Étiquette « Urgent » : couleur changée de Rouge à Bleu');
    expect(updatedSummary({ name: 'Urgent', color: 'rouge' }, { name: 'À traiter', color: 'bleu' })).toBe('Étiquette « Urgent » renommée « À traiter », couleur changée de Rouge à Bleu');
  });
  it('rien ne change : aucune phrase', () => {
    expect(updatedSummary({ name: 'Urgent', color: 'rouge' }, { name: 'Urgent', color: 'rouge' })).toBeNull();
  });
  it('retrait : le nombre de cartes concernées, accordé par `plural` du noyau', () => {
    expect(removedSummary('Urgent', 0)).toBe('Étiquette « Urgent » retirée');
    expect(removedSummary('Urgent', 1)).toBe('Étiquette « Urgent » retirée (elle était posée sur 1 carte)');
    expect(removedSummary('Urgent', 3)).toBe('Étiquette « Urgent » retirée (elle était posée sur 3 cartes)');
  });
  it('pose et enlèvement', () => {
    expect(attachedSummary('A-3', 'Urgent')).toBe('A-3 : étiquette « Urgent » posée');
    expect(detachedSummary('A-3', 'Urgent')).toBe('A-3 : étiquette « Urgent » enlevée');
  });
  it('une clé de couleur inconnue s’écrit « Gris » dans la phrase', () => {
    expect(createdSummary('X', 'turquoise')).toBe('Étiquette « X » (Gris) créée');
  });
  it('aucun mot interne', () => {
    const all = [createdSummary('Urgent', 'rouge'), updatedSummary({ name: 'A', color: 'rouge' }, { name: 'B', color: 'bleu' }) ?? '', removedSummary('A', 3), attachedSummary('A-3', 'A'), detachedSummary('A-3', 'A')];
    for (const s of all) expect(s.replace(/étiquette/gi, '')).not.toMatch(INTERNAL);
  });
});

describe('forme du fichier', () => {
  const src = readFileSync(new URL('../../src/core/domain/labels.ts', import.meta.url), 'utf8');
  it('n’importe rien hors du noyau', () => {
    const imports = [...src.matchAll(/from '([^']+)'/g)].map((m) => m[1]!);
    for (const i of imports) expect(i.startsWith('./') || i.startsWith('../contracts') || i.startsWith('../domain')).toBe(true);
    expect(src).not.toMatch(/renderer|backend/);
  });
  it('réutilise `foldText` et `plural` de `text.ts` : aucune copie locale', () => {
    expect(src).toMatch(/import \{[^}]*foldText[^}]*\} from '\.\/text'/);
    expect(src).toMatch(/import \{[^}]*plural[^}]*\} from '\.\/text'/);
    expect(src).not.toMatch(/(const|function)\s+plural\b/);
    expect(src).not.toMatch(/(const|function)\s+foldText\b/);
  });
});
