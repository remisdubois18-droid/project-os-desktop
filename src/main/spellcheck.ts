/**
 * Correcteur orthographique sans connexion sortante (constat d'audit SEC-03, 2026-12-11).
 *
 * Par défaut, Chromium télécharge ses dictionnaires Hunspell depuis le CDN de Google (redirector.gvt1.com) au premier
 * usage : connexion non demandée, refusée derrière un proxy filtrant, qui signale l'usage du logiciel à un tiers. Les
 * dictionnaires français et anglais sont donc livrés avec l'application (`resources/dictionaries`, provenance et licences
 * dans `NOTICE.txt`) et recopiés, avant toute fenêtre, dans le dossier où Chromium les cherche
 * (`<userData>/Dictionaries`) : présents, ils ne sont jamais téléchargés. L'adresse de téléchargement est en outre
 * dirigée vers ce dossier local : un dictionnaire manquant échoue sur le poste, jamais par le réseau.
 * Sous macOS, le correcteur du système est employé et rien n'est téléchargé (API sans effet).
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Langues proposées au correcteur, dans l'ordre ; chacune a son fichier `.bdic` livré. */
export const SPELLCHECK_LANGUAGES = ['fr', 'en-US'] as const;

/** Fichiers livrés (noms attendus par Chromium pour ces langues). */
export const BUNDLED_DICTIONARIES = ['fr-FR-3-0.bdic', 'en-US-10-1.bdic'] as const;

/** Partie de la session Electron employée ici (port, pour l'essai sans Electron). */
export interface SpellcheckSession {
  setSpellCheckerDictionaryDownloadURL(url: string): void;
  setSpellCheckerLanguages(languages: string[]): void;
}

/**
 * Recopie les dictionnaires livrés dans `targetDir` (fichier absent ou de taille différente seulement) et rend la
 * liste des fichiers recopiés. Une copie impossible n'empêche jamais le démarrage : le correcteur est alors seulement
 * absent pour cette langue, sans téléchargement.
 */
export function installBundledDictionaries(sourceDir: string, targetDir: string): string[] {
  const copied: string[] = [];
  if (!existsSync(sourceDir)) return copied;
  try {
    mkdirSync(targetDir, { recursive: true });
  } catch {
    return copied;
  }
  const available = new Set(readdirSync(sourceDir));
  for (const name of BUNDLED_DICTIONARIES) {
    if (!available.has(name)) continue;
    const from = join(sourceDir, name);
    const to = join(targetDir, name);
    try {
      if (existsSync(to) && statSync(to).size === statSync(from).size) continue;
      copyFileSync(from, to);
      copied.push(name);
    } catch {
      /* dictionnaire non recopié : correcteur absent pour cette langue, aucun téléchargement */
    }
  }
  return copied;
}

/**
 * Prépare le correcteur d'une session : dictionnaires livrés en place, téléchargement redirigé vers le dossier local,
 * langues fixées. `sourceDir` : `resources/dictionaries` de l'application installée, ou celui du dépôt en développement.
 */
export function useBundledDictionaries(ses: SpellcheckSession, sourceDir: string, userDataDir: string): void {
  installBundledDictionaries(sourceDir, join(userDataDir, 'Dictionaries'));
  ses.setSpellCheckerDictionaryDownloadURL(localDictionaryUrl(userDataDir));
  ses.setSpellCheckerLanguages([...SPELLCHECK_LANGUAGES]);
}

/**
 * Adresse locale de téléchargement des dictionnaires (`<userData>/Dictionaries/`). Barre oblique finale exigée par
 * Electron (adresse formée par `${url}${fichier}`).
 */
export function localDictionaryUrl(userDataDir: string): string {
  return `${pathToFileURL(join(userDataDir, 'Dictionaries')).href}/`;
}

/**
 * Toute session, dès sa création, cherche ses dictionnaires dans le dossier local (D-350) : celle par défaut et chaque
 * partition (écran public, impression, hôte des extensions), y compris avant que son correcteur soit coupé. Aucune ne
 * garde l'adresse de Google, même un instant.
 */
export function redirectDictionaryDownloads(events: { on(event: 'session-created', listener: (ses: SpellcheckSession) => void): unknown }, userDataDir: () => string): void {
  events.on('session-created', (ses) => ses.setSpellCheckerDictionaryDownloadURL(localDictionaryUrl(userDataDir())));
}
