// SEC-03 (audit 2026-12-11), D-350 : aucune session, par défaut ou partition, ne garde l'adresse de téléchargement de
// Google pour ses dictionnaires ; elles pointent toutes, dès leur création, vers le dossier local livré.
import { EventEmitter } from 'node:events';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { BUNDLED_DICTIONARIES, localDictionaryUrl, redirectDictionaryDownloads, useBundledDictionaries, type SpellcheckSession } from '../../src/main/spellcheck';

class FakeSession implements SpellcheckSession {
  urls: string[] = [];
  languages: string[] = [];
  setSpellCheckerDictionaryDownloadURL(url: string): void {
    this.urls.push(url);
  }
  setSpellCheckerLanguages(languages: string[]): void {
    this.languages = languages;
  }
}

const dirs: string[] = [];
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), 'pos-correcteur-'));
  dirs.push(d);
  return d;
};
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

describe('dictionnaires du correcteur sans réseau', () => {
  it('adresse locale : dossier Dictionaries du poste, en file://, barre oblique finale', () => {
    const userData = tmp();
    const url = localDictionaryUrl(userData);
    expect(url).toBe(`${pathToFileURL(join(userData, 'Dictionaries')).href}/`);
    expect(url.startsWith('file:')).toBe(true);
    expect(url).not.toMatch(/gvt1|google/i);
  });

  it('chaque session créée (partition comprise) est redirigée aussitôt, au moment de sa création', () => {
    const app = new EventEmitter();
    let userData = tmp();
    redirectDictionaryDownloads(app as never, () => userData);
    const publicScreen = new FakeSession();
    app.emit('session-created', publicScreen);
    expect(publicScreen.urls).toEqual([localDictionaryUrl(userData)]);
    // Le dossier des réglages est lu à chaque création (il peut être fixé après l'inscription du crochet).
    userData = tmp();
    const extensionHost = new FakeSession();
    app.emit('session-created', extensionHost);
    expect(extensionHost.urls).toEqual([localDictionaryUrl(userData)]);
  });

  it('session par défaut : dictionnaires livrés recopiés, adresse locale, langues fr puis en-US', () => {
    const source = tmp();
    const userData = tmp();
    for (const name of BUNDLED_DICTIONARIES) writeFileSync(join(source, name), 'bdic');
    const ses = new FakeSession();
    useBundledDictionaries(ses, source, userData);
    for (const name of BUNDLED_DICTIONARIES) expect(existsSync(join(userData, 'Dictionaries', name))).toBe(true);
    expect(ses.urls).toEqual([localDictionaryUrl(userData)]);
    expect(ses.languages).toEqual(['fr', 'en-US']);
  });
});
