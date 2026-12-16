/**
 * Mission 4 de L, part de L dans FMT-6 : lecteurs en lecture seule des formats importés comme pièce
 * (`backend/modules/documents/readers.ts`, `core/documents/mail.ts`) : texte d'aperçu, refus expliqués, bornes.
 */
import { closeSync, existsSync, ftruncateSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { MAX_SOURCE_CUTS_SHOWN, mpxParagraphs, mspdiParagraphs, PLANNING_TEXT_LIMITS, planningParagraphs, READERS, readerFor } from '../../src/backend/modules/documents/readers';
import { PLANNING_LIMITS } from '../../src/core/imports/mpx';
import { MAX_DOCUMENT_BYTES } from '../../src/backend/modules/documents/package';
import { readOne, snapshotOne } from '../../src/backend/modules/documents/one';
import { decodeHeader, htmlText, MAX_MAIL_DEPTH, parseMail } from '../../src/core/documents/mail';
import { FORMAT_INVENTORY } from '../../src/core/formats/inventory';
import { PIECES_FORMATS } from '../../src/core/formats/pieces';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { MOTIF_LECTEUR_ONE, lecteurOnePret } from '../helpers/exigence-composants.mjs';

// US-025 : sur Linux x64 sans lecteur préparé (clone propre), l'essai du vrai lecteur s'ignore avec son motif.
const lecteurAbsent = process.platform === 'linux' && process.arch === 'x64' && !lecteurOnePret();

const dir = mkdtempSync(join(tmpdir(), 'formats-pieces-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const c = (name: string) => join(CORPUS_DIR, 'pieces', name);
const read = (file: string) => readerFor(file)!.paragraphs(file);

function errorOf(fn: () => unknown): (Error & { code?: string }) | undefined {
  try {
    fn();
  } catch (e) {
    return e as Error & { code?: string };
  }
  return undefined;
}

describe('lecteurs : chaque déclaration a son lecteur (et ses extensions)', () => {
  it('correspondance lecteurs synchrones et ONE asynchrone ↔ déclarations', () => {
    const asynchronous = PIECES_FORMATS.filter((declaration) => declaration.format === 'one');
    expect(asynchronous).toHaveLength(1);
    expect(readerFor('section.one')).toBeUndefined();
    expect(new Set([...READERS.flatMap((r) => r.declarations), ...asynchronous])).toEqual(new Set(PIECES_FORMATS));
    for (const r of READERS) {
      expect(r.declarations.map((d) => d.format)).toEqual([r.format]);
      const inventory = FORMAT_INVENTORY.find((f) => f.key === r.format)!.extensions;
      for (const ext of r.extensions) expect(inventory, r.format).toContain(ext);
    }
    expect(FORMAT_INVENTORY.find((format) => format.key === 'one')!.extensions).toContain('.one');
  });

  it.skipIf(lecteurAbsent)(`ONE passe par le vrai lecteur asynchrone, qualifié sous Linux x64 et Windows x64${lecteurAbsent ? ` — ignoré : ${MOTIF_LECTEUR_ONE}` : ''}`, async () => {
    const path = join(CORPUS_DIR, 'one', 'probe.one');
    const source = snapshotOne(path);
    const pending = readOne(source);
    expect(pending).toBeInstanceOf(Promise);
    // D-341 : lecteur actif sous Linux x64 (natif) et Windows x64 (WebAssembly) ; ailleurs, plateforme non qualifiée.
    const cible = `${process.platform}-${process.arch}`;
    if (cible !== 'linux-x64' && cible !== 'win32-x64') {
      await expect(pending).rejects.toMatchObject({ code: 'UNSUPPORTED', details: { one: { reason: 'UNSUPPORTED_PLATFORM' } } });
      return;
    }
    if (cible === 'win32-x64' && !existsSync(join(process.env.PROJECT_OS_ONE_DIR ? resolve(process.env.PROJECT_OS_ONE_DIR) : join(process.cwd(), 'build', 'one', 'win32-x64'), 'manifest.json'))) {
      await expect(pending).rejects.toMatchObject({ code: 'UNSUPPORTED', details: { one: { reason: 'COMPONENT_MISSING' } } });
      return;
    }
    const result = await pending;
    expect(result.paragraphs).toEqual(['Sonde fictive', 'Été à vélo — 42.']);
    expect(result.content.bytes).toEqual(source.bytes);
    expect(result.content.sha256).toBe(source.sha256);
    expect(result.one).toEqual({
      fidelity: 'F1', pages: [{ index: 0, level: 0, paragraphStart: 0, paragraphCount: 2 }],
      losses: [{ kind: 'RICH_FORMATTING_NOT_RENDERED', count: 1 }],
    });
    expect(readFileSync(path)).toEqual(source.bytes);
  });
});

describe('texte des formats importés comme pièce', () => {
  it('XML Word 2003 : paragraphes, tabulation, saut de ligne, cellule (formats:wordxml:import, formats:wordxml:preview)', () => {
    expect(read(c('compte-rendu.xml'))).toEqual(['Compte rendu — comité', 'Décision :\tvalider la phase\nsuite', 'Cellule A']);
    const other = join(dir, 'autre.xml');
    writeFileSync(other, '<?xml version="1.0"?><racine><w:p xmlns:w="x"/></racine>');
    expect(errorOf(() => read(other))).toMatchObject({ code: 'VALIDATION', message: 'Ce fichier n’est pas un document XML Word 2003 (.xml) exploitable.', details: { detail: expect.stringContaining('racine « racine »') } });
  });

  it('message .eml : en-têtes décodés, texte brut préféré au HTML, pièce jointe listée jamais ouverte (formats:msg:import, formats:msg:preview)', () => {
    expect(read(c('message.eml'))).toEqual([
      'De : Camille Martin <camille@exemple.invalid>',
      'À : equipe@exemple.invalid',
      'Date : Tue, 30 Sep 2026 10:00:00 +0200',
      'Objet : Compte rendu du comité',
      '',
      'Bonjour,',
      '',
      'Le comité a validé la phase 2.',
      '',
      'Pièces jointes (jamais ouvertes) : compte-rendu.pdf (application/pdf, 15 octets)',
    ]);
  });

  it('message Outlook .msg : même aperçu qu’un .eml (fichier composé OLE lu en lecture seule) ; refus expliqués (formats:msg:import, formats:msg:preview)', () => {
    expect(read(c('message.msg'))).toEqual([
      'De : Camille Martin <camille@exemple.invalid>',
      'À : Équipe projet',
      'Date : 2026-09-30 08:00:00 UTC',
      'Objet : Compte rendu du comité',
      '',
      'Bonjour,',
      '',
      'Le comité a validé la phase 2.',
      '',
      'Pièces jointes (jamais ouvertes) : compte-rendu.pdf (application/pdf, 15 octets)',
    ]);
    const bad = join(dir, 'faux.msg');
    writeFileSync(bad, 'pas un fichier composé');
    expect(errorOf(() => read(bad))).toMatchObject({ code: 'VALIDATION', message: 'Ce fichier n’est pas un message Outlook (.msg) exploitable : signature absente.' });
    // Chaîne de secteurs en boucle : refus, jamais une boucle sans fin.
    const looped = Buffer.from(readFileSync(c('message.msg')));
    const fatSector = looped.readUInt32LE(0x4c);
    const dirStart = looped.readUInt32LE(0x30);
    looped.writeUInt32LE(dirStart, 512 + fatSector * 512 + dirStart * 4);
    const loop = join(dir, 'boucle.msg');
    writeFileSync(loop, looped);
    expect(errorOf(() => read(loop))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('chaîne de secteurs en boucle') });
  });

  it('message .eml : HTML seul réduit à son texte ; mots encodés adjacents ; nom RFC 2231 ; refus et bornes', () => {
    const html = parseMail(Buffer.from('Subject: Essai\r\nContent-Type: text/html; charset=utf-8\r\n\r\n<p>Un &amp; deux</p><script>x()</script><br>trois &#233;'));
    expect(html).toMatchObject({ subject: 'Essai', text: 'Un & deux\n\ntrois é', fromHtml: true });
    expect(decodeHeader('=?utf-8?q?Caf=C3=A9?= =?utf-8?b?IGNyw6htZQ==?=')).toBe('Café crème');
    expect(htmlText('<style>p{}</style>a<br/>b')).toBe('a\nb');
    const named = parseMail(Buffer.from("From: a\r\nContent-Type: multipart/mixed; boundary=b\r\n\r\n--b\r\nContent-Type: application/octet-stream\r\nContent-Disposition: attachment; filename*=utf-8''r%C3%A9sum%C3%A9.txt\r\n\r\nx\r\n--b--\r\n"));
    expect(named.attachments).toEqual([{ name: 'résumé.txt', type: 'application/octet-stream', bytes: 1 }]);
    expect(errorOf(() => parseMail(Buffer.from('pas un message')))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('aucun en-tête de message') });
    let nested = 'x';
    for (let k = MAX_MAIL_DEPTH + 2; k > 0; k--) nested = `Content-Type: multipart/mixed; boundary=b${k}\r\n\r\n--b${k}\r\n${nested}\r\n--b${k}--`;
    expect(errorOf(() => parseMail(Buffer.from(`From: a\r\n${nested}`)))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('parties imbriquées sur plus de 16 niveaux') });
  });

  it('dessin ODF (paquet et à plat) : texte de chaque page (formats:odg:import, formats:odg:preview)', () => {
    expect(read(c('organisation.odg'))).toEqual(['Page « Organisation »', 'Direction', 'Service projet']);
    expect(read(c('plan.fodg'))).toEqual(['Page « Plan »', 'Salle A']);
    const wrong = join(dir, 'faux.odg');
    writeFileSync(wrong, 'pas une archive');
    expect(errorOf(() => read(wrong))).toMatchObject({ code: 'VALIDATION', message: 'Ce fichier n’est pas un dessin ODF (.odg, .otg, .fodg) exploitable.' });
  });

  it('formule ODF : annotation StarMath (formats:odf:import, formats:odf:preview)', () => {
    expect(read(c('formule.odf'))).toEqual(['E = m c^2']);
  });

  it('planning MPX et XML de projet (lecture unique de l’import, chantier R) : tâches et ressources (formats:mpp:preview)', () => {
    expect(read(c('planning.mpx'))).toEqual([
      'Projet : Refonte intranet',
      'Tâches (2)',
      'Nom : Étude préalable ; Début : 2026-10-16 ; Fin : 2026-10-22 ; Noms des ressources : Camille Martin',
      'Nom : Recette ; Début : 2026-11-02 ; Fin : 2026-11-06',
      'Ressources (1)',
      'Nom : Camille Martin ; Initiales : CM',
    ]);
    const xml = read(c('planning-projet.xml'));
    expect(xml[0]).toBe('Projet : Refonte intranet');
    expect(xml.join('\n')).toContain('Étude préalable');
    expect(xml.join('\n')).toContain('Camille Martin');
    const bad = join(dir, 'faux.mpx');
    writeFileSync(bad, 'pas un planning');
    expect(errorOf(() => read(bad))).toMatchObject({ code: 'VALIDATION', message: 'Ce fichier n’est pas un planning MPX exploitable : il ne commence pas par un en-tête MPX.' });
  });

  it('planning : garde-fous (XML de projet illisible, MPX sans table de tâches, taille) (MC13-L-2)', () => {
    const broken = join(dir, 'casse.xml');
    writeFileSync(broken, '<?xml version="1.0"?><Project xmlns="http://schemas.microsoft.com/project"><Tasks><Task><Name>A</Name></Tasks></Project>');
    expect(errorOf(() => read(broken))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Ce fichier n’est pas un XML de projet exploitable : /) });
    const headOnly = join(dir, 'entete.mpx');
    writeFileSync(headOnly, 'MPX,Microsoft Project for Windows,4.0,ANSI\r\n30,Refonte\r\n', 'latin1');
    expect(errorOf(() => read(headOnly))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Ce fichier n’est pas un planning MPX exploitable : (?!il ne commence)/) });
    // Fichier creux (rien d'écrit sur le disque) d'un octet de plus que la borne : refusé avant toute lecture.
    const huge = join(dir, 'enorme.mpx');
    writeFileSync(huge, 'MPX,Microsoft Project for Windows,4.0,ANSI\r\n', 'latin1');
    const fd = openSync(huge, 'r+');
    ftruncateSync(fd, MAX_DOCUMENT_BYTES + 1);
    closeSync(fd);
    expect(errorOf(() => read(huge))).toMatchObject({ code: 'VALIDATION', message: 'Le fichier dépasse la taille maximale de 50 Mo.' });
  });

  it('planning MPX piégé (libellés de colonne longs) : texte borné, coupure signalée (MC13-L-1)', () => {
    // 2 000 caractères de libellé × 4 colonnes × 20 000 tâches : sans borne, plus de 160 millions de caractères.
    const label = (k: number) => `${'L'.repeat(1999)}${k}`;
    const lines = ['MPX,Microsoft Project for Windows,4.0,ANSI', '30,Piège', `60,${[1, 2, 3, 4].map(label).join(',')}`, '61,1,2,3,4'];
    for (let i = 0; i < 20_000; i++) lines.push('70,a,a,a,a');
    const trap = join(dir, 'piege.mpx');
    writeFileSync(trap, lines.join('\r\n'), 'latin1');
    const out = read(trap);
    // Longueur totale bornée (plus le « … » d'une ligne coupée), hors les deux lignes de coupure (en tête et en fin).
    expect(out.slice(1, -1).reduce((n, p) => n + p.length, 0)).toBeLessThanOrEqual(PLANNING_TEXT_LIMITS.totalChars + 1);
    expect(out[3]).toBe([1, 2, 3, 4].map(() => `${'L'.repeat(200)}… : a`).join(' ; '));
    expect(out[0]).toMatch(/^Aperçu tronqué \(Tâches : texte arrêté à 5\s000\s000 caractères\)\.$/);
    expect(out.at(-1)).toBe(out[0]);
  });

  it('XML de projet piégé (nom de ressource long affecté à de nombreuses tâches) : texte borné, coupure signalée (MC14-L-2)', () => {
    // Nom de 5 000 caractères recopié dans 2 000 tâches par la lecture de l'import : sans borne, 10 millions de caractères.
    const name = 'R'.repeat(5_000);
    const tasks = Array.from({ length: 2_000 }, (_, i) => `<Task><UID>${i + 1}</UID><ID>${i + 1}</ID><Name>t${i}</Name></Task>`).join('');
    const assignments = Array.from({ length: 2_000 }, (_, i) => `<Assignment><TaskUID>${i + 1}</TaskUID><ResourceUID>1</ResourceUID></Assignment>`).join('');
    const trap = join(dir, 'piege-projet.xml');
    writeFileSync(
      trap,
      `<?xml version="1.0" encoding="UTF-8"?><Project xmlns="http://schemas.microsoft.com/project"><Title>Piège</Title><Tasks>${tasks}</Tasks>` +
        `<Resources><Resource><UID>1</UID><ID>1</ID><Name>${name}</Name></Resource></Resources><Assignments>${assignments}</Assignments></Project>`,
    );
    const out = read(trap);
    expect(out.slice(1, -1).reduce((n, p) => n + p.length, 0)).toBeLessThanOrEqual(PLANNING_TEXT_LIMITS.totalChars + 1);
    expect(out[0]).toMatch(/^Aperçu tronqué \(Tâches : texte arrêté à 5\s000\s000 caractères\)\.$/);
    expect(out[1]).toBe('Projet : Piège');
    expect(out.at(-1)).toBe(out[0]);
  });

  it('planning : bornes du nombre de lignes et de la longueur totale, coupure en tête et en dernier paragraphe (MC13-L-1, MC14-L-3)', () => {
    const table = (n: number) => ({
      headers: ['Nom'],
      headerLine: 1,
      rows: Array.from({ length: n }, (_, i) => ({ line: i + 2, cells: [`T${i}`], issue: null })),
      emptyLines: 0,
      issues: [],
    });
    const limits = { labelChars: 5, rowsPerTable: 3, totalChars: 1_000 };
    expect(planningParagraphs('P', table(5), table(2), limits)).toEqual([
      'Aperçu tronqué (Tâches : 3 premières lignes sur 5).',
      'Projet : P', 'Tâches (5)', 'Nom : T0', 'Nom : T1', 'Nom : T2', 'Ressources (2)', 'Nom : T0', 'Nom : T1',
      'Aperçu tronqué (Tâches : 3 premières lignes sur 5).',
    ]);
    const small = { labelChars: 5, rowsPerTable: 100, totalChars: 40 };
    expect(planningParagraphs('P', table(5), table(2), small)).toEqual([
      'Aperçu tronqué (Tâches : texte arrêté à 40 caractères).',
      'Projet : P', 'Tâches (5)', 'Nom : T0', 'Nom : T1', 'Nom …',
      'Aperçu tronqué (Tâches : texte arrêté à 40 caractères).',
    ]);
    // Une ligne plus longue que le reste du budget est coupée, pas rejetée (MC14-L-3) ; une ligne d'un million de
    // colonnes n'est jamais assemblée entière.
    let accessed = 0;
    const cells = new Proxy(Array.from({ length: 1_000_000 }, () => 'v'), {
      get: (t, k, r) => {
        if (typeof k === 'string' && /^\d+$/.test(k)) accessed++;
        return Reflect.get(t, k, r) as unknown;
      },
    });
    const wide = { headers: Array.from({ length: 1_000_000 }, (_, k) => `C${k}`), headerLine: 1, rows: [{ line: 2, cells, issue: null }], emptyLines: 0, issues: [] };
    const cut = planningParagraphs('P', wide, table(0), { labelChars: 5, rowsPerTable: 100, totalChars: 60 });
    expect(cut.slice(1, -1)).toEqual(['Projet : P', 'Tâches (1)', `${'C0 : v ; C1 : v ; C2 : v ; C3 : v ; C4 : v ; C5 : v'.slice(0, 40)}…`]);
    expect(cut[0]).toBe('Aperçu tronqué (Tâches : texte arrêté à 60 caractères).');
    expect(accessed).toBeLessThan(20);
    // Sans dépassement : aucune ligne de coupure.
    expect(planningParagraphs('P', table(1), table(0), limits)).toEqual(['Projet : P', 'Tâches (1)', 'Nom : T0', 'Ressources (0)']);
  });

  describe('coupures de la lecture partagée de R annoncées en tête et en fin (MC15-L-1, MC16-R-1)', () => {
    const R = (o: Partial<typeof PLANNING_LIMITS>) => ({ ...PLANNING_LIMITS, ...o });
    const mpx = (lines: string[], o: Partial<typeof PLANNING_LIMITS> = {}) =>
      mpxParagraphs(['MPX,Microsoft Project for Windows,4.0,ANSI', '30,P', ...lines].join('\r\n'), R(o));
    const xml = (body: string, o: Partial<typeof PLANNING_LIMITS> = {}) =>
      mspdiParagraphs(`<?xml version="1.0"?><Project xmlns="http://schemas.microsoft.com/project"><Title>X</Title>${body}</Project>`, R(o));
    const tasks = (n: number) => `<Tasks>${Array.from({ length: n }, (_, i) => `<Task><UID>${i + 1}</UID><ID>${i + 1}</ID><Name>t${i}</Name></Task>`).join('')}</Tasks>`;
    /** Annonce en tête, identique en fin ; rend le texte entre les deux. */
    /** `notice` : texte exact, ou motif quand seule l'annonce de L est vérifiée (formulation de R libre, MC17-L-1). */
    const announced = (out: string[], notice: string | RegExp) => {
      if (typeof notice === 'string') expect(out[0]).toBe(`Aperçu tronqué (${notice}).`);
      else expect(out[0]).toMatch(notice);
      expect(out.at(-1)).toBe(out[0]);
      return out.slice(1, -1);
    };

    it.each([
      ['lignes', ['60,Nom', '61,1', '70,a', '70,b', '70,c', '70,d'], { maxRows: 3 }, "lecture : Ligne 8 : plus de 3 tâches ; la lecture de cette table s’arrête ici (notes suivantes ignorées)", 'Tâches (3 lues)'],
      ['champs', ['60,Nom,Début,Fin', '61,1,50,51', '70,a,1,2'], { maxFields: 2 }, 'lecture : Ligne 4 : 3 champs déclarés ; seuls les 2 premiers sont lus ; lecture : Ligne 5 : date illisible « 1 » (Début), gardée telle quelle', 'Tâches (1 lue)'],
      ['plafond de valeurs', ['60,Nom,Début', '61,1,50', '70,a,b', '70,c,d', '70,e,f'], { maxCells: 3 }, "lecture : Ligne 6 : plus de 3 valeurs lues ; la lecture des tables s’arrête ici (notes suivantes ignorées) ; lecture : Ligne 5 : date illisible « b » (Début), gardée telle quelle", 'Tâches (1 lue)'],
      ['texte trop long', ['60,Nom', '61,1', '70,abcdefghijklmnop'], { maxValueChars: 10 }, 'lecture : Ligne 5 : valeur de 16 caractères, au-delà de la limite de 10 caractères d’un texte ; coupée à la lecture', 'Tâches (1 lue)'],
      ['redéfinition', ['60,Nom', '61,1', '70,a', '61,1', '70,b'], {}, 'lecture : Ligne 6 : nouvelle définition des champs (enregistrement 61) ignorée ; la première définition est gardée', 'Tâches (2 lues)'],
      ['ligne vide', ['60,Nom', '61,1', '70,', '70,b'], {}, 'lecture : Ligne 5 : tâche vide ignorée (et les suivantes du même genre)', 'Tâches (1 lue)'],
    ] as const)('MPX, %s', (_k, lines, o, notice, count) => {
      expect(announced(mpx([...lines], o), notice)[1]).toBe(count);
    });

    it.each([
      ['lignes', tasks(5), { maxRows: 3 }, "lecture : Plus de 3 tâches : la lecture des tâches s’arrête là", 'Tâches (3 lues)'],
      ['budget de la table (mspdiTaskTable)', tasks(5), { maxTableChars: 20 }, 'lecture : Table des tâches : plus de 20 caractères ; seules les 2 premières tâches sont lues', 'Tâches (2 lues)'],
      ['texte trop long', '<Tasks><Task><UID>1</UID><ID>1</ID><Name>abcdefghijklmnopqrst</Name></Task></Tasks>', { maxValueChars: 10 }, /^Aperçu tronqué \(lecture : .*valeur de 20 caractères, au-delà de la limite de 10 caractères.*\)\.$/u, 'Tâches (1 lue)'],
      [
        'liste des ressources (mspdiTaskTable)',
        `${tasks(1)}<Resources>${[1, 2, 3].map((i) => `<Resource><UID>${i}</UID><ID>${i}</ID><Name>Ressource${i}</Name></Resource>`).join('')}</Resources><Assignments>${[1, 2, 3].map((i) => `<Assignment><TaskUID>1</TaskUID><ResourceUID>${i}</ResourceUID></Assignment>`).join('')}</Assignments>`,
        { maxValueChars: 15 },
        'lecture : Tâche 1 : liste des ressources (3 éléments) coupée à 15 caractères',
        'Tâches (1 lue)',
      ],

    ] as const)('XML de projet, %s', (_k, body, o, notice, count) => {
      expect(announced(xml(body, o), notice)[1]).toBe(count);
    });

    it('coupure de R et coupure de L ensemble ; au-delà de cinq coupures de R, les suivantes sont comptées', () => {
      const lines = ['60,Nom', '61,1'];
      for (let i = 0; i < 8; i++) lines.push(`70,${'x'.repeat(20)}${i}`);
      const out = mpx(lines, { maxValueChars: 10 });
      expect(MAX_SOURCE_CUTS_SHOWN).toBe(5);
      expect(out[0]).toMatch(/^Aperçu tronqué \((lecture : Ligne \d+ : valeur de 21 caractères[^;]+; coupée à la lecture ; ){5}et 3 autres coupures de la lecture\)\.$/);
      // Sans coupure de R : compte simple, aucune annonce.
      expect(mpx(['60,Nom', '61,1', '70,a'])).toEqual(['Projet : P', 'Tâches (1)', 'Nom : a']);
    });

    it('coupure qui arrête une table montrée en premier, même après plus de cinq coupures de valeur ; trouvée dans le texte (MC17-L-4)', () => {
      // Six noms trop longs (coupures de valeur) puis le budget de la table des tâches (coupure qui arrête la table).
      const body = `<Tasks>${Array.from({ length: 6 }, (_, i) => `<Task><UID>${i + 1}</UID><ID>${i + 1}</ID><Name>${'x'.repeat(30)}${i}</Name></Task>`).join('')}</Tasks>`;
      const out = xml(body, { maxValueChars: 10, maxTableChars: 20 });
      expect(out[0]).toMatch(/^Aperçu tronqué \(lecture : Table des tâches : plus de 20 caractères ; seules les \d+ premières tâches sont lues ; lecture : /u);
      expect(out[0]).toMatch(/ et \d+ autres? coupures? de la lecture\)\.$/u);
      expect(out.join('\n')).toContain('Table des tâches');
    });

    it('fichier réel aux bornes par défaut : nom de tâche de plus de 100 000 caractères annoncé (lu par le lecteur des pièces)', () => {
      const file = join(dir, 'long-nom.mpx');
      writeFileSync(file, ['MPX,Microsoft Project for Windows,4.0,ANSI', '30,P', '60,Nom', '61,1', `70,${'n'.repeat(100_001)}`].join('\r\n'), 'latin1');
      const out = read(file);
      expect(out[0]).toMatch(/^Aperçu tronqué \(lecture : Ligne 5 : valeur de 100\D?001 caractères, au-delà de la limite de 100\D?000 caractères d’un texte ; coupée à la lecture\)\.$/u);
      expect(out[2]).toBe('Tâches (1 lue)');
    });
  });

  it('diagramme Visio : texte des formes, page par page (formats:vsdx:import, formats:vsdx:preview)', () => {
    expect(read(c('processus.vsdx'))).toEqual(['Page 1', 'Demande', 'Analyse & cadrage', 'Page 2', 'Mise en service']);
    expect(readerFor('schema.vsd')).toBeUndefined();
  });
});
