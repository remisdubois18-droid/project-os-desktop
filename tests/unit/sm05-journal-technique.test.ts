/**
 * SM-05 — Journal technique local du poste (mission du Studio §47, D-139 Q-RELAIS ; critères (1), (2), (4)).
 * Essai d'injection RÉUTILISABLE (critère (J) du plan, §3.2) : `INJECTION` et `expectNoSensitive` servent aussi aux lots suivants.
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TECH_LOG_FIELDS, TECH_LOG_MAX_BYTES, TECH_LOG_MAX_FILES, TechLog, sanitizeTechEvent } from '../../src/backend/app/tech-log';

const dirs: string[] = [];
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), 'pos-techlog-'));
  dirs.push(d);
  return d;
};
afterEach(() => {
  vi.restoreAllMocks();
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

/** Valeurs qui ne doivent JAMAIS atteindre le journal : valeurs de champs, titres, noms de personnes, chemins. */
export const INJECTION = {
  valeur: 'Budget prévisionnel confidentiel 125 000 €',
  titre: 'Refonte du portail des élus',
  personne: 'Jean-Marc Dupont-Lefèvre',
  cheminPosix: '/home/jean/Documents/Espace/secret.docx',
  cheminWindows: 'C:\\Users\\jean\\Documents\\Espace\\secret.docx',
  message: "ENOENT: no such file or directory, open '/home/jean/Documents/Espace/secret.docx'",
};
export function expectNoSensitive(text: string): void {
  for (const v of Object.values(INJECTION)) expect(text).not.toContain(v);
  for (const piece of ['Dupont', 'Lefèvre', 'Budget', 'portail', 'secret.docx', 'Users', '/home/']) expect(text).not.toContain(piece);
}

describe('SM-05 (1) — liste fermée de champs : aucune valeur, titre, nom ni chemin n’est écrit', () => {
  it('un événement chargé de valeurs, titres, noms et chemins n’en écrit aucun', () => {
    const dir = tmp();
    const log = new TechLog({ dir });
    // Champs hors liste : ignorés ; champs de la liste portant une valeur d'un autre genre : ignorés.
    log.append({
      code: 'INTERNAL',
      method: 'projects.update',
      ref: 'prince2@1.2.0',
      ids: ['0198a2b4-7c3d-7f10-9a55-3b8c2d1e4f60'],
      count: 3,
      durationMs: 12,
      ...INJECTION,
      params: { name: INJECTION.titre, owner: INJECTION.personne },
      error: new Error(INJECTION.message),
    } as never);
    log.append({ code: INJECTION.personne, method: INJECTION.cheminPosix, ref: INJECTION.titre, ids: [INJECTION.cheminWindows, INJECTION.valeur], count: INJECTION.valeur, durationMs: INJECTION.titre } as never);
    const text = log.readAll();
    expectNoSensitive(text);
    const lines = text.trim().split('\n');
    expect(lines.length).toBeGreaterThanOrEqual(1);
    for (const line of lines) {
      for (const k of Object.keys(JSON.parse(line) as object)) expect(TECH_LOG_FIELDS).toContain(k);
    }
    const first = JSON.parse(lines[0]!) as Record<string, unknown>;
    expect(first).toMatchObject({ code: 'INTERNAL', method: 'projects.update', ref: 'prince2@1.2.0', count: 3, durationMs: 12 });
    expect(typeof first.at).toBe('string');
  });

  it('un événement dont le code est invalide n’est pas écrit du tout', () => {
    expect(sanitizeTechEvent({ code: INJECTION.titre, method: 'x.y' } as never)).toBeNull();
    expect(sanitizeTechEvent({ method: 'x.y' } as never)).toBeNull();
  });

  it('la liste fermée : horodatage, code, clé@version, identifiants techniques, nombres, durées', () => {
    expect([...TECH_LOG_FIELDS].sort()).toEqual(['at', 'code', 'count', 'durationMs', 'ids', 'method', 'ref', 'systemCode'].sort());
  });
});

describe('SM-05 (2) — au plus 5 fichiers de 1 Mio, rotation', () => {
  it('constantes : 5 fichiers, 1 Mio', () => {
    expect(TECH_LOG_MAX_FILES).toBe(5);
    expect(TECH_LOG_MAX_BYTES).toBe(1024 * 1024);
  });

  it('la rotation garde au plus 5 fichiers, chacun sous 1 Mio, et les lignes les plus récentes', () => {
    const dir = tmp();
    const log = new TechLog({ dir, maxBytes: 20_000 });
    for (let i = 0; i < 2000; i++) log.append({ code: 'INTERNAL', method: 'projects.update', count: i });
    const files = readdirSync(dir);
    expect(files.length).toBeLessThanOrEqual(5);
    expect(files.length).toBe(5);
    for (const f of files) expect(statSync(join(dir, f)).size).toBeLessThanOrEqual(20_000);
    const counts = log
      .readAll()
      .trim()
      .split('\n')
      .map((l) => (JSON.parse(l) as { count: number }).count);
    expect(counts[counts.length - 1]).toBe(1999);
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
    expect(counts[0]).toBeGreaterThan(0);
  });

  it('à la taille réelle : plus de 6 Mio écrits, 5 fichiers de 1 Mio au plus', () => {
    const dir = tmp();
    const log = new TechLog({ dir });
    const ids = Array.from({ length: 5 }, (_, i) => `0198a2b4-7c3d-7f10-9a55-3b8c2d1e4f${60 + i}`);
    for (let i = 0; i < 24_000; i++) log.append({ code: 'INTERNAL', method: 'projects.update', ref: 'prince2@1.2.0', ids, count: i, durationMs: i });
    const files = readdirSync(dir);
    expect(files.length).toBeLessThanOrEqual(5);
    for (const f of files) expect(statSync(join(dir, f)).size).toBeLessThanOrEqual(1024 * 1024);
  });

  it('sans dossier configuré, rien n’est écrit et rien n’échoue', () => {
    const log = new TechLog({ dir: null });
    expect(() => log.append({ code: 'INTERNAL' })).not.toThrow();
    expect(log.readAll()).toBe('');
  });

  it('un dossier impossible à écrire ne fait jamais échouer l’appelant', () => {
    const dir = tmp();
    const log = new TechLog({ dir: join(dir, 'fichier-qui-bloque', 'sous-dossier') });
    // « fichier-qui-bloque » est un fichier : la création du dossier échoue.
    expect(existsSync(dir)).toBe(true);
    writeFileSync(join(dir, 'fichier-qui-bloque'), 'x');
    expect(() => log.append({ code: 'INTERNAL' })).not.toThrow();
  });
});

describe('SM-05 (4) — aucun appel réseau', () => {
  it('écrire et relire le journal n’appelle pas fetch', () => {
    const fetchSpy = vi.fn(() => Promise.reject(new Error('réseau interdit')));
    vi.stubGlobal('fetch', fetchSpy);
    const log = new TechLog({ dir: tmp() });
    log.append({ code: 'INTERNAL', method: 'projects.update' });
    log.readAll();
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('le source n’importe aucun module réseau', () => {
    const src = readFileSync(join(__dirname, '../../src/backend/app/tech-log.ts'), 'utf8');
    expect(src).not.toMatch(/from\s+['"](?:node:)?(?:http|https|http2|net|tls|dns|dgram|undici)['"]/);
    expect(src).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|WebSocket|electron/);
  });
});
