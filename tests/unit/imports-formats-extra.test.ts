/**
 * Lot R6 du chantier R (EC-45) : lectures vCard, MPX et XML de projet (MSPDI), écrites une seule fois et réutilisées
 * en lecture seule par L (aperçu) et M (CardDAV) (NOUVEAU-V7-10). Déclarations non branchées (NOUVEAU-V7-09).
 */
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FORMAT_INVENTORY } from '../../src/core/formats/inventory';
import { decodeBytes } from '../../src/core/imports/encoding';
import { IMPORTS_FORMATS_EXTRA } from '../../src/core/imports/formats-extra';
import { isMpx, mpxDate, parseMpx, PLANNING_LIMITS } from '../../src/core/imports/mpx';
import { isMspdi, isoDurationHours, mspdiResourceTable, mspdiTaskTable, parseMspdi } from '../../src/core/imports/mspdi';
import { MAX_VCARD_TEXT, parseVCards, unescapeVCard, vcardContact, vcardParts, vcardTable, VCARD_TABLE_HEADERS } from '../../src/core/imports/vcard';

describe('vCard (lecture commune, R6)', () => {
  const V4 = [
    'BEGIN:VCARD',
    'VERSION:4.0',
    'FN:Gaëlle Çelik',
    'N:Çelik;Gaëlle;;Dr;',
    'ORG:Ville d’exemple;Direction du numérique',
    'TITLE:Cheffe de projet',
    'EMAIL;TYPE=work:gaelle@example.org',
    'EMAIL;PREF=1:g.celik@example.org',
    'TEL;TYPE="work,voice";VALUE=uri:tel:+33-1-23-45-67-89',
    'ADR;TYPE=work:;Bât. B;12 rue de l’Exemple;Ville;;01000;France',
    'NOTE:Première ligne\\nSeconde\\, avec virgule\\; et point-virgule\\\\fin',
    ' suite repliée',
    'CATEGORIES:projet,numérique',
    'item1.EMAIL:perso@example.org',
    'item1.X-ABLabel:Perso',
    'PHOTO;ENCODING=b;TYPE=JPEG:QUJD',
    'UID:urn:uuid:1234',
    'END:VCARD',
  ].join('\r\n');

  it('lit une fiche 4.0 : repli, échappements, paramètres, structurées, préférence, groupes', () => {
    const r = parseVCards(V4);
    expect(r.issues).toEqual([]);
    expect(r.cards).toHaveLength(1);
    const card = r.cards[0]!;
    expect(card.version).toBe('4.0');
    const c = vcardContact(card);
    expect(c).toMatchObject({
      fullName: 'Gaëlle Çelik',
      familyName: 'Çelik',
      givenName: 'Gaëlle',
      organization: 'Ville d’exemple — Direction du numérique',
      title: 'Cheffe de projet',
      emails: ['g.celik@example.org', 'gaelle@example.org', 'perso@example.org'],
      phones: [{ value: '+33-1-23-45-67-89', types: ['work', 'voice'] }],
      addresses: ['Bât. B, 12 rue de l’Exemple, 01000 Ville, France'],
      note: 'Première ligne\nSeconde, avec virgule; et point-virgule\\finsuite repliée',
      uid: 'urn:uuid:1234',
      categories: ['projet', 'numérique'],
      binary: ['PHOTO'],
    });
    expect(card.properties.find((p) => p.group === 'item1' && p.name === 'EMAIL')).toBeDefined();
  });

  it('lit une fiche 2.1 : paramètres nus, quoted-printable UTF-8 et Latin-1, retour doux', () => {
    const text = [
      'BEGIN:VCARD',
      'VERSION:2.1',
      'N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Dupr=C3=A9;Z=C3=B6e',
      'FN;ENCODING=QUOTED-PRINTABLE;CHARSET=ISO-8859-1:Zo=EB Dupr=E9 =',
      'du Nord',
      'TEL;WORK;VOICE:01 23 45 67 89',
      'TEL;CELL:06 00 00 00 00',
      'EMAIL;INTERNET;PREF:zoe@example.org',
      'END:VCARD',
      'BEGIN:VCARD',
      'VERSION:3.0',
      'N:Martin;Alex;;;',
      'EMAIL;TYPE=INTERNET:alex@example.org',
      'END:VCARD',
    ].join('\n');
    const r = parseVCards(text);
    expect(r.issues).toEqual([]);
    const [zoe, alex] = r.cards.map(vcardContact);
    expect(zoe).toMatchObject({
      version: '2.1',
      familyName: 'Dupré',
      givenName: 'Zöe',
      fullName: 'Zoë Dupré du Nord',
      phones: [
        { value: '01 23 45 67 89', types: ['work', 'voice'] },
        { value: '06 00 00 00 00', types: ['cell'] },
      ],
      emails: ['zoe@example.org'],
    });
    // Sans FN : nom complet composé des parties de N, rien d'autre.
    expect(alex).toMatchObject({ fullName: 'Alex Martin', emails: ['alex@example.org'] });
  });

  it('signale sans ignorer en silence : propriété hors fiche, fin sans début, fiche non terminée', () => {
    const r = parseVCards(['FN:Orpheline', 'END:VCARD', 'BEGIN:VCARD', 'FN:Sans fin', 'sans deux-points'].join('\n'));
    expect(r.issues.map((i) => i.line)).toEqual([1, 2, 5, 3]);
    expect(r.cards.map((c) => vcardContact(c).fullName)).toEqual(['Sans fin']);
  });

  it('tableau d’import : une fiche = une ligne, en-têtes fixes, fiche vide signalée ; UTF-16 LE lu', () => {
    const text = `${V4}\r\nBEGIN:VCARD\r\nVERSION:3.0\r\nNOTE:rien\r\nEND:VCARD\r\n`;
    const bytes = new Uint8Array([0xff, 0xfe, ...Buffer.from(text, 'utf16le')]);
    const decoded = decodeBytes(bytes);
    expect(decoded.encoding).toBe('utf-16le');
    const table = vcardTable(parseVCards(decoded.text));
    expect(table.headers).toEqual([...VCARD_TABLE_HEADERS]);
    expect(table.rows).toHaveLength(2);
    expect(table.rows[0]!.cells.slice(0, 3)).toEqual(['Gaëlle Çelik', 'Çelik', 'Gaëlle']);
    expect(table.rows[0]!.cells[6]).toBe('g.celik@example.org');
    expect(table.rows[0]!.cells[7]).toBe('gaelle@example.org ; perso@example.org');
    expect(table.rows[1]!.issue).toContain('sans nom');
    expect(unescapeVCard('a\\,b\\;c\\nd\\\\e')).toBe('a,b;c\nd\\e');
    expect(vcardParts({ line: 1, group: null, name: 'N', params: {}, value: 'A\\;B;C' })).toEqual(['A;B', 'C']);
  });
});

describe('vCard : taille et temps de lecture (revue MC10-R-2)', () => {
  it('retour doux quoted-printable après une ligne repliée (mutation M19)', () => {
    const text = ['BEGIN:VCARD', 'VERSION:2.1', 'NOTE;ENCODING=QUOTED-PRINTABLE:d=C3=A9but', ' repli=C3=A9 =', 'suite', 'END:VCARD'].join('\r\n');
    const r = parseVCards(text);
    expect(r.issues).toEqual([]);
    expect(vcardContact(r.cards[0]!).note).toBe('débutreplié suite');
  });

  it('2 Mo de quoted-printable à retours doux lus en temps linéaire ; texte trop volumineux refusé sans lecture', () => {
    const line = 'NOTE;ENCODING=QUOTED-PRINTABLE:' + 'Caf=C3=A9 cr=C3=A8me ='.repeat(1);
    const soft = Array.from({ length: 90_000 }, () => 'Caf=C3=A9 cr=C3=A8me =').join('\r\n');
    const text = ['BEGIN:VCARD', 'VERSION:2.1', 'FN:Long', `${line}\r\n${soft}`, 'fin', 'END:VCARD'].join('\r\n');
    expect(text.length).toBeGreaterThan(2 * 1024 * 1024);
    const start = performance.now();
    const r = parseVCards(text);
    const ms = performance.now() - start;
    expect(r.issues).toEqual([]);
    expect(vcardContact(r.cards[0]!).note.startsWith('Café crème Café crème')).toBe(true);
    expect(ms).toBeLessThan(2000);
    const huge = parseVCards('x'.repeat(MAX_VCARD_TEXT + 1));
    expect(huge).toMatchObject({ cards: [], issues: [{ message: expect.stringContaining('trop volumineux') }] });
  });
});

describe('MPX (lecture commune, R6)', () => {
  const MPX = [
    'MPX,Microsoft Project for Windows,4.0,ANSI',
    '10,€,1,2,",","."',
    '12,1,0,8:00,/,:,am,pm,0,0',
    '30,Refonte de l’intranet,Ville d’exemple,Alex Martin',
    '40,Nom,Initiales,Identificateur unique',
    '41,1,2,49',
    '50,Alex Martin,AM,1',
    '50,"Prestataire, lot 1",PL,2',
    '60,Nom,Durée,Début,Fin,Prédécesseurs,% achevé,Jalon,Identificateur unique,Noms des ressources',
    '61,1,40,50,51,70,44,81,98,72',
    '70,Lancement,0d,15/10/26 08:00,15/10/26 08:00,,0%,Yes,1,',
    '70,"Étude, cadrage",5d,16/10/2026,22/10/2026,1,50%,No,2,"Alex Martin,Prestataire, lot 1"',
    '71,Note de l’étude',
    '70,Recette,3d,31/02/26,NA,2,0%,No,3,',
    '75,2,1,100',
  ].join('\r\n');

  it('lit en-tête, ordre des dates, tâches, ressources et notes ; dates converties ; date illisible signalée', () => {
    expect(isMpx(MPX)).toBe(true);
    const p = parseMpx(MPX);
    expect(p).toMatchObject({ program: 'Microsoft Project for Windows', version: '4.0', charset: 'ANSI', delimiter: ',', title: 'Refonte de l’intranet', dateOrder: 'DMY' });
    expect(p.tasks.fieldIds).toEqual([1, 40, 50, 51, 70, 44, 81, 98, 72, 14]);
    expect(p.tasks.table.headers).toEqual(['Nom', 'Durée', 'Début', 'Fin', 'Prédécesseurs', '% achevé', 'Jalon', 'Identificateur unique', 'Noms des ressources', 'Notes']);
    const rows = p.tasks.table.rows.map((r) => r.cells);
    expect(rows[0]).toEqual(['Lancement', '0d', '2026-10-15', '2026-10-15', '', '0%', 'Yes', '1', '', '']);
    expect(rows[1]).toEqual(['Étude, cadrage', '5d', '2026-10-16', '2026-10-22', '1', '50%', 'No', '2', 'Alex Martin,Prestataire, lot 1', 'Note de l’étude']);
    expect(rows[2]!.slice(2, 4)).toEqual(['31/02/26', '']); // 31 février : gardé tel quel et signalé ; NA → vide
    expect(p.issues.map((i) => i.message)).toEqual([expect.stringContaining('date illisible « 31/02/26 »')]);
    expect(p.resources.table.headers).toEqual(['Nom', 'Initiales', 'Identificateur unique']);
    expect(p.resources.table.rows.map((r) => r.cells[0])).toEqual(['Alex Martin', 'Prestataire, lot 1']);
  });

  it('sans libellés (60, 40) : libellés connus, sinon « Champ MPX n » ; tâche avant définition signalée', () => {
    const p = parseMpx(['MPX;Outil;1.0;ANSI', '70;Trop tôt', '61;1;50;999', '70;Tâche;10/15/26;x'].join('\n'));
    expect(p.delimiter).toBe(';');
    expect(p.dateOrder).toBe('MDY'); // défaut du format sans enregistrement 12
    expect(p.tasks.table.headers).toEqual(['Nom', 'Début', 'Champ MPX 999']);
    expect(p.tasks.table.rows[0]!.cells).toEqual(['Tâche', '2026-10-15', 'x']);
    expect(p.issues[0]!.message).toContain('avant la définition de ses champs');
  });

  it('MC18-L-5 : valeurs au-delà des champs déclarés annoncées dans `cut` (une fois) et sur la ligne', () => {
    const p = parseMpx(['MPX,Outil,4.0,ANSI', '61,1', '70,a,en trop,encore', '70,b,aussi', '70,c'].join('\n'));
    expect(p.tasks.table.rows.map((r) => r.cells)).toEqual([['a'], ['b'], ['c']]);
    expect(p.tasks.table.rows[0]!.issue).toBe('Ligne 3 : 2 valeur(s) hors des champs déclarés.');
    expect(p.cut).toEqual(['Ligne 3 : valeur(s) au-delà des champs déclarés ignorée(s) (et dans les tâches suivantes).']);
    // Valeurs d'un champ déclaré mais coupé par la borne : seule la coupure des champs est annoncée (pas de double signal).
    const q = parseMpx(['MPX,Outil,4.0,ANSI', '61,1,2', '70,a,b'].join('\n'), { ...PLANNING_LIMITS, maxFields: 1 });
    expect(q.cut).toEqual(['Ligne 2 : 2 champs déclarés ; seuls les 1 premiers sont lus.']);
    // MC19-R-6 : virgule finale ou identifiant invalide dans la définition : la valeur perdue est annoncée.
    for (const def of ['61,1,', '61,1,abc']) {
      const r = parseMpx(['MPX,Outil,4.0,ANSI', def, '70,a,perdue'].join('\n'));
      expect(r.tasks.table.rows[0]!.cells).toEqual(['a']);
      expect(r.cut).toEqual(['Ligne 3 : valeur(s) au-delà des champs déclarés ignorée(s) (et dans les tâches suivantes).']);
    }
  });

  it('dates : ordres, séparateurs, années sur deux ou quatre chiffres, jour de semaine en tête', () => {
    expect(mpxDate('10/15/26 8:00 AM', 'MDY')).toBe('2026-10-15');
    expect(mpxDate('Lun 15/10/2026', 'DMY')).toBe('2026-10-15');
    expect(mpxDate('2026-10-15', 'YMD', '-')).toBe('2026-10-15');
    expect(mpxDate('01/01/99', 'DMY')).toBe('1999-01-01');
    expect(mpxDate('29/02/25', 'DMY')).toBeNull();
    expect(mpxDate('15.10.26', 'DMY')).toBeNull();
    expect(parseMpx('pas un fichier').issues[0]!.message).toContain('en-tête MPX');
    expect(parseMpx('MPX|Outil').issues[0]!.message).toContain('non pris en charge');
  });
});

describe('XML de projet MSPDI (lecture commune, R6)', () => {
  const XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Project xmlns="http://schemas.microsoft.com/project">
  <Name>refonte.xml</Name>
  <Title>Refonte &amp; migration</Title>
  <Tasks>
    <Task><UID>0</UID><ID>0</ID><Name>Refonte</Name><Summary>1</Summary></Task>
    <Task><UID>1</UID><ID>1</ID><Name>Lancement</Name><OutlineLevel>1</OutlineLevel><OutlineNumber>1</OutlineNumber><WBS>1</WBS>
      <Start>2026-10-15T08:00:00</Start><Finish>2026-10-15T08:00:00</Finish><Duration>PT0H0M0S</Duration><Milestone>1</Milestone><Summary>0</Summary><PercentComplete>0</PercentComplete></Task>
    <Task><UID>2</UID><ID>2</ID><Name>Étude &lt;cadrage&gt;</Name><OutlineLevel>1</OutlineLevel><OutlineNumber>2</OutlineNumber>
      <Start>2026-10-16T08:00:00</Start><Finish>2026-10-22T17:00:00</Finish><Duration>PT40H0M0S</Duration><Milestone>0</Milestone><PercentComplete>50</PercentComplete>
      <Notes><![CDATA[Note <libre>]]></Notes>
      <PredecessorLink><PredecessorUID>1</PredecessorUID><Type>1</Type></PredecessorLink></Task>
    <Task><UID>3</UID><ID>3</ID><Name>Recette</Name><Duration>PT24H0M0S</Duration>
      <PredecessorLink><PredecessorUID>2</PredecessorUID><Type>3</Type></PredecessorLink></Task>
    <Task><UID>4</UID><ID>4</ID><IsNull>1</IsNull></Task>
  </Tasks>
  <Resources>
    <Resource><UID>0</UID><ID>0</ID></Resource>
    <Resource><UID>1</UID><ID>1</ID><Name>Alex Martin</Name><Initials>AM</Initials><Group>DSI</Group><EmailAddress>alex@example.org</EmailAddress></Resource>
  </Resources>
  <Assignments>
    <Assignment><UID>1</UID><TaskUID>2</TaskUID><ResourceUID>1</ResourceUID></Assignment>
    <Assignment><UID>2</UID><TaskUID>3</TaskUID><ResourceUID>-65535</ResourceUID></Assignment>
  </Assignments>
</Project>`;

  it('lit tâches, ressources, affectations et liens ; ignore la tâche du projet et les tâches vides', () => {
    expect(isMspdi(XML)).toBe(true);
    const p = parseMspdi(XML);
    expect(p.issues).toEqual([]);
    expect(p).toMatchObject({ name: 'refonte.xml', title: 'Refonte & migration' });
    expect(p.tasks.map((t) => t.uid)).toEqual(['1', '2', '3']);
    expect(p.tasks[0]).toMatchObject({ name: 'Lancement', start: '2026-10-15', finish: '2026-10-15', durationHours: 0, milestone: true, summary: false, percentComplete: 0 });
    expect(p.tasks[1]).toMatchObject({ name: 'Étude <cadrage>', durationHours: 40, notes: 'Note <libre>', predecessors: [{ uid: '1', type: 'FS' }], resourceNames: ['Alex Martin'] });
    expect(p.tasks[2]).toMatchObject({ start: null, predecessors: [{ uid: '2', type: 'SS' }], resourceNames: [] });
    expect(p.resources).toEqual([{ uid: '1', id: '1', name: 'Alex Martin', initials: 'AM', group: 'DSI', email: 'alex@example.org' }]);
    const table = mspdiTaskTable(p);
    expect(table.rows.map((r) => r.cells[12])).toEqual(['', '1', '2SS']);
    expect(table.rows[1]!.cells.slice(6, 10)).toEqual(['2026-10-16', '2026-10-22', '40', 'Non']);
    expect(mspdiResourceTable(p).rows[0]!.cells[2]).toBe('Alex Martin');
  });

  it('refuse sans lever d’exception : XML illisible, autre racine, DTD, imbrication excessive', () => {
    expect(parseMspdi('<Project><Name>x</Project>').issues[0]!.message).toContain('illisible');
    expect(parseMspdi('<Autre/>').issues[0]!.message).toContain('racine « Autre »');
    expect(parseMspdi('<!DOCTYPE p [<!ENTITY x "y">]><Project/>').issues[0]!.message).toContain('illisible');
    expect(parseMspdi(`${'<a>'.repeat(300)}${'</a>'.repeat(300)}`).issues[0]!.message).toContain('structure anormale');
    expect(isMspdi('<Project/>')).toBe(false);
    // Entité numérique hors d'Unicode (revue MC10-R-1) : erreur lisible, aucune exception.
    const bad = parseMspdi('<Project xmlns="http://schemas.microsoft.com/project"><Name>&#x110000;</Name></Project>');
    expect(bad.issues[0]!.message).toContain('hors d’Unicode');
    const badTask = parseMspdi('<Project><Tasks><Task><UID>1</UID><Name>a&#99999999;</Name></Task></Tasks></Project>');
    expect(badTask).toMatchObject({ tasks: [], issues: [{ message: expect.stringContaining('illisible') }] });
    // Mutation M20 : l'entité invalide arrive après une tâche valable ; aucun projet partiel n'est rendu.
    const partial = parseMspdi(
      '<Project xmlns="http://schemas.microsoft.com/project"><Name>p</Name><Tasks><Task><UID>1</UID><Name>Valable</Name></Task><Task><UID>2</UID><Name>x&#x110000;</Name></Task></Tasks></Project>',
    );
    expect(partial).toMatchObject({ name: '', tasks: [], resources: [], issues: [{ message: expect.stringContaining('hors d’Unicode') }] });
  });

  it('durées ISO 8601 en heures', () => {
    expect(isoDurationHours('PT8H30M0S')).toBe(8.5);
    expect(isoDurationHours('P1DT2H')).toBe(26);
    expect(isoDurationHours('PT')).toBeNull();
    expect(isoDurationHours('8h')).toBeNull();
  });
});

describe('déclarations à brancher par la coordination (NOUVEAU-V7-09)', () => {
  it('visent des clés de l’inventaire ; chaque case couverte cite un test d’intégration existant', () => {
    for (const d of IMPORTS_FORMATS_EXTRA) {
      expect(FORMAT_INVENTORY.some((f) => f.key === d.format)).toBe(true);
      for (const op of Object.values(d.operations)) {
        expect(op.state).toBe('covered');
        if (op.state === 'covered') for (const proof of op.proofs) expect(existsSync(proof)).toBe(true);
      }
    }
  });
});
