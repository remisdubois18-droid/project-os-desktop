/**
 * FSE-09 (audit du 21/12/2026, chantier Fiabilité des données) — réglages du poste abîmés au lancement (`settings.json` tronqué
 * ou vide). Avant : retour silencieux au premier lancement, profil régénéré (la sauvegarde programmée, rangée par profil,
 * s'arrêtait), espaces récents perdus. Attendu : copie de secours écrite après chaque enregistrement réussi et reprise ; sans
 * copie lisible, valeurs par défaut ; dans les deux cas l'état est rendu pour que l'accueil le dise ; le fichier abîmé est gardé.
 */
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { AppSettingsStore, SETTINGS_COPY_FILE } from '../../src/backend/app/settings';
import { removeTreeSync } from '../../src/backend/util/files';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) removeTreeSync(d);
});
const dir = () => {
  const d = mkdtempSync(join(tmpdir(), 'pos-fse09-'));
  dirs.push(d);
  return d;
};
const fill = (store: AppSettingsStore) =>
  store.update((s) => {
    s.profile = { id: 'profil-0001', name: 'Camille' };
    s.recent = [{ directory: '/espaces/sirh', name: 'SIRH', lastOpenedAt: '2026-12-20T10:00:00.000Z' }];
    s.lastWorkspace = '/espaces/sirh';
  });

describe('FSE-09 — réglages abîmés', () => {
  it('chaque enregistrement réussi écrit aussi la copie de secours, identique', () => {
    const d = dir();
    fill(new AppSettingsStore(d));
    expect(readFileSync(join(d, SETTINGS_COPY_FILE), 'utf8')).toBe(readFileSync(join(d, 'settings.json'), 'utf8'));
    expect(new AppSettingsStore(d).repaired).toBeNull();
  });

  for (const [cas, contenu] of [['tronqué', '{"version":1,"profile":{"id":"profil-0001","na'], ['vide', '']] as const) {
    it(`fichier ${cas} : profil, espaces récents et dernier espace repris de la copie ; état « copy » ; fichier abîmé gardé`, () => {
      const d = dir();
      fill(new AppSettingsStore(d));
      writeFileSync(join(d, 'settings.json'), contenu);
      const store = new AppSettingsStore(d);
      expect(store.repaired).toBe('copy');
      expect(store.get()).toMatchObject({ profile: { id: 'profil-0001', name: 'Camille' }, lastWorkspace: '/espaces/sirh', recent: [{ name: 'SIRH' }] });
      // Premier enregistrement : le fichier abîmé est mis de côté, puis réécrit avec les valeurs reprises.
      store.update((s) => {
        s.desktopReminders = false;
      });
      expect(readdirSync(d).some((n) => n.startsWith('settings.illisible-'))).toBe(true);
      expect(new AppSettingsStore(d).get()).toMatchObject({ profile: { id: 'profil-0001' }, desktopReminders: false });
      expect(new AppSettingsStore(d).repaired).toBeNull();
    });
  }

  it('copie abîmée aussi : valeurs par défaut, état « reset » ; fichier absent (premier lancement) : rien d’abîmé', () => {
    const d = dir();
    fill(new AppSettingsStore(d));
    writeFileSync(join(d, 'settings.json'), '{');
    writeFileSync(join(d, SETTINGS_COPY_FILE), 'pas du JSON');
    const store = new AppSettingsStore(d);
    expect(store.repaired).toBe('reset');
    expect(store.get().profile).toBeNull();
    const neuf = dir();
    expect(new AppSettingsStore(neuf).repaired).toBeNull();
    expect(existsSync(join(neuf, SETTINGS_COPY_FILE))).toBe(false);
  });
});
