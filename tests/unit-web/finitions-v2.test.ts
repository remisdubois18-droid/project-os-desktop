/** Finitions de la version 2 : montants d'une méthode, explication d'une méthode fournie, bord d'une liste à ranger, fiche en consultation. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { DueRepeatRecord } from '../../src/core/contracts/api/automations';
import type { FieldDef } from '../../src/core/contracts/method';
import { shownField } from '../../src/core/domain/amount-fields';
import { simpleMethod_1_16_0 } from '../../src/core/methods/builtin/simple-1.16.0';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { Button } from '../../src/renderer/components/ui';
import { CardFilesPanel, type CardFilesModel } from '../../src/renderer/features/projects/CardFiles';
import { methodWords } from '../../src/renderer/features/projects/NewProjectWizard';
import { RepeatRead } from '../../src/renderer/features/projects/status-repeat/RepeatRead';

const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const nombre = (key: string, more: Partial<FieldDef> = {}): FieldDef => ({ key, label: key, type: 'number', ...more }) as FieldDef;

describe('montants désignés par la méthode', () => {
  const def = simpleMethod_1_16_0;
  const [typeKey, champ] = ['ligne_budgetaire', 'montant_prevu'];
  it('un champ du budget se montre avec la devise', () => {
    expect(shownField(def, typeKey, nombre(champ))).toMatchObject({ format: 'amount', unit: '€' });
  });
  it('une présentation choisie, un autre champ ou un texte ne changent pas', () => {
    const choisi = nombre(champ, { format: 'percent' } as Partial<FieldDef>);
    expect(shownField(def, typeKey, choisi)).toBe(choisi);
    expect(shownField(def, typeKey, nombre('autre'))).toEqual(nombre('autre'));
    expect(shownField(def, 'inconnu', nombre(champ))).toEqual(nombre(champ));
    const texte = { key: champ, label: 'x', type: 'text' } as FieldDef;
    expect(shownField(def, typeKey, texte)).toBe(texte);
  });
});

describe('explication d’une méthode, à la création d’un projet', () => {
  const entry = METHOD_LIBRARY[0]!;
  const { key, version, description } = entry.definition;
  it('méthode fournie : son idée d’abord, les droits dans le détail', () => {
    const words = methodWords({ key, version, description: description! });
    expect(entry.idea.startsWith(words.head.replace(/…$/, ''))).toBe(true);
    expect(words.rest).toContain(description);
  });
  it('méthode à soi : sa propre description', () => {
    expect(methodWords({ key: 'a.moi', version: '1.0.0', description: 'Pour nos travaux. Trois étapes.' })).toEqual({ head: 'Pour nos travaux.', rest: 'Trois étapes.' });
  });
});

describe('bouton de rangement au bord de la liste', () => {
  it('grisé et sans effet, mais il garde le focus', () => {
    const props = Button({ atEdge: true, onClick: () => undefined, children: 'Monter' }).props as Record<string, unknown>;
    expect(props).toMatchObject({ 'aria-disabled': true, 'data-edge': '' });
    expect(props.onClick).toBeUndefined();
    expect(props.disabled).toBeUndefined();
  });
});

describe('fiche en consultation', () => {
  const repeat: DueRepeatRecord = { series: 's', cardId: 'i1', viewKey: 'k', unit: 'week', every: 1, anchorDay: 1, paused: false, archivedAt: null };
  const read = (r: DueRepeatRecord[], itemId = 'i1') => renderToStaticMarkup(createElement(RepeatRead, { itemId, state: { dueRepeats: r, paused: false } }));
  it('la répétition se lit, sans commande ; rien sans répétition', () => {
    expect(plain(read([repeat]))).toMatch(/semaine/);
    expect(read([repeat])).not.toMatch(/<(button|input|select)/);
    expect(read([repeat], 'i2')).toBe('');
    expect(read([{ ...repeat, archivedAt: '2026-12-01T00:00:00.000Z' }])).toBe('');
  });
  it('sans pièce jointe : aucune invitation à en ajouter', () => {
    const model = { itemId: 'i1', list: { itemId: 'i1', files: [] }, canWrite: false, readOnlyNote: null, confirming: null, busy: false, error: null, status: '', actions: {} } as unknown as CardFilesModel;
    const text = plain(renderToStaticMarkup(createElement(CardFilesPanel, { model })));
    expect(text).toContain('Aucune pièce jointe.');
    expect(text).not.toContain('Ajoutez');
  });
});
