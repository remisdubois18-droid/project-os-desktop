/**
 * Horloge décalée des essais de bout en bout (sources seulement), chargée par `--require` dans le processus séparé de
 * la partie locale (US-017, D-331 : elle n'est plus dans le processus que `app.evaluate` atteint), via l'aiguillage
 * `PROJECT_OS_E2E_BACKEND_REQUIRE` du processus principal. Le décalage, en millisecondes, est lu dans le fichier `POS_E2E_CLOCK_FILE`
 * (relu toutes les 50 ms) ; l'essai l'écrit pour « avancer » le temps, et lit dans `<fichier>.lu` le décalage pris en compte. L'application installée ignore l'aiguillage,
 * d'où un essai réservé aux sources.
 */
'use strict';
const { readFileSync, writeFileSync } = require('node:fs');
const file = process.env.POS_E2E_CLOCK_FILE;
if (file) {
  let offset = 0;
  let told = null;
  const read = () => {
    try {
      offset = Number(readFileSync(file, 'utf8')) || 0;
    } catch {
      offset = 0;
    }
    if (told === offset) return;
    told = offset;
    try {
      writeFileSync(`${file}.lu`, String(offset));
    } catch {
      // Dossier d'essai déjà effacé.
    }
  };
  read();
  setInterval(read, 50).unref();
  const Real = Date;
  class Shifted extends Real {
    constructor(...a) {
      if (a.length === 0) super(Real.now() + offset);
      else super(...a);
    }
    static now() {
      return Real.now() + offset;
    }
  }
  globalThis.Date = Shifted;
}
