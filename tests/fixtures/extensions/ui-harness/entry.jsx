/**
 * Harnais d'interface (LN5-2) : `CodePanel` et `PanelFrame` rendus dans Chromium avec un pont `window.projectOs`
 * SIMULÉ et un `NavigationContext` réel, pour vérifier le branchement du compte rendu R-36 (bandeau après une exécution
 * qui a appliqué, absent sinon ; lien « Voir l'historique du projet »). Scénario : `?scenario=applied|none`.
 * En JavaScript (JSX) : construit par esbuild dans l'e2e ; hors du typage Node des tests (pas de DOM).
 */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ToastProvider } from '../../../../src/renderer/components/toast';
import { CodePanel } from '../../../../src/renderer/features/extensions/CodePanel';
import { PanelFrame } from '../../../../src/renderer/features/extensions/ExtensionPanels';
import { NavigationContext } from '../../../../src/renderer/shell/navigation';

const scenario = new URLSearchParams(location.search).get('scenario') ?? 'applied';
const applied =
  scenario === 'applied'
    ? {
        count: 3,
        items: [
          { itemId: 'a1', projectId: 'p1', kind: 'update', kinds: ['update', 'transition'] },
          { itemId: 'a2', projectId: 'p1', kind: 'create', kinds: ['create'] },
        ],
        networkOrigins: ['https://api.exemple.org'],
      }
    : null;
const run = {
  id: 'r1',
  extensionId: 'exemple.ui',
  version: '1.0.0',
  startedAt: '2026-09-30T10:00:00.000Z',
  startedBy: 'Testeur',
  trigger: 'manual',
  endedAt: '2026-09-30T10:00:01.000Z',
  outcome: 'completed',
  message: 'Terminée.',
  calls: 4,
  refused: 0,
  isolation: null,
  appliedWrites: applied,
};
const titles = { a1: 'Action reformulée', a2: 'Action créée' };
const view = {
  extensionId: 'exemple.ui',
  name: 'Interface',
  version: '1.0.0',
  verifiedPublisher: null,
  placement: 'workspace',
  projectId: null,
  running: false,
  instanceId: null,
  description: null,
  publishedAt: null,
  lastIssue: null,
  networkOrigins: [],
};
const answers = {
  'extensions.isolation': () => ({ available: true, platform: 'linux', mechanism: 'essai', reason: 'Harnais d’interface.' }),
  'projects.list': () => [],
  // Activité vide : le bandeau vérifié ici est celui qui suit « Exécuter » ou une action de panneau.
  'extensions.activity': () => ({ runs: [], calls: [] }),
  'extensions.run': () => ({ run, result: null }),
  'extensions.panelAction': () => ({ run: { ...run, trigger: 'panel' }, panel: view }),
  'items.get': (p) => ({ id: p.id, projectId: 'p1', ref: `ACT-${String(p.id).slice(1)}`, title: titles[String(p.id)] ?? '?', deletedAt: null }),
};
window.projectOs = {
  platform: 'linux',
  on: () => () => undefined,
  invoke: async (method, params = {}) => {
    const answer = answers[method];
    return answer ? { ok: true, data: answer(params) } : { ok: false, error: { code: 'UNSUPPORTED', message: `non simulé : ${method}` } };
  },
};

const ext = {
  id: 'exemple.ui',
  name: 'Interface',
  state: 'active',
  version: '1.0.0',
  grants: [],
  versions: [{ version: '1.0.0', manifest: { permissions: [], execution: { entry: 'code/main.js' } } }],
};

const routes = [];
window.routes = routes;

function App() {
  const [route, setRoute] = useState({ kind: 'section', key: 'extensions' });
  const navigate = (r) => {
    routes.push(r);
    setRoute(r);
  };
  return (
    <ToastProvider>
      <NavigationContext.Provider value={{ route, navigate }}>
        <CodePanel ext={ext} />
        <PanelFrame view={view} ctx={{ placement: 'workspace', projectId: null, openItem: (projectId, itemId) => navigate({ kind: 'project', projectId, itemId }) }} onChange={() => undefined} />
      </NavigationContext.Provider>
    </ToastProvider>
  );
}

createRoot(document.getElementById('root')).render(<App />);
