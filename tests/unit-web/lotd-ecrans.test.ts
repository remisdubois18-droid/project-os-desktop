/**
 * Lot D, retouches d'écrans (D-423) : essais unitaires. Les mesures à l'écran (UI-N03, UI-N05, ACC-N06, ACC-N07) sont dans
 * `tests/e2e/lotd-ecrans-mesures.spec.ts` ; le vocabulaire d'un poste seul (DOC-N03) dans `vocabulaire-poste-seul.test.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Item, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { findType } from '../../src/core/domain/method-model';
import { phasesMethod } from '../../src/core/methods/builtin/phases';
import { SAMPLE_OPTIONS_NOTE, fieldHint, hasSampleOptions } from '../../src/core/domain/sample-options';
import { qualityOverview } from '../../src/core/quality/campaigns';
import { resolveQualityConfig } from '../../src/core/quality/config';
import { TOASTS_GAP, toastFitsAbove, toastsBottomAbove, toastsWidthBeside } from '../../src/renderer/components/toast';
import { checksSentence } from '../../src/renderer/features/backup/common';
import { RecetteView } from '../../src/renderer/features/quality/RecetteTab';
import { item } from '../fixtures/bao14/items';
import { methodeRecette } from '../fixtures/bao14/methode';

describe('UI-N03 — notifications au-dessus du pied de la fenêtre ouverte', () => {
  const vue = { width: 1366, height: 768 };
  it('sans fenêtre ouverte : position par défaut (bas à droite)', () => {
    expect(toastsBottomAbove(null, vue, 400)).toBeNull();
  });
  it('pied dans la colonne des notifications : la zone se pose juste au-dessus du pied', () => {
    const pied = { top: 650, bottom: 720, left: 213, right: 1153 };
    const bas = toastsBottomAbove(pied, vue, 400)!;
    expect(bas).toBe(768 - 650 + 8);
    // Le bas de la zone des notifications est au-dessus du haut du pied.
    expect(vue.height - bas).toBeLessThan(pied.top);
  });
  it('pied hors de la colonne (fenêtre étroite sur grand écran) : rien ne bouge', () => {
    expect(toastsBottomAbove({ top: 650, bottom: 720, left: 680, right: 1240 }, { width: 1920, height: 1080 }, 400)).toBeNull();
  });
  it('jamais plus bas que la marge habituelle', () => {
    expect(toastsBottomAbove({ top: 760, bottom: 800, left: 0, right: 1366 }, vue, 400)).toBeNull();
    expect(toastsBottomAbove({ top: 750, bottom: 768, left: 0, right: 1366 }, vue, 400)).toBeGreaterThanOrEqual(TOASTS_GAP);
  });
  it('NOV-20 : la place à droite de la fenêtre suffit → la notification s’y tient, hors des champs', () => {
    expect(toastsWidthBeside(1090, 1366)).toBe(1366 - 1090 - 2 * TOASTS_GAP);
    expect(toastsWidthBeside(1200, 1366)).toBeNull(); // place trop étroite : au-dessus du pied
    expect(toastsWidthBeside(null, 1366)).toBeNull(); // aucune fenêtre ouverte
  });
  it('UXE-19 : sans place à droite, une annonce courte se pose au-dessus de la fenêtre, jamais sur ses boutons', () => {
    const court = { tone: 'success' as const, title: 'A-7 ajouté dans « Paie 2027 ».', actions: [{ label: 'Ouvrir', run: () => undefined as never }] };
    expect(toastFitsAbove([court], 48)).toBe(true);
    expect(toastFitsAbove([court], 12)).toBe(false); // petite fenêtre : rien au-dessus
    expect(toastFitsAbove([court], null)).toBe(false);
    expect(toastFitsAbove([court, court], 48)).toBe(false);
    expect(toastFitsAbove([{ ...court, tone: 'error' }], 48)).toBe(false);
    expect(toastFitsAbove([{ ...court, title: 'x'.repeat(90) }], 48)).toBe(false);
  });
});

describe('FUN-N25 — valeurs d’exemple et date de fin des campagnes', () => {
  it('« Procédure 1, 2, 3 » de la méthode par phases : reconnues comme valeurs d’exemple, avec l’indication du Studio', () => {
    const marche = findType(phasesMethod as MethodDefinition, 'marche')!;
    const procedure = marche.fields.find((f) => f.key === 'procedure')!;
    expect(hasSampleOptions(procedure)).toBe(true);
    expect(fieldHint(procedure)).toBe(`${procedure.description} ${SAMPLE_OPTIONS_NOTE}`);
  });
  it('une option renommée, ou une liste ordinaire : aucune indication', () => {
    const renommee = { type: 'enum' as const, label: 'Procédure', options: [{ key: 'procedure_1', label: 'Appel d’offres ouvert' }, { key: 'procedure_2', label: 'Procédure 2' }] };
    expect(hasSampleOptions(renommee)).toBe(false);
    const priorite = { type: 'enum' as const, label: 'Priorité', description: 'Urgence.', options: [{ key: 'haute', label: 'Haute' }, { key: 'basse', label: 'Basse' }] };
    expect(hasSampleOptions(priorite)).toBe(false);
    expect(fieldHint(priorite)).toBe('Urgence.');
    expect(hasSampleOptions({ type: 'text', label: 'Procédure', options: [] })).toBe(false);
  });
  it('la fin d’une campagne de recette est écrite JJ/MM/AAAA, jamais AAAA-MM-JJ', () => {
    const def = methodeRecette();
    const config = resolveQualityConfig(def).config!;
    const items: Item[] = [item('t1', 'cas_test', 'a_executer'), item('c1', 'campagne', 'en_cours', { fin: '2027-05-14' }, { ref: 'CP-1' })];
    const ctx = { openItem: () => undefined, items, project: { id: 'p1', status: 'active' } as Project };
    const html = renderToStaticMarkup(createElement(RecetteView, { ctx, def, config, overview: qualityOverview(def, config, items), decisions: [], prepare: null } as never));
    expect(html).toContain('14/05/2027');
    expect(html).not.toContain('2027-05-14');
  });
});

describe('UX-N09 — vérification d’une sauvegarde : une phrase d’usage, le détail derrière « Détails »', () => {
  it('phrase au pluriel et au singulier', () => {
    expect(checksSentence(6)).toBe('Fichier vérifié : 6 contrôles réussis, la sauvegarde peut être restaurée.');
    expect(checksSentence(1)).toBe('Fichier vérifié : 1 contrôle réussi, la sauvegarde peut être restaurée.');
  });
});
