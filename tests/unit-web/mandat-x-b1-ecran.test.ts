/**
 * Mandat D-288, tranche x-b1 (EXT-B1) — écran « Espace restauré » : les trois lignes du diagnostic, la liste des pièces
 * manquantes ou différentes (nom accessible, lisible au clavier), « … et N autres » au-delà de 50, l'état « non vérifiée »,
 * les pluriels, et l'écran d'avant quand le résultat ne porte pas le diagnostic. Rendu par `react-dom/server`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { RestoreResult, RestoredDocumentsDiagnostic, SharedDocumentProblem } from '../../src/core/contracts/api/backup';
import { RestoredWorkspace } from '../../src/renderer/features/backup/RestoreBackupDialog';
import { MISSING_ADVICE, RestoreDiagnostic, UNVERIFIED_ADVICE, diagnosticAdvice, diagnosticLines, problemLine } from '../../src/renderer/features/backup/RestoreDiagnostic';

const pv: SharedDocumentProblem = { kind: 'document', project: 'École des Tilleuls', reference: 'PV-1', title: 'PV de recette', version: 2, state: 'missing' };
const plan: SharedDocumentProblem = { kind: 'document', project: 'École des Tilleuls', reference: 'PL-1', title: 'Plan de câblage', version: 3, state: 'altered' };
const cr: SharedDocumentProblem = { kind: 'document', project: 'Groupe scolaire des Arbres', reference: 'CR-1', title: 'Compte rendu', version: 1, state: 'unverified' };
const claire: RestoredDocumentsDiagnostic = { restored: 9, present: 14, problems: 2, missing: 1, altered: 1, unverified: 0, list: [plan, pv], total: 2 };
const render = (d: RestoredDocumentsDiagnostic) => renderToStaticMarkup(createElement(RestoreDiagnostic, { diagnostic: d }));
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('x-b1 — écran « Espace restauré »', () => {
  it('dit les trois classes puis nomme les pièces manquantes ou différentes', () => {
    const html = render(claire);
    const t = text(html);
    expect(t).toContain('9 pièces restaurées depuis la sauvegarde');
    expect(t).toContain('14 pièces présentes dans le dossier partagé');
    expect(t).toContain('2 pièces manquantes ou différentes');
    expect(t).toContain('École des Tilleuls — PV de recette (PV-1), version 2 : introuvable');
    expect(t).toContain('École des Tilleuls — Plan de câblage (PL-1), version 3 : autre contenu que la version enregistrée');
    expect(t).toMatch(/responsable du dossier partagé/);
    expect(t).toMatch(/Project OS dira qu’elle est introuvable/);
    expect(t).not.toContain('(s)');
    expect(t).not.toContain('ProjectOS');
    expect(t).not.toContain('… et');
  });

  it('la liste a un nom accessible et se lit au clavier', () => {
    const html = render(claire);
    expect(html).toMatch(/<ul[^>]*aria-label="Pièces manquantes ou différentes"[^>]*tabindex="0"/);
  });

  it('au-delà de 50 lignes : « … et N autres »', () => {
    const list = Array.from({ length: 50 }, (_, i) => ({ ...pv, version: i + 1 }));
    expect(text(render({ ...claire, problems: 63, missing: 63, altered: 0, list, total: 63 }))).toContain('… et 13 autres');
    expect(text(render({ ...claire, problems: 51, missing: 51, altered: 0, list, total: 51 }))).toContain('… et 1 autre');
  });

  it('restes d’une restauration interrompue non retirés (D-1282) : dossiers nommés, à supprimer ; aucun : rien n’est dit', () => {
    const done: RestoreResult = { directory: '/neuf', workspace: { id: 'x', name: 'Atelier' }, summary: { projects: 0, items: 0, links: 0, events: 0, attachments: 0, documents: 0, databaseBytes: 0, filesBytes: 0 } as never, copiedFrom: null };
    const shown = (d: RestoreResult) => text(renderToStaticMarkup(createElement(RestoredWorkspace, { done: d })));
    expect(shown({ ...done, leftovers: ['/a/.neuf.restauration-AbCdEf'] })).toMatch(/copie de vos données\. Si aucune restauration n’est en cours, supprimez-le : \/a\/\.neuf\.restauration-AbCdEf/);
    expect(shown({ ...done, leftovers: ['/a/.neuf.restauration-AbCdEf', '/a/.b.restauration-GhIjKl'] })).toContain('supprimez-les :');
    expect(shown(done)).not.toContain('préparation');
  });

  it('l’état « non vérifiée » est dit', () => {
    expect(problemLine(cr)).toBe('Groupe scolaire des Arbres — Compte rendu (CR-1), version 1 : non vérifiée, lecture impossible');
    expect(problemLine({ kind: 'template', project: null, reference: null, title: 'Modèle de PV', version: 1, state: 'missing' })).toBe('Modèle « Modèle de PV », version 1 : introuvable');
  });

  it('conduite juste : non vérifiées, rétablir l’accès ; manquantes ou autre contenu, demander la restauration ; les deux, les deux phrases', () => {
    const z = { restored: 0, present: 0, problems: 0, missing: 0, altered: 0, unverified: 0, list: [], total: 0 };
    expect(diagnosticAdvice({ ...z, problems: 14, unverified: 14, list: [cr], total: 14 })).toEqual([UNVERIFIED_ADVICE]);
    expect(diagnosticAdvice({ ...z, problems: 1, altered: 1, list: [plan], total: 1 })).toEqual([MISSING_ADVICE]);
    expect(diagnosticAdvice({ ...z, problems: 2, missing: 1, unverified: 1, list: [pv, cr], total: 2 })).toEqual([UNVERIFIED_ADVICE, MISSING_ADVICE]);
    expect(UNVERIFIED_ADVICE).toBe('Rétablissez l’accès au dossier partagé : les pièces non vérifiées n’ont pas pu être lues.');
    // Même PC, lecteur déconnecté : l'écran ne demande pas de restaurer des pièces probablement intactes.
    const html = text(render({ ...z, present: 0, problems: 1, unverified: 1, list: [cr], total: 1 }));
    expect(html).toContain('Rétablissez l’accès au dossier partagé');
    expect(html).not.toContain('Demandez au responsable');
  });

  it('pluriels : une pièce, zéro pièce', () => {
    expect(diagnosticLines({ restored: 1, present: 1, problems: 1, missing: 1, altered: 0, unverified: 0, list: [pv], total: 1 })).toEqual([
      '1 pièce restaurée depuis la sauvegarde',
      '1 pièce présente dans le dossier partagé',
      '1 pièce manquante ou différente',
    ]);
    expect(diagnosticLines({ restored: 0, present: 3, problems: 0, missing: 0, altered: 0, unverified: 0, list: [], total: 0 })).toEqual([
      '0 pièce restaurée depuis la sauvegarde',
      '3 pièces présentes dans le dossier partagé',
      '0 pièce manquante ou différente',
    ]);
  });

  it('sans pièce dans le dossier partagé : la seule ligne de la sauvegarde, sans liste', () => {
    const html = render({ restored: 4, present: 0, problems: 0, missing: 0, altered: 0, unverified: 0, list: [], total: 0 });
    expect(text(html)).toContain('4 pièces restaurées depuis la sauvegarde');
    expect(html).not.toContain('dossier partagé');
    expect(html).not.toContain('aria-label="Pièces manquantes ou différentes"');
  });
});

describe('x-b1 — résultat sans le diagnostic : écran d’avant', () => {
  const base: RestoreResult = {
    directory: '/postes/neuf/Interventions réseau (restauré)',
    workspace: { id: 'ws-1', name: 'Interventions réseau' },
    summary: { projects: 2, items: 40, events: 120, files: 9 } as RestoreResult['summary'],
    copiedFrom: null,
  };
  const screen = (done: RestoreResult) => renderToStaticMarkup(createElement(RestoredWorkspace, { done }));

  it('sans le champ : aucun diagnostic, le résumé d’avant seul', () => {
    const html = screen(base);
    expect(html).toContain('a été restauré à l’identique');
    expect(html).not.toContain('restore-diagnostic');
    expect(html).not.toContain('pièce');
  });

  it('avec le champ : le résumé puis le diagnostic', () => {
    const html = screen({ ...base, documents: claire });
    expect(html.indexOf('a été restauré à l’identique')).toBeLessThan(html.indexOf('data-testid="restore-diagnostic"'));
    expect(text(html)).toContain('2 pièces manquantes ou différentes');
  });
});
