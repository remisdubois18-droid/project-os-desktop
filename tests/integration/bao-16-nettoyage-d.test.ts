/**
 * BAO-16, nettoyage des textes, lot D (D-274, CH-245 ; UC-03) : nom du fichier d'une sauvegarde programmée. Le nom de
 * l'espace passe par la règle des noms de fichiers (`withoutInvisibleChars` de `capture.ts`), après regroupement des blancs.
 * Seules les **nouvelles** sauvegardes changent de nom : une sauvegarde inscrite avant, dont le nom porte un caractère
 * invisible, reste tournée (la rotation suit l'état, et sa garde `CONTROL_OR_RESERVED` ne change pas).
 *
 * Aucun caractère invisible brut dans ce fichier (B1) : toujours un échappement ; le dernier essai le contrôle.
 */
import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { VaultManager } from '../../src/backend/app/vault';
import { runScheduleTick, scheduledFileName } from '../../src/backend/modules/backup/schedule';
import { SCHEDULE_DIR, SCHEDULE_FILE } from '../../src/backend/modules/backup/schedule-store';
import { hasInvisibleChar } from '../../src/core/domain/text';
import { testEnv, type TestEnv } from '../helpers/backend';

/** Heure locale du poste : le nom porte l'heure locale, quel que soit le fuseau du processus. */
const AT = new Date(2026, 9, 23, 12, 0, 0, 0);
const SUFFIX = ' 2026-10-23 12h00m00 abcdefgh (programmée).posbackup';
const nameOf = (workspaceName: string) => scheduledFileName(workspaceName, 'abcdefgh', AT);

const MAN = '\u{1F468}';
const WOMAN = '\u{1F469}';
const GIRL = '\u{1F467}';
const ZWJ = '\u200D';

describe('nom d’une sauvegarde programmée : règle des noms de fichiers (lot D)', () => {
  it.each([
    ['tabulation', 'Mon\tEspace', 'Mon Espace de travail'],
    ['saut de ligne', 'Mon\nEspace', 'Mon Espace de travail'],
    ['retour chariot et saut de ligne', 'Mon\r\nEspace', 'Mon Espace de travail'],
    ['tabulation verticale et saut de page', 'Mon\u000B\u000CEspace', 'Mon Espace de travail'],
    ['U+2028', 'Mon\u2028Espace', 'Mon Espace de travail'],
    ['U+2029', 'Mon\u2029Espace', 'Mon Espace de travail'],
    ['U+FEFF', 'Mon\uFEFFEspace', 'Mon Espace de travail'],
    ['blancs mêlés, un seul espace', 'Mon \t\n\u2028 Espace', 'Mon Espace de travail'],
  ])('un blanc devient une espace, deux mots ne sont jamais collés : %s', (_label, workspaceName, expected) => {
    expect(nameOf(workspaceName)).toBe(expected + SUFFIX);
  });

  it.each([
    ['U+00AD (trait d’union conditionnel)', 'Projet\u00ADX', 'ProjetX'],
    ['U+061C (marque de direction arabe)', 'Projet\u061CX', 'ProjetX'],
    ['sélecteur de variante après une lettre', 'facture\uFE0F', 'facture'],
    ['sélecteur de variante en tête', '\uFE0Ffacture', 'facture'],
    ['étiquettes (U+E0041, U+E007F)', 'Projet\u{E0041}\u{E007F}X', 'ProjetX'],
    ['U+034F et U+3164 (ignorables)', 'Pro\u034Fjet\u3164X', 'ProjetX'],
    ['autre contrôle C0 (U+0001, U+001B)', 'Mon\u0001Esp\u001Bace', 'MonEspace'],
    ['moitié isolée d’une paire UTF-16', 'Projet\uD83DX', 'ProjetX'],
    ['rien ne reste : nom de repli', '\u200B\u00AD\uFEFF\t', 'Espace'],
    ['inversion d’affichage collée à un blanc', 'Projet \u202E\u00ADgnp.exe', 'Projet gnp.exe'],
  ])('un caractère invisible disparaît : %s', (_label, workspaceName, expected) => {
    expect(nameOf(workspaceName)).toBe(expected + SUFFIX);
  });

  it.each([
    ['inversion d’affichage et largeur nulle (essai de SAV-3)', 'Projet\u202Egnp.exe\u200B', 'Projetgnp.exe'],
    ['DEL', 'Pro\u007Fjet', 'Projet'],
    ['isolats et marques de direction', '\u2066Pro\u200Ejet\u2069\u200F', 'Projet'],
    ['liant sans chasse hors emoji', 'Pro\u200Djet', 'Projet'],
    ['NFC avant tout', 'Cafe\u0301', 'Café'],
    ['cœur et son sélecteur gardés', 'J’aime \u2764\uFE0F', 'J’aime \u2764\uFE0F'],
    ['espace insécable regroupée', 'Mon\u00A0\u00A0Espace', 'Mon Espace de travail'],
    ['caractères interdits sous Windows', 'a<b>:c', 'a_b__c'],
  ])('témoin, inchangé : %s', (_label, workspaceName, expected) => {
    expect(nameOf(workspaceName)).toBe(expected + SUFFIX);
  });

  it('une famille dans le nom de l’espace donne trois emoji, sans liant (règle des noms de fichiers, pas celle des libellés)', () => {
    const name = nameOf(`Famille ${MAN}${ZWJ}${WOMAN}${ZWJ}${GIRL}`);
    expect(name).toBe(`Famille ${MAN}${WOMAN}${GIRL}${SUFFIX}`);
    expect(Array.from(name.slice(0, name.indexOf(' 2026-')))).toEqual([...'Famille ', MAN, WOMAN, GIRL]);
  });

  it('longueur bornée après le nettoyage : les invisibles ne consomment pas la place du nom', () => {
    const long = nameOf(`${'\u00AD'.repeat(80)}${'x'.repeat(500)}`);
    expect(long.slice(0, long.indexOf(' '))).toBe('x'.repeat(60));
  });

  it('aucun nom rendu ne porte de caractère que la liste unique refuse, contrôles C1 et non-caractères compris (BAO-16-D13, FINITIONS-D280 F3)', () => {
    const hostile = ['Mon\tEspace', 'Projet\u00ADX', 'Projet\u061CX', 'facture\uFE0F', 'Projet\u{E0041}X', 'Projet\uD83DX', 'a\u202Eb\u2066c\u2069', `${MAN}${ZWJ}${WOMAN}`, '\uFFFEa', 'A\u0085B'];
    for (const workspaceName of hostile) expect(hasInvisibleChar(nameOf(workspaceName)), JSON.stringify(workspaceName)).toBe(false);
    // Règle des noms de fichiers (`portableFileName`) : contrôles C1 (U+0080 à U+009F) et non-caractères remplacés par `_`.
    expect(nameOf('A\u0085B')).toBe(`A_B${SUFFIX}`);
    expect(nameOf('\uFFFEa')).toBe(`_a${SUFFIX}`);
  });
});

describe('une sauvegarde inscrite avant, sous un nom qui porte U+00AD, est encore tournée (lot D)', () => {
  const PW = 'mot-de-passe-programme-secret-42';
  const DAY = 24 * 60 * 60_000;
  let env: TestEnv;
  afterEach(() => env?.cleanup());

  type Raw = { workspaces: Record<string, { files: Array<{ name: string }> }> };

  it('rotation N = 1 : l’ancienne (U+00AD dans son nom) est effacée, la nouvelle porte le nom nettoyé', async () => {
    env = testEnv();
    const vault = new VaultManager({ settingsDir: env.settingsDir, osStore: new MemorySecretStore(true) });
    const clock = { t: new Date(2026, 9, 5, 13, 0, 0).getTime() };
    const app = env.makeApp({ vault, clock: () => new Date(clock.t), desktop: false });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Projet\u00ADX' });
    const dest = join(env.root, 'cle-usb');
    mkdirSync(dest, { recursive: true });
    const settingsFile = join(env.settingsDir, SCHEDULE_DIR, SCHEDULE_FILE);
    await app.call('backup.scheduleSet', { destination: dest, rhythm: { kind: 'daily', time: '12:00' }, keep: 1, password: PW });

    clock.t += DAY;
    expect(await runScheduleTick(app)).toBe('ran');
    const first = (await app.call('backup.scheduleGet')).lastFileName!;
    expect(first.startsWith('ProjetX 2026-')).toBe(true);

    // La même sauvegarde, telle que la version d'avant le lot D l'aurait nommée et inscrite : U+00AD gardé dans le nom.
    const old = first.replace('ProjetX ', 'Projet\u00ADX ');
    renameSync(join(dest, first), join(dest, old));
    const data = JSON.parse(readFileSync(settingsFile, 'utf8')) as Raw;
    let renamed = 0;
    for (const entry of Object.values(data.workspaces)) for (const f of entry.files.filter((x) => x.name === first)) {
      f.name = old;
      renamed++;
    }
    expect(renamed).toBe(1);
    writeFileSync(settingsFile, JSON.stringify(data));
    expect(readdirSync(dest)).toEqual([old]);

    clock.t += DAY;
    expect(await runScheduleTick(app)).toBe('ran');
    const second = (await app.call('backup.scheduleGet')).lastFileName!;
    expect(second.startsWith('ProjetX 2026-')).toBe(true);
    expect(second).not.toBe(first);
    expect(readdirSync(dest)).toEqual([second]);
    expect((await app.call('history.list', { limit: 100 })).filter((e) => e.action === 'backup.pruned')).toHaveLength(1);
  });
});

describe('aucun caractère invisible brut (B1)', () => {
  /** Points de code de `source` que la liste unique refuse (tabulation et sauts de ligne admis : c'est un fichier source). */
  const rawInvisibles = (source: string) =>
    Array.from(source)
      .filter((c) => hasInvisibleChar(c, { tab: true, lineBreaks: true }))
      .map((c) => `U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`);

  it('cet essai', () => {
    expect(rawInvisibles(readFileSync('tests/integration/bao-16-nettoyage-d.test.ts', 'utf8'))).toEqual([]);
  });

  it('passage du lot D dans schedule.ts (du commentaire de la règle à la fin de `scheduledFileName`)', () => {
    const source = readFileSync('src/backend/modules/backup/schedule.ts', 'utf8');
    const start = source.lastIndexOf('/**', source.indexOf('(lot D, D-274, CH-245)'));
    const end = source.indexOf('/* ------------------------------------------------------------------ rotation');
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    expect(rawInvisibles(source.slice(start, end))).toEqual([]);
  });
});
