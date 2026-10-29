/** F2 étape 1 — noyau pur de la liste : compatibilité des versions, texte d'affichage, noms listables, état d'une entrée. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LIST_MAX_ENTRIES, LIST_MAX_FILES, LIST_TIMEOUT_MS, PROJECT_FILES_DIR, PROJECT_FILE_LIMITS, type ProjectFileHeader } from '../../src/core/contracts/project-file';
import { displayText, isListableName, listEntryState, listFailureState, migrationSides } from '../../src/core/domain/project-file';

describe('F2 — constantes du dossier réservé et de la liste', () => {
  it('nom du dossier réservé : minuscules sans accent ni espace, jamais un identifiant ni « modeles »', () => {
    expect(PROJECT_FILES_DIR).toBe('projets-partages');
    expect(PROJECT_FILES_DIR).toMatch(/^[a-z][a-z-]*$/);
    expect(PROJECT_FILES_DIR).not.toBe('modeles');
  });
  it('bornes de départ', () => {
    expect(LIST_MAX_ENTRIES).toBe(5000);
    expect(LIST_MAX_FILES).toBe(200);
    expect(LIST_TIMEOUT_MS).toBe(8000);
  });
});

describe('F2 — migrationSides (une seule règle, partagée avec verify.ts)', () => {
  it('même ensemble, ordre et doublons sans effet', () => {
    expect(migrationSides(['a', 'b'], ['b', 'a'])).toBe('same');
    expect(migrationSides(['a', 'a', 'b'], ['b', 'a', 'a'])).toBe('same');
    expect(migrationSides([], [])).toBe('same');
  });
  it('fichier plus récent, plus ancien, les deux', () => {
    expect(migrationSides(['a'], ['a', 'b'])).toBe('file-newer');
    expect(migrationSides(['a', 'b'], ['a'])).toBe('here-newer');
    expect(migrationSides(['a', 'c'], ['a', 'b'])).toBe('both');
    expect(migrationSides([], ['a'])).toBe('file-newer');
    expect(migrationSides(['a'], [])).toBe('here-newer');
  });
  it('verify.ts l’emploie et garde ses trois messages', () => {
    const src = readFileSync('src/backend/modules/projectfile/verify.ts', 'utf8');
    expect(src).toContain('migrationSides');
    expect(src).toContain('une version plus récente de Project OS que la vôtre');
    expect(src).toContain('une version plus ancienne de Project OS que la vôtre');
    expect(src).toContain('ne sont pas à la même version : mettez le logiciel à jour des deux côtés');
  });
});

describe('F2 — displayText', () => {
  it('retire les caractères de contrôle et de direction d’écriture', () => {
    expect(displayText('Dé\u0000mé\u0007na\u001bgement')).toBe('Déménagement');
    expect(displayText('a‮b‪c⁦d⁩e‎f‏g؜h')).toBe('abcdefgh');
    expect(displayText('x\u0085y\u007Fz')).toBe('xyz');
  });
  it('les balises ne sont pas interprétées : elles restent du texte inerte', () => {
    expect(displayText('<img src=x onerror=alert(1)>')).toBe('<img src=x onerror=alert(1)>');
  });
  it('blancs regroupés, bords retirés', () => {
    expect(displayText('  Mon \n\t projet  ')).toBe('Mon projet');
  });
  it('coupe à 120 unités de texte entières, sans couper une paire de substitution', () => {
    const long = displayText('😀'.repeat(500));
    expect(long).not.toMatch(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/);
    expect([...long].length).toBeLessThanOrEqual(120);
    expect(long.endsWith('…')).toBe(true);
    expect(displayText('a'.repeat(120))).toBe('a'.repeat(120));
    expect([...displayText('a'.repeat(121))].length).toBe(120);
    expect(displayText('x'.repeat(10_000)).length).toBeLessThanOrEqual(121);
  });
  it('moitié isolée d’une paire : retirée', () => {
    expect(displayText('a\ud83dB')).toBe('aB');
    expect(displayText('a\ude00B')).toBe('aB');
  });
  it('idempotent : f(f(x)) = f(x) sur un tirage de plusieurs centaines de milliers de chaînes', () => {
    const alphabet = ['a', 'Z', 'é', ' ', ' ', '\n', '\t', '\u0000', '\u0007', '‮', '⁦', '‏', '\ud83d', '\ude00', '😀', '<', '>', '.', '…', ' ', '́', 'x'];
    let seed = 123456789;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };
    for (let i = 0; i < 300_000; i++) {
      const len = Math.floor(rnd() * (i % 50 === 0 ? 400 : 30));
      let s = '';
      for (let j = 0; j < len; j++) s += alphabet[Math.floor(rnd() * alphabet.length)];
      const once = displayText(s);
      if (displayText(once) !== once) throw new Error(`non idempotent : ${JSON.stringify(s)}`);
    }
  });
});

describe('F2 — isListableName', () => {
  it('noms portables acceptés (casse de l’extension indifférente)', () => {
    for (const n of ['20261029-Demenagement-3fa91c2e.posprojet', 'Projet.posprojet', 'Projet.POSPROJET', 'é à ç.PosProjet', `${'a'.repeat(245)}.posprojet`]) expect(isListableName(n), n).toBe(true);
  });
  it('refusés : séparateurs, remontée, absolu, lecteur, flux, réservés, point ou espace final, longueur, nul, temporaire', () => {
    const bad = [
      'a/b.posprojet',
      'a\\b.posprojet',
      '../x.posprojet',
      '..\\x.posprojet',
      '/etc/x.posprojet',
      'C:x.posprojet',
      'a:b.posprojet',
      'x.posprojet:flux',
      'CON.posprojet',
      'nul.posprojet',
      'COM1.posprojet',
      'con .posprojet',
      'nom .posprojet',
      'nom..posprojet.',
      'nom.posprojet ',
      'nom.posprojet.',
      `${'a'.repeat(246)}.posprojet`,
      'a\u0000b.posprojet',
      'a\u001fb.posprojet',
      'x.posprojet.project-os-tmp',
      'x.project-os-tmp',
      '.posprojet',
      'x.txt',
      'x.exe',
      'x',
      '',
      '.',
      '..',
      'a*b.posprojet',
      'a?b.posprojet',
      'a|b.posprojet',
      'a\ud83db.posprojet',
      // Direction d'écriture et blancs trompeurs : un nom peut se faire passer pour un autre (extension déguisée).
      'gpj.\u202Eposprojet',
      'a\u2066b.posprojet',
      'a\u061cb.posprojet',
      'a\u200eb.posprojet',
      'a\u007fb.posprojet',
      'a\u0085b.posprojet',
    ];
    for (const n of bad) expect(isListableName(n), JSON.stringify(n)).toBe(false);
  });
});

const header = (bodyBytes: number): ProjectFileHeader =>
  ({
    format: 'project-os/project-file',
    formatVersion: 1,
    createdAt: '2026-10-29T10:00:00.000Z',
    createdBy: { id: 'u', name: 'Paul' },
    appVersion: '1',
    origin: { workspaceId: 'w', workspaceName: 'W' },
    project: { id: 'p', name: 'P', code: '', status: 'active', methodKey: 'k', methodVersion: '1' },
    schema: { migrations: [] },
    history: { events: 0, head: null },
    counts: {},
    body: { bytes: bodyBytes, sha256: 'a'.repeat(64) },
  }) as ProjectFileHeader;

describe('F2 — état d’une entrée de la liste', () => {
  it('ok : taille exacte en-tête + 1 + corps', () => {
    expect(listEntryState(100, header(500), 601)).toBe('ok');
  });
  it('incomplete : un octet de moins ou de plus', () => {
    expect(listEntryState(100, header(500), 600)).toBe('incomplete');
    expect(listEntryState(100, header(500), 602)).toBe('incomplete');
    expect(listEntryState(100, header(500), 101)).toBe('incomplete');
  });
  it('too-big : au-delà de la borne du fichier, sans autre examen', () => {
    expect(listEntryState(100, header(PROJECT_FILE_LIMITS.fileBytes), PROJECT_FILE_LIMITS.fileBytes + 200)).toBe('too-big');
    expect(listEntryState(100, header(10), PROJECT_FILE_LIMITS.fileBytes + 1)).toBe('too-big');
  });
  it('refus de lecture de l’en-tête → état', () => {
    expect(listFailureState('too_new')).toBe('too-new');
    expect(listFailureState('truncated')).toBe('incomplete');
    expect(listFailureState('not_project_file')).toBe('not-project-file');
    expect(listFailureState('hostile')).toBe('not-project-file');
    expect(listFailureState('altered')).toBe('not-project-file');
  });
});
