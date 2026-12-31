/** Finitions de la version 2 : montants d'une méthode, explication d'une méthode fournie, bord d'une liste à ranger, fiche en consultation. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { DueOccurrenceRecord, DueRepeatRecord } from '../../src/core/contracts/api/automations';
import type { RiskReviewRow } from '../../src/core/raid';
import type { FieldDef } from '../../src/core/contracts/method';
import { shownField } from '../../src/core/domain/amount-fields';
import { simpleMethod_1_16_0 } from '../../src/core/methods/builtin/simple-1.16.0';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { ToastProvider } from '../../src/renderer/components/toast';
import { Button } from '../../src/renderer/components/ui';
import { CardFilesPanel, type CardFilesModel } from '../../src/renderer/features/projects/CardFiles';
import { ChecklistPanel } from '../../src/renderer/features/projects/ChecklistPanel';
import { methodWords } from '../../src/renderer/features/projects/NewProjectWizard';
import { reviewStatusText } from '../../src/renderer/features/raid/RaidReviews';
import { RepeatRead } from '../../src/renderer/features/projects/status-repeat/RepeatRead';
import { ecran, PontEssai } from './ecran-vivant';

const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const nombre = (key: string, more: Partial<FieldDef> = {}): FieldDef => ({ key, label: key, type: 'number', ...more }) as FieldDef;

describe('montants désignés par la méthode', () => {
  const def = simpleMethod_1_16_0;
  const [typeKey, champ] = ['ligne_budgetaire', 'montant_prevu'];
  it('un champ du budget se montre avec la devise', () => {
    expect(shownField(def, typeKey, nombre(champ))).toMatchObject({ format: 'amount', unit: '€' });
  });
  it('le délai d’un risque se montre en jours', () => {
    expect(shownField(def, 'risque', nombre('delai_si_arrive'))).toMatchObject({ unit: 'j' });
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

describe('retard au choix de la personne (D-620)', () => {
  const revue = { status: 'late', days: -3, work: { count: 1, after: 0 }, calendar: 'team' } as unknown as RiskReviewRow;
  it('une revue de risque en retard suit le choix', () => {
    expect(reviewStatusText(revue, 'work')).toBe('En retard (1 jour de travail)');
    expect(reviewStatusText(revue, 'calendar')).toBe('En retard (3 jours)');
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
    let props: Record<string, unknown> = {};
    const Lu = () => {
      props = Button({ atEdge: true, onClick: () => undefined, children: 'Monter' }).props as Record<string, unknown>;
      return null;
    };
    renderToStaticMarkup(createElement(Lu));
    expect(props).toMatchObject({ 'aria-disabled': true, 'data-edge': '' });
    expect(props.onClick).toBeUndefined();
    expect(props.disabled).toBeUndefined();
  });
});

describe('fiche en consultation', () => {
  const repeat: DueRepeatRecord = { series: 's', cardId: 'i1', viewKey: 'k', unit: 'week', every: 1, anchorDay: 1, paused: false, archivedAt: null };
  const read = (r: DueRepeatRecord[], itemId = 'i1') => renderToStaticMarkup(createElement(RepeatRead, { itemId, state: { dueRepeats: r, dueOccurrences: [passee], paused: true }, notes: { repeatPaused: 'Répétition en pause.', projectPaused: 'Projet en pause.' } }));
  const passee: DueOccurrenceRecord = { id: 'o', series: 's', cardId: 'i0', nextCardId: 'i1', dueOn: '2026-12-01', undone: false } as DueOccurrenceRecord;
  it('la répétition se lit, sans commande ; rien sans répétition', () => {
    expect(plain(read([repeat]))).toMatch(/semaine.* Projet en pause\. .*\(1\)$/);
    expect(read([repeat])).not.toMatch(/<(button|input|select)/);
    expect(read([repeat], 'i2')).toBe('');
    expect(read([{ ...repeat, archivedAt: '2026-12-01T00:00:00.000Z' }])).toBe('');
  });
  it('liste à cocher : tout se lit, rien ne se change', async () => {
    const entry = { id: 'e1', itemId: 'i1', listId: 'l1', position: 1, text: 'Relire le devis', done: false, assignee: 'Léa', dueOn: '2026-12-30', converted: false, convertedItemId: null, doneAt: null, doneBy: null, updatedAt: '', updatedBy: '' };
    new PontEssai((method) => (method === 'checklist.list' ? { itemId: 'i1', lists: [{ id: 'l1', itemId: 'i1', position: 1, title: 'À faire', entries: [entry], done: 0, total: 1 }], entries: [entry], done: 0, total: 1 } : null));
    const lue = async (readOnly: boolean) => {
      const e = await ecran(createElement(ToastProvider, null, createElement(ChecklistPanel, { itemId: 'i1', projectId: 'p1', deleted: false, readOnly, today: '2026-12-26' })));
      const gestes = e.balises((b) => ['button', 'input', 'select', 'textarea'].includes(b.type) && !b.props.disabled).length;
      const texte = e.texte();
      e.quitter();
      return { gestes, texte };
    };
    const lecture = await lue(true);
    expect(lecture.texte).toContain('Relire le devis');
    expect(lecture.texte).toContain('Léa');
    expect(lecture.gestes).toBe(0);
    expect((await lue(false)).gestes).toBeGreaterThan(3);
  });
  it('sans pièce jointe : aucune invitation à en ajouter', () => {
    const model = { itemId: 'i1', list: { itemId: 'i1', files: [] }, canWrite: false, readOnlyNote: null, confirming: null, busy: false, error: null, status: '', actions: {} } as unknown as CardFilesModel;
    const text = plain(renderToStaticMarkup(createElement(CardFilesPanel, { model })));
    expect(text).toContain('Aucune pièce jointe.');
    expect(text).not.toContain('Ajoutez');
  });
});
