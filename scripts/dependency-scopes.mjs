// Dépendances externes permises par couche (docs/ARCHITECTURE.md §2), lues par `check-boundaries.mjs` (spécificateur
// d'import) et par `bundle-net.mjs` (nom du paquet regroupé, revue Q23B-2).
export const LAYER_EXTERNAL = {
  core: [/^zod$/],
  // `node:sqlite` (expérimental) est refusé partout : la base passe par `backend/db/sqlite.ts` seulement (D-342, US-014).
  backend: [/^zod$/, /^node:(?!sqlite$)/],
  main: [/^electron$/, /^node:(?!sqlite$)/, /^zod$/],
  // Petit serveur d'équipe (D-541) : un programme à part, sans dépendance native.
  'team-server': [/^zod$/, /^node:(?!sqlite$)/],
  preload: [/^electron$/],
  renderer: [/^react$/, /^react-dom(\/client)?$/, /^react\/jsx-runtime$/],
};

// Bibliothèques reprises sur décision Q-23 du propriétaire (2026-10-06 ; revue de licence dans docs/DEPENDENCIES.md),
// permises seulement là où leur usage est prévu. Lu par `check-boundaries.mjs` (sources) et par `build.mjs` (contrôle
// après regroupement, qui voit aussi les formes d'import que l'analyse des sources ne voit pas). Élargir une portée
// passe par une demande au coordinateur.
// - lucide-react : un seul fichier déclare les icônes employées (Q-22, règle 5), par import nommé d'icônes (jamais
//   `icons`, `*` ni import par défaut : tout le jeu entrerait dans le paquet).
// - node-diff3 : fusion à trois points du brouillon partagé (R-48, lot L4), fonction pure (noyau ou backend).
// - fflate : compression toujours pareille d'un ordinateur à l'autre, pour les lots de l'équipe (D-683) ; version du format, à ne pas monter seule.
// - imapflow : client IMAP des connecteurs de messagerie (chantier M). nodemailer, jamais employé (le client SMTP est
//   écrit par le projet), est retiré des dépendances (audit INT-04, US-021, D-353).
// - pdfjs-dist : rendu d'une page de PDF en image fixe (SCR-E5a, décision D-42) ; moteur partagé de la séance et de la
//   visionneuse de l'onglet Documents (B1-VISIONNEUSE-DOCUMENTS, D-59), rangé dans `renderer/components/viewer/` ; lecture du
//   texte d'un PDF importé pour la recherche plein texte (audit FUN-09), dans le processus séparé `backend/pdf-text-worker.ts`
//   (version « legacy » de pdf.js, prévue pour Node ; essais) et, dans l'application, dans la page en bac à sable
//   `renderer/components/viewer/pdf-text-page.ts` (SAP-06, même version « legacy », regroupée à part).
// - echarts : graphiques (BAO-6, D-255), import découpé et français dans un seul fichier chargé à la demande
//   (`renderer/components/chart/echarts-setup.ts`) ; jamais `echarts` entier (toute la bibliothèque entrerait).
// - @xyflow/react, @dagrejs/dagre : canevas et disposition automatique des schémas (SCHEMAS, D-258), dans `renderer/components/diagram/` seulement.
// - better-sqlite3-multiple-ciphers : moteur SQLite chiffré de la base de l'espace (SEC-01, D-315), dans l'adaptateur `backend/db/sqlite.ts` seulement.
export const SCOPED_EXTERNAL = [
  { pkg: 'better-sqlite3-multiple-ciphers', re: /^better-sqlite3-multiple-ciphers$/, where: 'backend/db/sqlite.ts', allows: (f) => f === 'backend/db/sqlite.ts' },
  { pkg: 'lucide-react', re: /^lucide-react$/, where: 'renderer/components/icons.tsx', allows: (f) => f === 'renderer/components/icons.tsx', names: (list) => list.length > 0 && list.every((n) => /^[A-Z]\w*$/.test(n) && n !== 'Icon') },
  { pkg: 'node-diff3', re: /^node-diff3$/, where: 'core/ ou backend/', allows: (f) => f.startsWith('core/') || f.startsWith('backend/') },
  { pkg: 'fflate', re: /^fflate$/, where: 'backend/modules/team/keys/compact.ts', allows: (f) => f === 'backend/modules/team/keys/compact.ts' },
  { pkg: 'imapflow', re: /^imapflow$/, where: 'backend/modules/connectors/', allows: (f) => f.startsWith('backend/modules/connectors/') },
  { pkg: 'pdfjs-dist', re: /^pdfjs-dist(\/build\/pdf(\.worker)?\.min\.mjs(\?url)?|\/legacy\/build\/pdf(\.worker)?\.mjs)?$/, where: 'renderer/components/viewer/ ou backend/pdf-text-worker.ts', allows: (f) => f.startsWith('renderer/components/viewer/') || f === 'backend/pdf-text-worker.ts' },
  // tesseract-wasm : reconnaissance du texte des scans (D-1084), dans sa page en bac à sable seulement.
  { pkg: 'tesseract-wasm', re: /^tesseract-wasm$/, where: 'renderer/components/viewer/scan-text-page.ts', allows: (f) => f === 'renderer/components/viewer/scan-text-page.ts' },
  { pkg: 'echarts', re: /^echarts\/(core|charts|components|renderers|lib\/i18n\/langFR\.js)$/, where: 'renderer/components/chart/echarts-setup.ts', allows: (f) => f === 'renderer/components/chart/echarts-setup.ts' },
  // @svar-ui/react-gantt : vue Gantt du Planning (BAO-3), composant `Gantt` et sa feuille sans police (`style.css`), dans `renderer/features/projects/gantt/` seulement.
  { pkg: '@svar-ui/react-gantt', re: /^@svar-ui\/react-gantt(\/style\.css)?$/, where: 'renderer/features/projects/gantt/', allows: (f) => f.startsWith('renderer/features/projects/gantt/') },
  // lexical, @lexical/rich-text, @lexical/list, @lexical/history : éditeur de texte riche de la description d'une carte (EDITEUR, D-255, D-258), dans `renderer/components/rich-editor/` seulement ; jamais `@lexical/markdown`, `@lexical/html`, `@lexical/clipboard` ni `@lexical/yjs`.
  { pkg: 'lexical', re: /^lexical$/, where: 'renderer/components/rich-editor/', allows: (f) => f.startsWith('renderer/components/rich-editor/') },
  { pkg: '@lexical/rich-text', re: /^@lexical\/rich-text$/, where: 'renderer/components/rich-editor/', allows: (f) => f.startsWith('renderer/components/rich-editor/') },
  { pkg: '@lexical/list', re: /^@lexical\/list$/, where: 'renderer/components/rich-editor/', allows: (f) => f.startsWith('renderer/components/rich-editor/') },
  { pkg: '@lexical/history', re: /^@lexical\/history$/, where: 'renderer/components/rich-editor/', allows: (f) => f.startsWith('renderer/components/rich-editor/') },
  // @xyflow/react (React Flow 12) et sa feuille sans police ni adresse (`dist/style.css`), @dagrejs/dagre : schémas (SCHEMAS), dans `renderer/components/diagram/` seulement.
  { pkg: '@xyflow/react', re: /^@xyflow\/react(\/dist\/style\.css)?$/, where: 'renderer/components/diagram/', allows: (f) => f.startsWith('renderer/components/diagram/') },
  // @fontsource-variable/inter : police de l'interface (refonte visuelle, D-374, OFL-1.1), feuille des graisses variables seulement, chargée une fois au démarrage de chaque page : l'application et la petite fenêtre d'ajout (D-747).
  { pkg: '@fontsource-variable/inter', re: /^@fontsource-variable\/inter\/wght\.css$/, where: 'renderer/main.tsx et renderer/quick-add.tsx', allows: (f) => f === 'renderer/main.tsx' || f === 'renderer/quick-add.tsx' },
  { pkg: '@dagrejs/dagre', re: /^@dagrejs\/dagre$/, where: 'renderer/components/diagram/', allows: (f) => f.startsWith('renderer/components/diagram/') },
];
