/**
 * Motif d'une reprise : les trois écrans qui le demandent annoncent la longueur que la règle accepte (`RELAY_LIMITS`). Ils disaient « 2 à
 * 500 caractères » ; un motif de deux lettres était ensuite refusé par « de 3 à 500 caractères ».
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ProjectFileInspection } from '../../src/core/contracts/api/projectfile';
import { MOTIVE_LENGTH, RELAY_LIMITS } from '../../src/core/contracts/project-relay';
import { judgeMotive } from '../../src/core/domain/project-relay';
import * as OPEN from '../../src/renderer/features/projectfolder/open-texts';
import { MotiveDialog } from '../../src/renderer/features/sharing/MotiveDialog';
import { takeView } from '../../src/renderer/features/sharing/relay-messages';

describe('longueur du motif : la même à l’écran et dans la règle', () => {
  it('la règle : 3 caractères passent, 2 non', () => {
    expect(MOTIVE_LENGTH).toBe('3 à 500 caractères');
    expect(judgeMotive('a'.repeat(RELAY_LIMITS.motiveMin)).ok).toBe(true);
    expect(judgeMotive('a'.repeat(RELAY_LIMITS.motiveMin - 1))).toEqual({ ok: false, reason: 'motive_invalid' });
  });

  it('« Reprendre la main », « Reprendre » un fichier, « Ouvrir le projet d’un dossier »', () => {
    const relay = { mode: 'create', offer: null, update: null, alreadyTaken: false, motiveRequired: true } as unknown as ProjectFileInspection['relay'];
    const dialog = renderToStaticMarkup(createElement(MotiveDialog, { mode: { kind: 'motive', projectName: 'École' }, busy: false, error: null, onCancel: () => undefined, onConfirm: () => undefined }));
    for (const text of [dialog, takeView({ relay } as unknown as ProjectFileInspection).motive.label, OPEN.MOTIVE_HINT]) {
      expect(text.toLowerCase()).toContain(MOTIVE_LENGTH);
      expect(text).not.toMatch(/\b2 à 500/);
    }
  });

  it('« Ouvrir le projet d’un dossier » : le bouton attend la longueur acceptée', () => {
    expect(OPEN.motiveLongEnough(' ab ')).toBe(false);
    expect(OPEN.motiveLongEnough('abc')).toBe(true);
    expect(OPEN.motiveLongEnough('👍👍')).toBe(false);
  });
});
