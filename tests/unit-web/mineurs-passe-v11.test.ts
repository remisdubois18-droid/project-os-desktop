/**
 * Passe complète V11 (2026-10-27), quatre défauts mineurs (CORR-MINEURS-PASSE) : texte `//` visible dans le Studio (UC-10),
 * état du lecteur OneNote (UC-25), console de séance sans point (UC-30), authentifications d'une connexion à un outil (UC-39).
 * Rendus par `react-dom/server`, sans module du service.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PROVIDED_DESCRIPTORS } from '../../src/core/connectors/descriptors/index';
import { authChoices, effectiveAuth } from '../../src/renderer/features/connectors/ConnectionForm';
import { OneReaderStatusView } from '../../src/renderer/features/documents/FormatsPage';
import { ToastProvider } from '../../src/renderer/components/toast';
import { SessionConsole } from '../../src/renderer/features/meetings/SessionConsole';
import { LinkedConditionsEditor } from '../../src/renderer/features/studio/WorkflowsEditor';
import { newLinkedCondition } from '../../src/core/studio/workflow-models';

describe('UC-10 — carte « Condition sur les objets liés »', () => {
  it('le commentaire de code n’est plus affiché à la lettre ; une aide en français est écrite', () => {
    const def = { objectTypes: [{ key: 'reserve', label: 'Réserve', fields: [], workflow: null }], workflows: [] } as never;
    const html = renderToStaticMarkup(createElement(LinkedConditionsEditor, { linked: [newLinkedCondition('reserve')], def, idBase: ['w'], onChange: () => undefined }));
    expect(html).not.toContain('// ');
    expect(html).toContain('Changer de type');
  });
});

describe('UC-25 — état du lecteur OneNote dans « Types de fichiers lus »', () => {
  it('disponible, absent, refusé : état et raison courte', () => {
    const ok = renderToStaticMarkup(createElement(OneReaderStatusView, { status: { available: true, reason: 'AVAILABLE', message: 'Lecteur OneNote disponible.', component: {} } as never }));
    expect(ok).toContain('disponible');
    const absent = renderToStaticMarkup(createElement(OneReaderStatusView, { status: { available: false, reason: 'COMPONENT_MISSING', message: 'Composant absent.', component: null } }));
    expect(absent).toContain('absent');
    expect(absent).toContain('Composant absent.');
    const refused = renderToStaticMarkup(createElement(OneReaderStatusView, { status: { available: false, reason: 'SANDBOX_UNAVAILABLE', message: 'Confinement refusé.', component: null } }));
    expect(refused).toContain('refusé');
    expect(refused).toContain('Confinement refusé.');
  });
});

describe('UC-30 — console de séance sans point à l’ordre du jour', () => {
  it('la phrase d’aide reste et la projection reste proposée quand la réunion est connue', () => {
    const html = renderToStaticMarkup(createElement(ToastProvider, null, createElement(SessionConsole, { points: [], meetingId: 'm1', children: () => null })));
    expect(html).toContain('L’ordre du jour est vide');
    expect(html).toContain('data-public-start');
    expect(html).toContain('Projeter');
  });
  it('sans réunion connue (ancien appel), seule la phrase est affichée', () => {
    const html = renderToStaticMarkup(createElement(ToastProvider, null, createElement(SessionConsole, { points: [], children: () => null })));
    expect(html).toContain('L’ordre du jour est vide');
    expect(html).not.toContain('Projeter');
  });
});

describe('UC-39 — authentifications proposées pour un outil', () => {
  const by = (id: string) => PROVIDED_DESCRIPTORS.find((d) => d.id === id)!;
  it('Redmine et GitLab : le jeton seulement, présélectionné', () => {
    for (const id of ['redmine-issues', 'gitlab-project-issues']) {
      expect(authChoices(by(id))).toEqual(['bearer']);
      expect(effectiveAuth('basic', authChoices(by(id)))).toBe('bearer');
    }
  });
  it('OpenProject : l’identifiant seulement ; sans descripteur : les trois choix', () => {
    expect(authChoices(by('openproject-work-packages'))).toEqual(['basic']);
    expect(authChoices(undefined)).toEqual(['basic', 'bearer', 'none']);
    expect(effectiveAuth('none', authChoices(undefined))).toBe('none');
  });
});
