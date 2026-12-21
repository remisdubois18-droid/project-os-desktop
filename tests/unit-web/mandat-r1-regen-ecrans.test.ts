/**
 * Mandat D-288, tranche r1-regen (RD-3g, UC-32) — écrans, rendu statique (SSR) : bouton « Régénérer à partir de la réunion »
 * grisé avec « Enregistrez d'abord vos corrections » quand des corrections ne sont pas enregistrées ; phrase de confirmation
 * selon la base gardée ; fenêtre de conflit (deux textes côte à côte, trois choix, « Retirer » pour une section que la
 * réunion ne produit plus, aucun choix par défaut, « Appliquer » grisé) ; phrase d'état ; `DraftEditor` branché.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { MeetingDetail, MinutesDraft } from '../../src/core/contracts/api/meetings';
import type { Item } from '../../src/core/contracts/entities';
import { ToastProvider } from '../../src/renderer/components/toast';
import { MinutesPanel, recoveredBodies } from '../../src/renderer/features/meetings/MinutesPanel';
import panelSource from '../../src/renderer/features/meetings/MinutesPanel.tsx?raw';
import {
  MinutesRegenerateButton,
  MinutesRegenerateConflicts,
  regenerateConfirmText,
  regenerationSummary,
} from '../../src/renderer/features/meetings/MinutesRegenerateConflicts';

(globalThis as unknown as { window: object }).window = {};

const noop = () => undefined;
const button = (props: { unsaved: boolean; hasBase: boolean; confirming: boolean }) =>
  renderToStaticMarkup(createElement(MinutesRegenerateButton, { ...props, busy: false, onAsk: noop, onConfirm: noop, onCancel: noop }));

describe('bouton « Régénérer à partir de la réunion »', () => {
  it('corrections non enregistrées : grisé, avec « Enregistrez d’abord vos corrections »', () => {
    const html = button({ unsaved: true, hasBase: true, confirming: false });
    expect(/<button[^>]*disabled=""[^>]*>Régénérer à partir de la réunion/.test(html)).toBe(true);
    expect(html).toContain('Enregistrez d’abord vos corrections');
    expect(html).toContain('aria-describedby="r1-regen-unsaved"');
  });

  it('tout est enregistré : actif, sans la mention', () => {
    const html = button({ unsaved: false, hasBase: true, confirming: false });
    expect(/<button(?![^>]*disabled)[^>]*>Régénérer à partir de la réunion/.test(html)).toBe(true);
    expect(html).not.toContain('Enregistrez d’abord');
  });

  it('confirmation selon la base : gardée → corrections gardées quand c’est possible ; brouillon ancien → texte d’avant', () => {
    const withBase = button({ unsaved: false, hasBase: true, confirming: true });
    expect(withBase).toContain('Vos corrections enregistrées seront gardées quand c’est possible. En cas de doute, Project OS vous demandera.');
    expect(withBase).not.toContain('seront remplacées');
    const old = button({ unsaved: false, hasBase: false, confirming: true });
    expect(old).toContain('Les corrections faites dans le brouillon seront remplacées.');
    expect(regenerateConfirmText(false)).toBe('Les corrections faites dans le brouillon seront remplacées.');
  });
});

describe('fenêtre de conflit', () => {
  const html = renderToStaticMarkup(
    createElement(MinutesRegenerateConflicts, {
      conflicts: [
        { key: 'faits', title: 'Faits et échanges', mine: 'Déploiement jeudi', theirs: 'Déploiement mardi', base: 'Déploiement lundi' },
        { key: 'ecarte', title: 'Propositions écartées', mine: 'Proposition X écartée', theirs: null, base: '—' },
      ],
      busy: false,
      onApply: noop,
      onCancel: noop,
    }),
  );

  it('une ligne par section, les deux textes côte à côte', () => {
    expect(html).toContain('role="dialog"');
    expect(html).toContain('<legend>Faits et échanges</legend>');
    expect(html).toContain('<pre data-side="mine">Déploiement jeudi</pre>');
    expect(html).toContain('<pre data-side="theirs">Déploiement mardi</pre>');
    expect(html).toContain('2 sections ont changé');
  });

  it('trois choix ; « Retirer la section » quand la réunion ne la produit plus', () => {
    const faits = html.slice(html.indexOf('data-conflict="faits"'), html.indexOf('data-conflict="ecarte"'));
    expect(faits).toContain('Garder ma correction');
    expect(faits).toContain('Prendre le nouveau texte');
    expect(faits).toContain('Écrire le texte');
    expect(faits).not.toContain('Retirer');
    const ecarte = html.slice(html.indexOf('data-conflict="ecarte"'));
    expect(ecarte).toContain('La réunion ne produit plus cette section.');
    expect(ecarte).toContain('Retirer la section');
    expect(ecarte).not.toContain('Prendre le nouveau texte');
  });

  it('aucun choix par défaut : « Appliquer » grisé ; « Annuler » présent', () => {
    expect(html).not.toContain('checked=""');
    expect(/<button[^>]*disabled=""[^>]*data-regenerate-apply[^>]*>Appliquer/.test(html) || /<button[^>]*data-regenerate-apply[^>]*disabled=""[^>]*>Appliquer/.test(html)).toBe(true);
    expect(html).toContain('>Annuler</button>');
  });
});

function renderDraft(): string {
    const meeting = { id: 'm1', projectId: 'p1', typeKey: 'reunion', ref: 'R-1', title: 'Comité', state: 'tenue', fields: {}, rev: 1 } as unknown as Item;
    const draft: MinutesDraft = {
      meetingId: 'm1', meetingType: 'generique', sections: [{ key: 'faits', kind: 'facts', title: 'Faits et échanges', body: 'Déploiement jeudi' }],
      generatedAt: '2026-12-09T09:00:00Z', updatedAt: '2026-12-09T09:00:00Z', updatedBy: 'Claire', rev: 2, regenerationBase: true,
    };
    const detail = {
      meeting, meetingType: { key: 'generique', label: 'Réunion', sections: [] }, date: '2026-12-08', category: 'done', generalNotes: '',
      editable: { agenda: true, content: true }, agenda: [], participants: [], attachments: [], proposals: [], produced: [], minutesDraft: draft, minutesVersions: [],
    } as unknown as MeetingDetail;
    return renderToStaticMarkup(createElement(ToastProvider, null, createElement(MinutesPanel, { detail })));
}

describe('phrase d’état et `DraftEditor`', () => {
  it('phrase d’état : « 1 correction gardée, 1 section reprise de la réunion. »', () => {
    expect(regenerationSummary({ kept: [], merged: ['faits'], taken: ['participants'], added: [], removed: [] })).toBe('1 correction gardée, 1 section reprise de la réunion.');
    expect(regenerationSummary({ kept: ['a', 'b'], merged: [], taken: [], added: ['c'], removed: ['d'] })).toBe('2 corrections gardées, 1 section reprise de la réunion, 1 section retirée.');
    expect(regenerationSummary({ kept: [], merged: [], taken: [], added: [], removed: [] })).not.toContain('(s)');
  });

  it('corrections retrouvées (bandeau) non rétablies : « Régénérer » grisé avec la même raison (relance 1)', async () => {
    // SAP-01 (audit du 21/12/2026) : la copie de secours est lue dans la base chiffrée de l'espace après l'affichage (le rendu
    // statique ne la voit pas) ; la lecture rend les sections utiles, et la règle du bouton reste celle de la relance 1.
    const w = (globalThis as unknown as { window: Record<string, unknown> }).window;
    const calls: string[] = [];
    w.projectOs = {
      invoke: async (method: string) => {
        calls.push(method);
        return { ok: true, data: method === 'meetings.recovery' ? { value: JSON.stringify({ faits: 'Déploiement vendredi', autre: 'x' }), at: '2026-12-09T09:30:00Z' } : null };
      },
      on: () => () => undefined,
    };
    try {
      const draft = { sections: [{ key: 'faits', kind: 'facts', title: 'Faits et échanges', body: 'Déploiement jeudi' }] } as unknown as MinutesDraft;
      expect(await recoveredBodies('minutes:m1', draft)).toEqual({ copy: { value: JSON.stringify({ faits: 'Déploiement vendredi', autre: 'x' }), at: '2026-12-09T09:30:00Z' }, bodies: { faits: 'Déploiement vendredi' } });
      expect(calls).toEqual(['meetings.recovery']);
      expect(panelSource).toContain('const unsavedForRegen = changed.length > 0 || (recovered !== null && editable);');
      expect(panelSource).toContain('unsaved={unsavedForRegen}');
    } finally {
      delete w.projectOs;
    }
  });

  it('le brouillon affiche le bouton branché (actif sans correction en cours)', () => {
    const html = renderDraft();
    expect(html).toContain('data-regenerate=""');
    expect(html).not.toContain('Enregistrez d’abord vos corrections');
  });
});
