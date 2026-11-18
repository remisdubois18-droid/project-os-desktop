/**
 * IA-ANON, étape 3 (UC-41) — écran des marques « rempli par l'assistant » : champs remplissables, phrase d'une marque
 * (jamais une valeur), bouton « Annuler » seulement quand l'annulation est encore possible.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { FillMark } from '../../src/core/contracts/api/assistantFill';
import type { ProviderConfig } from '../../src/core/contracts/api/providers';
import { FillMarksList, fillConnections } from '../../src/renderer/features/providers/AssistantFillPanel';
import { FILL_NO_LONGER, fillableFields, fillMarkText } from '../../src/renderer/features/providers/anonymize-texts';

const mark = (over: Partial<FillMark>): FillMark => ({ id: 'm1', projectId: 'p', itemId: 'i', fieldKey: 'description', fieldLabel: 'Description', at: '2026-11-18T10:00:00.000Z', byName: 'Camille', configLabel: 'IA du poste', destination: 'ce poste (127.0.0.1:1234)', undoneAt: null, undoable: true, ...over });
const html = (marks: FillMark[]) => renderToStaticMarkup(createElement(FillMarksList, { marks, busy: false, onUndo: () => undefined, refOf: () => 'A-3' }));

describe('champs que l’assistant peut remplir', () => {
  it('textes courts et longs seulement ; ni personne, ni date, ni nombre, ni champ calculé', () => {
    const fields = [
      { key: 'resume', label: 'Résumé', type: 'text' },
      { key: 'description', label: 'Description', type: 'longtext' },
      { key: 'responsable', label: 'Responsable', type: 'person' },
      { key: 'echeance', label: 'Échéance', type: 'date' },
      { key: 'charge', label: 'Charge', type: 'number' },
      { key: 'calcule', label: 'Calculé', type: 'text', formula: { op: 'concat', args: [] } },
    ];
    expect(fillableFields(fields)).toEqual([{ key: 'resume', label: 'Résumé' }, { key: 'description', label: 'Description' }]);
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
