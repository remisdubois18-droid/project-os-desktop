/**
 * Mandat D-288, tranche x-b4 (EXT-B4, partie sans Q9) — écran du rejeu du diagnostic des pièces (page Sauvegarde) : partage
 * encore injoignable (message distinct, rien d'autre), partage rétabli (classes, liste, date de la sauvegarde du partage à
 * demander), espace sans dossier partagé ; écran « Espace restauré » : avis « même PC ». Rendu par `react-dom/server`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { DocumentsReplay, RestoreResult, RestoredDocumentsDiagnostic, SharedDocumentProblem } from '../../src/core/contracts/api/backup';
import { ToastProvider } from '../../src/renderer/components/toast';
import { formatDateTime } from '../../src/renderer/components/ui';
import { RestoredWorkspace } from '../../src/renderer/features/backup/RestoreBackupDialog';
import { DocumentsReplayCard, DocumentsReplayView, STATION_FOLDER_NOTICE, UNREACHABLE_REPLAY, diagnosticLines, requestFromText } from '../../src/renderer/features/backup/RestoreDiagnostic';

const pv: SharedDocumentProblem = { kind: 'document', project: 'École des Tilleuls', reference: 'PV-1', title: 'PV de recette', version: 2, state: 'missing' };
const plan: SharedDocumentProblem = { kind: 'document', project: 'École des Tilleuls', reference: 'PL-1', title: 'Plan de câblage', version: 3, state: 'altered' };
const base: RestoredDocumentsDiagnostic = { restored: 0, present: 14, problems: 2, missing: 1, altered: 1, unverified: 0, list: [plan, pv], total: 2 };
const AT = '2026-12-04T13:05:00.000Z';
const render = (r: DocumentsReplay) => renderToStaticMarkup(createElement(DocumentsReplayView, { result: r }));
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('x-b4 — rejeu du diagnostic des pièces', () => {
  it('partage encore injoignable : le message distinct, rien d’autre', () => {
    const t = text(render({ folder: 'unreachable', checkedAt: '2026-12-10T09:00:00.000Z', documents: null }));
    expect(t).toContain(UNREACHABLE_REPLAY);
    expect(t).not.toMatch(/pièces? présentes?|manquantes|Demandez|sauvegarde du partage/);
  });

  it('partage rétabli : classes, liste et date de la sauvegarde du partage à demander', () => {
    const t = text(render({ folder: 'reachable', checkedAt: '2026-12-10T09:00:00.000Z', documents: { ...base, requestFrom: AT } }));
    expect(t).toContain('14 pièces présentes dans le dossier partagé');
    expect(t).toContain('2 pièces manquantes ou différentes');
    expect(t).toContain('École des Tilleuls — PV de recette (PV-1), version 2 : introuvable');
    expect(t).toContain(requestFromText(AT));
    expect(requestFromText(AT)).toContain(formatDateTime(AT));
    expect(requestFromText(AT)).toMatch(/^Demandez à votre service informatique une restauration du dossier partagé depuis une sauvegarde faite après le /);
    // Condition nécessaire, pas suffisante : l'écran ne promet pas qu'une sauvegarde plus récente suffit.
    expect(requestFromText(AT)).toContain('c’est la date de création de la plus récente de ces pièces, arrondie à la minute suivante');
    expect(requestFromText(AT)).toContain('Une sauvegarde plus ancienne ne peut pas toutes les contenir.');
    expect(t).not.toContain('restaurées depuis la sauvegarde');
    expect(t).toContain('Résultat du diagnostic');
    // Minute arrondie au-dessus : une sauvegarde faite dans la même minute pourrait manquer la pièce.
    expect(requestFromText('2026-12-04T13:05:20.000Z')).toContain(formatDateTime('2026-12-04T13:06:00.000Z'));
    expect(t).not.toContain('(s)');
  });

  it('tout est présent : ni liste ni date', () => {
    const t = text(render({ folder: 'reachable', checkedAt: '2026-12-10T09:00:00.000Z', documents: { ...base, present: 16, problems: 0, missing: 0, altered: 0, list: [], total: 0 } }));
    expect(t).toContain('16 pièces présentes dans le dossier partagé');
    expect(t).toContain('0 pièce manquante ou différente');
    expect(t).not.toContain('Demandez à votre service informatique');
  });

  it('espace sans dossier partagé : les pièces sont dans l’espace', () => {
    const t = text(render({ folder: 'none', checkedAt: '2026-12-10T09:00:00.000Z', documents: { ...base, restored: 1, present: 0, problems: 0, missing: 0, altered: 0, list: [], total: 0 } }));
    expect(t).toContain('1 pièce rangée dans l’Espace de travail');
    expect(t).toMatch(/ne range pas ses documents dans un dossier partagé/);
  });

  it('lignes du rejeu : « rangées dans l’espace » au lieu de « restaurées depuis la sauvegarde »', () => {
    expect(diagnosticLines({ ...base, restored: 3 }, { replay: true })[0]).toBe('3 pièces rangées dans l’Espace de travail');
    expect(diagnosticLines({ ...base, restored: 3 })[0]).toBe('3 pièces restaurées depuis la sauvegarde');
  });

  it('la carte de la page Sauvegarde porte le geste', () => {
    const t = text(renderToStaticMarkup(createElement(ToastProvider, null, createElement(DocumentsReplayCard, { busy: false }))));
    expect(t).toContain('Rejouer le diagnostic des pièces');
  });
});

describe('x-b4 — écran « Espace restauré », même PC', () => {
  const done: RestoreResult = {
    directory: 'C:\\Espaces\\Interventions réseau',
    workspace: { id: 'w1', name: 'Interventions réseau' },
    summary: { projects: 1, items: 2, files: 3, events: 4 } as unknown as RestoreResult['summary'],
    copiedFrom: null,
    documents: { restored: 2, present: 0, problems: 0, missing: 0, altered: 0, unverified: 0, list: [], total: 0, stationFolder: true },
  };
  it('le dit quand ce poste a déjà réglé un dossier partagé pour cet espace', () => {
    expect(text(renderToStaticMarkup(createElement(RestoredWorkspace, { done })))).toContain(STATION_FOLDER_NOTICE);
  });
  it('ne le dit pas sinon', () => {
    const other = { ...done, documents: { ...done.documents!, stationFolder: undefined } };
    expect(text(renderToStaticMarkup(createElement(RestoredWorkspace, { done: other })))).not.toContain(STATION_FOLDER_NOTICE);
  });
});
