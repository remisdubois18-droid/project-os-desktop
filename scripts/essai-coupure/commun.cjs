/** Ouvre le vrai backend sur le disque d'essai. Les passages différés sont repoussés : seuls les gestes de l'essai écrivent. */
const path = require('node:path');

const PASSWORD = 'essai-chiffrement';

function openApp(bundle, root) {
  const { BackendApp, COPY_TIMES, SEAL_PACE, configureSqliteBinding } = require(bundle);
  configureSqliteBinding(path.join(__dirname, '../../node_modules/better-sqlite3-multiple-ciphers/prebuilds', `linux-${process.arch}.node`));
  SEAL_PACE.startMs = COPY_TIMES.tickMs = 86_400_000;
  return new BackendApp({ rememberWithoutProtection: true, settingsDir: path.join(root, 'reglages'), appName: 'Project OS', appVersion: '0.0.0', platform: 'linux', desktop: false, defaultWorkspacesDir: path.join(root, 'espaces'), defaultUserName: 'Camille Martin' });
}

module.exports = { PASSWORD, openApp, workspaceOf: (root) => path.join(root, 'espaces', 'Essai') };
