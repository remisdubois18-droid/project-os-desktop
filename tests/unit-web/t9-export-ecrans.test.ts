/**
 * T9c — rendu statique du panneau d'export et de la section de la page Partage (accessibilité vérifiée au rendu statique ; lecteur d'écran non essayé) :
 * l'avertissement « en clair » est AVANT le bouton dans l'ordre du document ; la section d'un espace d'équipe ne propose aucun bouton ; un balayage
 * statique prouve que le panneau n'appelle `projectfile.build` qu'après le choix de l'emplacement, avec `plain: true`, et qu'il n'ouvre aucun programme.
 * Le droit (`projectfile.build`) et le prêt sont lus sans trace : essayés sur l'API (`t9-export-api`) et dans l'e2e.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ExportProjectSection } from '../../src/renderer/components/ExportProjectPanel';

const PANEL = Object.values(import.meta.glob('../../src/renderer/components/ExportProjectPanel.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>)[0]!;

describe('la section « Exporter un projet dans un fichier »', () => {
  it('espace d’équipe : une phrase, jamais le bouton', () => {
    const html = renderToStaticMarkup(createElement(ExportProjectSection, { projects: [], team: true }));
    expect(html).toContain('Exporter un projet dans un fichier');
    expect(html).toContain('Dans un espace d’équipe, un projet ne s’exporte pas dans un fichier');
    expect(html).not.toContain('export-project-submit');
    expect(html).not.toContain('Choisir l’emplacement et exporter');
  });
  it('droits pas encore lus : rien n’est affiché, aucun bouton', () => {
    const html = renderToStaticMarkup(createElement(ExportProjectSection, { projects: [], team: false }));
    expect(html).not.toContain('export-project-submit');
  });
});

describe('balayage statique du panneau', () => {
  it('l’avertissement précède le bouton dans le document', () => {
    expect(PANEL.indexOf('export-project-warning')).toBeGreaterThan(-1);
    expect(PANEL.indexOf('export-project-warning')).toBeLessThan(PANEL.indexOf('export-project-submit'));
  });
  it('`projectfile.build` n’est appelé qu’après le choix de l’emplacement, en clair, et jamais avec un chemin construit', () => {
    expect(PANEL.indexOf("call('shell.chooseSaveTarget'")).toBeLessThan(PANEL.indexOf("call('projectfile.build'"));
    expect(PANEL).toMatch(/'projectfile\.build', \{ projectId, filePath: target\.path, plain: true \}/);
    expect(PANEL).not.toMatch(/openPath|child_process|path\.join|from 'node:path'/);
    expect(PANEL).not.toMatch(/overwrite/);
  });
  it('un seul format : aucune autre voie d’export de projet (ni JSON ni CSV)', () => {
    expect(PANEL).not.toMatch(/\b(csv|json|xlsx)\b/i);
    expect(PANEL).toContain('posprojet');
    expect(PANEL).not.toMatch(/'projectfile\.deposit'|'documents\.export/);
  });
  it('le droit et le prêt sont lus sans trace : `decisionFor`, jamais un appel pour voir ; rien en équipe', () => {
    expect(PANEL).toContain("decisionFor('projectfile.build'");
    expect(PANEL).toMatch(/status\.team\) return/);
    expect(PANEL).toMatch(/r\.role === 'gave' && r\.state === 'open'/);
  });
});
