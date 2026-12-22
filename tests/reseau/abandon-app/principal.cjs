/**
 * Petite application Electron de l'essai « abandon » : comme le produit, un processus utilitaire touche le partage. Il est arrêté
 * alors qu'il est bloqué, puis l'application se ferme. Chaque étape est inscrite avec son heure dans `ABANDON_JOURNAL`.
 */
const { app, utilityProcess } = require('electron');
const { appendFileSync } = require('node:fs');
const { join } = require('node:path');

const noter = (quoi) => appendFileSync(process.env.ABANDON_JOURNAL, `${JSON.stringify({ quoi, a: Date.now(), pid: process.pid })}\n`);
if (process.env.ABANDON_PROFIL) app.setPath('userData', process.env.ABANDON_PROFIL);
if (!app.requestSingleInstanceLock()) {
  noter('déjà ouverte');
  app.exit(0);
} else {
  app.whenReady().then(async () => {
    noter('prête');
    if (process.env.ABANDON_CIBLE) {
      const fils = utilityProcess.fork(join(__dirname, 'fils.cjs'), [process.env.ABANDON_CIBLE], { serviceName: 'essai-partage' });
      await new Promise((ok) => fils.once('message', ok));
      noter(`fils ${fils.pid}`);
      fils.postMessage('touche');
      await new Promise((ok) => setTimeout(ok, 2000)); // bien bloqué dans l'appel
      fils.once('exit', () => noter('fils fini'));
      fils.kill();
      noter('fils arrêté');
      await new Promise((ok) => setTimeout(ok, 3000));
    }
    noter('fermeture');
    app.quit();
  });
}
