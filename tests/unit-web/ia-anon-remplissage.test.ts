/**
 * IA-ANON, étape 3 (UC-41) — écran des marques « rempli par l'assistant » : champs remplissables, phrase d'une marque
 * (jamais une valeur), bouton « Annuler » seulement quand l'annulation est encore possible.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { FillMark } from '../../src/core/contracts/api/assistantFill';
import type { ProviderConfig } from '../../src/core/contracts/api/providers';
import { FieldFillMarkView, FillMarksList, FillSendButton, fieldMarkOf, fillConnections } from '../../src/renderer/features/providers/AssistantFillPanel';
import { FILL_FIELD_MARK, FILL_NO_LONGER, FILL_UNSAVED_BLOCK, fillableFields, fillMarkText } from '../../src/renderer/features/providers/anonymize-texts';

const mark = (over: Partial<FillMark>): FillMark => ({ id: 'm1', projectId: 'p', itemId: 'i', fieldKey: 'description', fieldLabel: 'Description', at: '2026-11-18T10:00:00.000Z', byName: 'Camille', configLabel: 'IA du poste', destination: 'ce poste (127.0.0.1:1234)', undoneAt: null, undoable: true, ...over });
const html = (marks: FillMark[]) => renderToStaticMarkup(createElement(FillMarksList, { marks, busy: false, onUndo: () => undefined, refOf: () => 'A-3' }));

describe('champs que l’assistant peut remplir', () => {
  it('tous les champs non calculés, « personne » compris (décision du 2026-11-18) ; ni champ calculé, ni référence', () => {
    const fields = [
      { key: 'resume', label: 'Résumé', type: 'text' },
      { key: 'description', label: 'Description', type: 'longtext' },
      { key: 'responsable', label: 'Responsable', type: 'person' },
      { key: 'echeance', label: 'Échéance', type: 'date' },
      { key: 'charge', label: 'Charge', type: 'number' },
      { key: 'calcule', label: 'Calculé', type: 'text', formula: { op: 'concat', args: [] } },
      { key: 'lien', label: 'Lien', type: 'reference' },
    ];
    expect(fillableFields(fields).map((f) => f.key)).toEqual(['resume', 'description', 'responsable', 'echeance', 'charge']);
  });

  it('connexions proposées : activées, d’assistant, accordées à l’assistant Projet', () => {
    const cfg = (id: string, over: Partial<ProviderConfig>) => ({ id, enabled: true, capability: 'assistant', consent: { by: 'A', at: 'x', destination: 'd', dataSent: [], assistants: ['project'], kinds: [] }, ...over }) as unknown as ProviderConfig;
    const list = [cfg('ok', {}), cfg('arret', { enabled: false }), cfg('actions', { consent: { by: 'A', at: 'x', destination: 'd', dataSent: [], assistants: ['meeting-actions'], kinds: [] } as never }), cfg('stt', { capability: 'transcription' as never })];
    expect(fillConnections(list).map((c) => c.id)).toEqual(['ok']);
  });
});

describe('marques', () => {
  it('la phrase nomme le champ, la connexion, la destination et la personne ; jamais une valeur', () => {
    expect(fillMarkText(mark({}), 'A-3')).toBe('A-3 — « Description » : rempli par l’assistant (IA du poste, ce poste (127.0.0.1:1234)), à la demande de Camille');
  });

  it('annulable : bouton « Annuler » nommé par son champ', () => {
    const markup = html([mark({})]);
    expect(markup).toContain('data-fill-state="annulable"');
    expect(markup).toContain('Annuler le remplissage du champ « Description »');
  });

  it('champ modifié depuis : pas de bouton, et l’écran dit que rien ne sera écrasé', () => {
    const markup = html([mark({ undoable: false })]);
    expect(markup).toContain('data-fill-state="modifie"');
    expect(markup).not.toContain('<button');
    expect(markup).toContain(FILL_NO_LONGER);
  });

  it('déjà annulé : pas de bouton, la date est dite', () => {
    const markup = html([mark({ undoneAt: '2026-11-18T11:00:00.000Z', undoable: false })]);
    expect(markup).toContain('data-fill-state="annule"');
    expect(markup).not.toContain('<button');
    expect(markup).toContain('Annulé le');
  });
});

describe('relance 1 (I6) — la marque à côté du champ', () => {
  const view = (m: FillMark | null) => renderToStaticMarkup(createElement(FieldFillMarkView, { mark: m, fieldKey: 'responsable', busy: false, dirty: false, onUndo: () => undefined }));

  it('le champ qui porte encore la valeur écrite par l’assistant est marqué, avec « Annuler » nommé par son champ', () => {
    const markup = view(mark({ fieldKey: 'responsable', fieldLabel: 'Responsable' }));
    expect(markup).toContain('data-field-fill-mark="responsable"');
    expect(markup).toContain(FILL_FIELD_MARK);
    expect(markup).toContain('IA du poste');
    expect(markup).toContain('Annuler le remplissage du champ « Responsable »');
    expect(markup).not.toContain('Camille Durand');
  });

  it('aucune marque à côté d’un champ jamais rempli, annulé, ou modifié depuis', () => {
    expect(view(null)).toBe('');
    const marks = [mark({ id: 'a', fieldKey: 'responsable', undoneAt: '2026-11-18T11:00:00.000Z', undoable: false }), mark({ id: 'b', fieldKey: 'description', undoable: false }), mark({ id: 'c', fieldKey: 'charge' })];
    expect(fieldMarkOf(marks, 'responsable')).toBeNull();
    expect(fieldMarkOf(marks, 'description')).toBeNull();
    expect(fieldMarkOf(marks, 'charge')?.id).toBe('c');
    expect(fieldMarkOf(marks, 'echeance')).toBeNull();
  });

  it('fiche avec des modifications non enregistrées : « Annuler » à côté du champ est désactivé', () => {
    const markup = renderToStaticMarkup(createElement(FieldFillMarkView, { mark: mark({}), fieldKey: 'description', busy: false, dirty: true, onUndo: () => undefined }));
    expect(markup).toContain('disabled');
  });
});

describe('relance 1 (I6) — remplissage bloqué tant que la fiche a des modifications non enregistrées', () => {
  const button = (dirty: boolean) => renderToStaticMarkup(createElement(FillSendButton, { dirty, disabled: false, onClick: () => undefined, children: 'Voir ce qui serait envoyé' }));

  it('modifications non enregistrées : bouton désactivé et message clair', () => {
    const markup = button(true);
    expect(markup).toContain('disabled');
    expect(markup).toContain('data-fill-unsaved');
    expect(markup).toContain(FILL_UNSAVED_BLOCK);
    expect(FILL_UNSAVED_BLOCK).toContain('modifications non enregistrées');
    expect(FILL_UNSAVED_BLOCK).toContain('Enregistrez');
  });

  it('fiche enregistrée : bouton actif, aucun message', () => {
    const markup = button(false);
    expect(markup).not.toContain('disabled');
    expect(markup).not.toContain('data-fill-unsaved');
  });
});
