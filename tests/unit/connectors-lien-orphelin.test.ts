/**
 * Tranche CF-E1a (fiche `connecteurs-familles` v11, §2.11 et §3.2) — rapprochement sûr et références uniques, moteur seul
 * (`planSheetSync`, `settleReferences`, `settleCreations`, `explainCreationClashes`, `writtenDuplicateKeys`).
 *
 * Les états d'entrée reproduisent ceux des sondes à deux postes ou deux espaces (fiche, annexes I, J et K) :
 * - R1 et R2 : lien orphelin (objet retiré du poste par un réalignement), clé portée par plusieurs lignes ou par plusieurs
 *   liens vivants : aucune ligne de cette clé n'est rapprochée, ni recréée ; rien n'est écrit pour elle (U-Z1, U-Z2, U-D,
 *   U-H1, U-L, agenda entrant) ;
 * - R3 b : ligne sans lien dont la référence est celle d'un objet non relié, hors première synchronisation : rien d'écrit
 *   par défaut ; « Relier la ligne à cet objet » sur choix (I1, I2 ; I3 : première synchronisation inchangée) ;
 * - R3 d : référence de la forme des références Project OS de la méthode locale, sans objet ici : « à revoir » (I4, I5,
 *   I8 ; I6 : identifiant d'un autre outil, inchangé ; I7 : première synchronisation, avertissement) ;
 * - R3 h : création qui réécrirait un identifiant non vide, marquée pour la politique (`replacesId`) ;
 * - R4 : aucune référence écrite deux fois, calcul linéaire, ligne d'origine nommée (U-R, U-W, W-annulé, R4n) ;
 * - R5 : création bornée (une simulation ; R5n), motif sans « relier » ni « créer » (R9) ;
 * - R6 : `writtenDuplicateKeys` ;
 * - R9 : un message de ligne ne nomme que l'objet de sa ligne (R2 a, R3 d sans variantes).
 */
import { describe, expect, it } from 'vitest';
import type { SpreadsheetConfig } from '../../src/core/contracts/api/connectors';
import type { Item } from '../../src/core/contracts/entities';
import {
  explainCreationClashes,
  planSheetSync,
  settleCreations,
  settleReferences,
  writtenDuplicateKeys,
  type PlannedSheetRow,
  type SheetInput,
  type SheetLink,
} from '../../src/core/connectors';
import { csvLines, readCsvCell } from '../../src/core/domain/csv';
import { findType } from '../../src/core/domain/method-model';
import { readTable } from '../../src/core/imports';
import { simpleMethod } from '../../src/core/methods/builtin/simple';

const def = simpleMethod;
const action = findType(def, 'action')!;
const CONFIG: SpreadsheetConfig = { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] };
const item = (id: string, ref: string, title: string, over: Partial<Item> = {}): Item => ({
  id,
  projectId: 'p1',
  typeKey: 'action',
  ref,
  title,
  state: 'a_faire',
  fields: {},
  phase: null,
  origin: { kind: 'manual' },
  createdAt: '2026-09-01T00:00:00.000Z',
  createdBy: 'Bob',
  updatedAt: '2026-09-01T00:00:00.000Z',
  updatedBy: 'Bob',
  rev: 1,
  deletedAt: null,
  ...over,
});
const table = (rows: string[][], headers = ['Référence', 'Titre']) => {
  const t = readTable(csvLines([headers, ...rows]), ';');
  for (const r of t.rows) r.cells = r.cells.map(readCsvCell);
  return t;
};
const input = (over: Partial<SheetInput>): SheetInput => ({ def, type: action, config: CONFIG, table: null, items: [], links: [], first: false, choices: {}, projectWritable: true, fileName: 'suivi.csv', currentPhase: null, ...over });
const link = (itemId: string, rowKey: string, title: string): SheetLink => ({ itemId, rowKey, base: { title } });
const writes = (r: PlannedSheetRow) => !!(r.op || r.fileOp || r.linkOp);
const atLine = (rows: PlannedSheetRow[], line: number) => rows.find((r) => r.line === line)!;
/** Clés du fichier après application (lignes non réécrites : leur clé ; réécrites : la référence de l'objet). */
const finalKeys = (rows: PlannedSheetRow[], t: ReturnType<typeof table>) => {
  const byIndex = new Map(rows.filter((r) => r.fileIndex !== null).map((r) => [r.fileIndex!, r]));
  const keys = t.rows.map((row, i) => {
    const r = byIndex.get(i);
    if (r?.fileOp?.kind === 'remove') return null;
    return r?.fileOp && ((r.fileOp.kind === 'set' && r.fileOp.id) || r.fileOp.kind === 'fill') ? (r.ref ?? '(créé)') : row.cells[0]!.trim();
  });
  for (const r of rows) if (r.fileIndex === null && r.fileOp?.kind === 'fill') keys.push(r.ref);
  return keys.filter((k): k is string => !!k);
};
const dups = (keys: string[]) => keys.filter((k, i) => k !== '(créé)' && keys.indexOf(k) !== i);

const a1 = item('i-a1', 'A-1', 'Avant équipe');
/** Objet reçu du point dont la référence est devenue A-2 au réalignement (A-3 avant). */
const camille = item('i-cam', 'A-2', 'Créé sur A (X)', { createdBy: 'Camille' });
const bob = item('i-bob', 'A-2', 'Objet ordinaire de Bob');

describe('R1, R2 : lien orphelin et clé ambiguë', () => {
  it('U-Z1 : ligne orpheline A-2 et ligne A-3 de l’objet relié devenu A-2 → aucune réécriture vers A-2', () => {
    const t = table([['A-1', 'Avant équipe'], ['A-2', 'Créé par le connecteur sur B'], ['A-3', 'Créé sur A (X)']]);
    const plan = planSheetSync(input({ table: t, items: [a1, camille], links: [link('i-a1', 'A-1', 'Avant équipe'), link('i-bob-absent', 'A-2', 'Créé par le connecteur sur B'), link('i-cam', 'A-3', 'Créé sur A (X)')] }));
    expect(dups(finalKeys(plan.rows, t))).toEqual([]);
    expect(plan.rows.filter((r) => r.itemId === 'i-cam' && writes(r))).toEqual([]);
    expect(atLine(plan.rows, 3)).toMatchObject({ kind: 'new_in_file', status: 'signal', allowed: ['keep'], decision: 'keep', op: null, fileOp: null, linkOp: null });
    expect(atLine(plan.rows, 3).warnings[0]).toMatch(/^Ligne reliée à un objet qui n’est plus sur ce poste \(retiré par un réalignement\)/);
    expect(atLine(plan.rows, 4).warnings.join(' ')).toMatch(/A-2 figure déjà à la ligne 3 du fichier : rien n’est écrit pour cette ligne/);
  });

  it('U-Z2 : deux lignes A-2 (orpheline et objet relié) → aucune n’est rapprochée, l’objet n’est ni réécrit ni « disparu »', () => {
    const t = table([['A-1', 'Avant équipe'], ['A-2', 'Créé par le connecteur sur B'], ['A-2', 'Créé sur A (X)']]);
    const plan = planSheetSync(input({ table: t, items: [a1, camille], links: [link('i-a1', 'A-1', 'Avant équipe'), link('i-bob-absent', 'A-2', 'Créé par le connecteur sur B'), link('i-cam', 'A-2', 'Créé sur A (X)')] }));
    expect(plan.rows.filter((r) => r.op)).toEqual([]);
    expect(plan.rows.filter((r) => r.kind === 'missing_in_file')).toEqual([]);
  });

  it('U-D : doublon fait à la main (mode individuel) → les deux lignes en erreur, rien n’est écrit ; R9 : le message ne nomme pas l’objet relié', () => {
    const t = table([['A-1', 'Copie modifiée'], ['A-1', 'Avant équipe']]);
    const plan = planSheetSync(input({ table: t, items: [a1], links: [link('i-a1', 'A-1', 'Avant équipe')] }));
    expect(plan.rows.filter((r) => r.op || r.fileOp)).toEqual([]);
    expect(plan.rows.filter((r) => r.kind === 'missing_in_file' || r.kind === 'new_in_project')).toEqual([]);
    for (const line of [2, 3]) {
      const r = atLine(plan.rows, line);
      expect(r).toMatchObject({ status: 'error', itemId: null, allowed: [] });
      expect(r.errors).toEqual(['Référence « A-1 » en double : lignes 2, 3. Aucune de ces lignes n’est rapprochée d’un objet ; rien n’est écrit pour elles. Retirez ou corrigez les lignes en trop.']);
    }
    expect(JSON.stringify(plan.rows)).not.toContain('i-a1');
  });

  it('U-H1 : ligne orpheline A-2 et objet non relié A-2 → ni rapproché, ni ajouté au fichier', () => {
    const t = table([['A-1', 'Avant équipe'], ['A-2', 'Créé par le connecteur sur B']]);
    const plan = planSheetSync(input({ table: t, items: [a1, camille], links: [link('i-a1', 'A-1', 'Avant équipe'), link('i-bob-absent', 'A-2', 'Créé par le connecteur sur B')] }));
    expect(plan.rows.filter((r) => r.itemId === 'i-cam' && writes(r))).toEqual([]);
    expect(plan.rows.find((r) => r.itemId === 'i-cam')).toMatchObject({ kind: 'new_in_project', status: 'signal', allowed: ['keep'] });
  });

  it('U-L : données anciennes (lien orphelin et lien vivant de même clé) → le lien vivant l’emporte', () => {
    const t = table([['A-1', 'Avant équipe'], ['A-2', 'Créé par le connecteur sur B']]);
    const plan = planSheetSync(input({ table: t, items: [a1, camille], links: [link('i-a1', 'A-1', 'Avant équipe'), link('i-bob-absent', 'A-2', 'Créé par le connecteur sur B'), link('i-cam', 'A-2', 'Créé par le connecteur sur B')] }));
    expect(atLine(plan.rows, 3)).toMatchObject({ kind: 'linked', itemId: 'i-cam' });
  });

  it('R2 c : deux liens vivants sous la même clé (données anciennes) → erreur, aucune des deux lignes rapprochée', () => {
    const t = table([['A-1', 'Avant équipe'], ['A-2', 'Ligne']]);
    const other = item('i-oth', 'A-7', 'Autre');
    const plan = planSheetSync(input({ table: t, items: [a1, camille, other], links: [link('i-a1', 'A-1', 'Avant équipe'), link('i-cam', 'A-2', 'Ligne'), link('i-oth', 'A-2', 'Ligne')] }));
    expect(atLine(plan.rows, 3)).toMatchObject({ status: 'error', itemId: null, op: null, fileOp: null });
    expect(plan.rows.filter((r) => r.itemId === 'i-cam' || r.itemId === 'i-oth')).toEqual([]);
  });

  it('agenda entrant : événement relié à un objet retiré par un réalignement → ni rapproché ni recréé, message propre', () => {
    const t = table([['uid-1@ailleurs', 'Réunion'], ['uid-2@ailleurs', 'Point']], ['UID', 'Titre']);
    const cfg: SpreadsheetConfig = { typeKey: 'action', idColumn: 'UID', fields: [{ target: 'title', column: 'Titre', master: 'file' }] };
    const plan = planSheetSync(input({ mode: 'calendar-incoming', config: cfg, table: t, items: [a1], links: [link('i-a1', 'uid-1@ailleurs', 'Réunion'), link('i-absent', 'uid-2@ailleurs', 'Point')] }));
    const r = atLine(plan.rows, 3);
    expect(r).toMatchObject({ status: 'signal', op: null, fileOp: null, linkOp: null, allowed: ['keep'] });
    expect(r.warnings).toEqual(['Événement relié à un objet qui n’est plus sur ce poste (retiré par un réalignement) : il n’est ni rapproché d’un autre objet ni recréé. Rien n’est écrit pour lui.']);
  });
});

describe('R3 b, R3 f : rapprochement par référence hors première synchronisation', () => {
  it('I1 : ligne sans lien, référence d’un objet non relié → rien d’écrit par défaut, sans « Première synchronisation »', () => {
    const t = table([['A-1', 'Avant équipe'], ['A-2', 'Ligne ajoutée par Camille sur A']]);
    const plan = planSheetSync(input({ table: t, items: [a1, bob], links: [link('i-a1', 'A-1', 'Avant équipe')] }));
    const r = atLine(plan.rows, 3);
    expect(r).toMatchObject({ kind: 'matched', status: 'signal', decision: 'keep', op: null, fileOp: null, linkOp: null, itemId: 'i-bob' });
    expect(r.allowed).toEqual(['keep', 'link']);
    expect(r.warnings.some((w) => w.startsWith('Première synchronisation'))).toBe(false);
    expect(r.warnings[0]).toMatch(/^La ligne 3 n’est reliée à aucun objet par cette connexion\. Sa référence A-2 est celle de l’objet « Objet ordinaire de Bob » \(créé par Bob\)\. Rien n’est écrit par défaut/);
    expect(r.warnings[1]).toMatch(/^Si vous la reliez : Titre de l’objet « Objet ordinaire de Bob » → « Ligne ajoutée par Camille sur A »/);
  });

  it('I2 : choix explicite « Relier la ligne à cet objet » → comparaison appliquée, message vrai', () => {
    const t = table([['A-1', 'Avant équipe'], ['A-2', 'Ligne ajoutée par Camille sur A']]);
    const plan = planSheetSync(input({ table: t, items: [a1, bob], links: [link('i-a1', 'A-1', 'Avant équipe')], choices: { rows: { 'item:i-bob': 'link' } } }));
    const r = atLine(plan.rows, 3);
    expect(r).toMatchObject({ kind: 'matched', status: 'update', decision: 'link', op: { kind: 'update', title: 'Ligne ajoutée par Camille sur A' }, linkOp: { kind: 'set' } });
    expect(r.warnings[0]).toMatch(/^La ligne 3 est reliée par votre choix à l’objet « Objet ordinaire de Bob » \(A-2\) \(créé par Bob\)/);
    expect([...r.warnings, ...r.changes.map((c) => c.note ?? '')].some((w) => w.startsWith('Première synchronisation'))).toBe(false);
    expect(r.changes.map((c) => c.note)).toEqual(['Ligne encore jamais synchronisée par cette connexion : le fichier est maître de ce champ.']);
  });

  it('I3 : première synchronisation inchangée (rapprochement par référence) ; le message nomme l’objet et son auteur', () => {
    const t = table([['A-2', 'Ligne']]);
    const plan = planSheetSync(input({ first: true, table: t, items: [bob] }));
    expect(plan.rows[0]).toMatchObject({ kind: 'matched', status: 'update', op: { kind: 'update' } });
    expect(plan.rows[0]!.warnings[0]).toBe('Première synchronisation : ligne rapprochée de A-2 (« Objet ordinaire de Bob », créé par Bob) par sa référence.');
  });
});

describe('R3 d : référence de forme Project OS sans objet ici', () => {
  const text = (line: number, ref: string) =>
    `La ligne ${line} porte la référence ${ref}, de la forme des références Project OS de ce type, mais aucun objet disponible de ce type ne la porte sur ce poste. Elle a pu être écrite depuis un autre poste ou un autre Espace de travail. Rien n’est écrit par défaut.`;

  it('I4 : hors première synchronisation → « à revoir », rien d’écrit (casse ignorée)', () => {
    const t = table([['A-1', 'Premier'], ['A-3', 'Ligne de Bob'], ['a-2', 'Objet de Bob']]);
    const plan = planSheetSync(input({ table: t, items: [a1], links: [link('i-a1', 'A-1', 'Premier')] }));
    for (const line of [3, 4]) {
      const r = atLine(plan.rows, line);
      expect(r).toMatchObject({ kind: 'new_in_file', status: 'signal', decision: 'keep', op: null, fileOp: null, linkOp: null, itemId: null });
      expect(r.allowed).toEqual(['keep', 'create']);
    }
    expect(atLine(plan.rows, 3).warnings).toEqual([
      text(3, 'A-3'),
      '« Créer l’objet dans Project OS » crée un objet ici et remplace A-3 dans le fichier par sa référence, si elle diffère. Le poste ou l’Espace de travail qui a écrit A-3 reliera ensuite cette ligne à un autre de ses objets.',
    ]);
  });

  it('R9 : objet supprimé ou déjà relié à une autre ligne → même texte, sans l’état ni le titre de l’objet', () => {
    const deleted = item('i-del', 'A-3', 'Objet SECRET supprimé', { deletedAt: '2026-09-02T00:00:00.000Z' });
    const elsewhere = item('i-ail', 'A-4', 'Objet SECRET relié ailleurs');
    const t = table([['A-1', 'Premier'], ['A-3', 'Ligne trois'], ['A-4', 'Ligne quatre'], ['A-9', 'Ligne neuf']]);
    const plan = planSheetSync(input({ table: t, items: [a1, deleted, elsewhere], links: [link('i-a1', 'A-1', 'Premier'), link('i-ail', 'A-9', 'Objet SECRET relié ailleurs')] }));
    expect(atLine(plan.rows, 3).warnings[0]).toBe(text(3, 'A-3'));
    expect(atLine(plan.rows, 4).warnings[0]).toBe(text(4, 'A-4'));
    const kept = plan.rows.filter((r) => r.itemId === null);
    expect(JSON.stringify(kept)).not.toMatch(/SECRET|supprimé sur ce poste|déjà relié à une autre ligne|i-del|i-ail/);
  });

  it('I5 : choix explicite « create » → création, avertissement de la réécriture chez l’autre', () => {
    const t = table([['A-1', 'Premier'], ['A-3', 'Ligne de Bob']]);
    const plan = planSheetSync(input({ table: t, items: [a1], links: [link('i-a1', 'A-1', 'Premier')], choices: { rows: { 'line:3': 'create' } } }));
    expect(atLine(plan.rows, 3)).toMatchObject({ kind: 'new_in_file', status: 'create', decision: 'create', op: { kind: 'create' }, fileOp: { kind: 'fill' } });
    expect(atLine(plan.rows, 3).warnings[0]).toMatch(/^Ligne 3 créée par votre choix\. .*reliera ensuite cette ligne à un autre de ses objets\.$/);
  });

  it('I6 : identifiant d’un autre outil (préfixe absent de la méthode, zéro de tête) → création par défaut, comme aujourd’hui', () => {
    const t = table([['A-1', 'Premier'], ['T-9', 'Ticket'], ['A-03', 'Zéro de tête'], ['PROJ-12', 'Clé Jira']]);
    const plan = planSheetSync(input({ table: t, items: [a1], links: [link('i-a1', 'A-1', 'Premier')] }));
    for (const line of [3, 4, 5]) {
      expect(atLine(plan.rows, line)).toMatchObject({ status: 'create', op: { kind: 'create' }, allowed: ['create', 'skip'] });
      expect(atLine(plan.rows, line).warnings.some((w) => w.startsWith('Réécriture : l’identifiant'))).toBe(true);
    }
  });

  it('I8 : référence de la forme d’un autre type de la méthode (D-4 dans un fichier d’actions) → « à revoir », motif propre', () => {
    const t = table([['A-1', 'Premier'], ['D-4', 'Décision écrite ailleurs']]);
    const plan = planSheetSync(input({ table: t, items: [a1], links: [link('i-a1', 'A-1', 'Premier')] }));
    expect(atLine(plan.rows, 3)).toMatchObject({ kind: 'new_in_file', status: 'signal', decision: 'keep', op: null, fileOp: null });
    expect(atLine(plan.rows, 3).warnings[0]).toBe(
      'La ligne 3 porte la référence D-4 : elle a la forme des références du type « Décision », pas de ce type (« Action »). Elle a pu être écrite par une connexion d’un autre type, depuis un autre poste ou un autre Espace de travail. Rien n’est écrit par défaut.',
    );
  });

  it('I7 : première synchronisation, référence de forme Project OS inconnue → créée à la confirmation, avec avertissement', () => {
    const t = table([['A-3', 'Ligne de Bob']]);
    const plan = planSheetSync(input({ first: true, table: t, items: [a1] }));
    const r = atLine(plan.rows, 2);
    expect(r).toMatchObject({ status: 'create', op: { kind: 'create' } });
    expect(r.warnings[0]).toBe(
      'Première synchronisation : la référence A-3 a la forme des références Project OS de ce type, mais aucun objet de ce type ne la porte sur ce poste. Si elle a été écrite depuis un autre poste ou un autre Espace de travail, celui-ci la reliera ensuite à un autre de ses objets.',
    );
  });
});

describe('R3 h : création qui réécrirait un identifiant non vide (indicateur interne)', () => {
  it('hors première synchronisation : marquée si la cellule est non vide (défaut ou choix de R3 d), jamais si elle est vide', () => {
    const t = table([['A-1', 'Premier'], ['T-1', 'Ticket'], ['', 'Sans référence'], ['A-3', 'Forme Project OS']]);
    const plan = planSheetSync(input({ table: t, items: [a1], links: [link('i-a1', 'A-1', 'Premier')], choices: { rows: { 'line:5': 'create' } } }));
    expect([3, 4, 5].map((l) => [atLine(plan.rows, l).op?.kind ?? null, atLine(plan.rows, l).replacesId === true])).toEqual([
      ['create', true],
      ['create', false],
      ['create', true],
    ]);
    // « Ignorer » : aucune création, aucun indicateur.
    const skipped = planSheetSync(input({ table: t, items: [a1], links: [link('i-a1', 'A-1', 'Premier')], choices: { rows: { 'line:3': 'skip' } } }));
    expect(atLine(skipped.rows, 3).replacesId).not.toBe(true);
  });

  it('première synchronisation : jamais marquée (la première synchronisation est déjà à confirmer)', () => {
    const t = table([['T-1', 'Ticket']]);
    const plan = planSheetSync(input({ first: true, table: t }));
    expect(plan.rows[0]).toMatchObject({ op: { kind: 'create' } });
    expect(plan.rows[0]!.replacesId).not.toBe(true);
  });
});

describe('R4 : références uniques, calcul linéaire', () => {
  it('U-R : ligne remise sous une référence déjà portée → « Remettre la ligne » retiré, aucun doublon', () => {
    const t = table([['A-1', 'Avant équipe'], ['A-2', 'Ligne d’un autre outil']]);
    const x = item('i-x', 'A-2', 'Objet relié dont la ligne a disparu');
    const plan = planSheetSync(input({ table: t, items: [a1, x], links: [link('i-a1', 'A-1', 'Avant équipe'), link('i-x', 'A-9', 'Objet relié dont la ligne a disparu')], choices: { rows: { 'item:i-x': 'restore_row', 'line:3': 'skip' } } }));
    expect(dups(finalKeys(plan.rows, t))).toEqual([]);
    expect(plan.rows.find((r) => r.itemId === 'i-x')!.allowed).not.toContain('restore_row');
  });

  it('U-W : références échangées au réalignement → les deux réécritures restent permises', () => {
    const t = table([['A-2', 'Objet X'], ['A-3', 'Objet Y']]);
    const x = item('i-x', 'A-3', 'Objet X');
    const y = item('i-y', 'A-2', 'Objet Y');
    const plan = planSheetSync(input({ table: t, items: [x, y], links: [link('i-x', 'A-2', 'Objet X'), link('i-y', 'A-3', 'Objet Y')] }));
    expect(plan.rows.map((r) => r.fileOp?.kind === 'set' && r.fileOp.id)).toEqual([true, true]);
    expect(dups(finalKeys(plan.rows, t))).toEqual([]);
  });

  it('W-annulé : une réécriture annulée après le plan garde sa clé ; R4 rejoué retient l’autre', () => {
    const t = table([['A-2', 'Objet X'], ['A-3', 'Objet Y']]);
    const x = item('i-x', 'A-3', 'Objet X');
    const y = item('i-y', 'A-2', 'Objet Y');
    const plan = planSheetSync(input({ table: t, items: [x, y], links: [link('i-x', 'A-2', 'Objet X'), link('i-y', 'A-3', 'Objet Y')] }));
    Object.assign(plan.rows[0]!, { status: 'error', op: null, fileOp: null, linkOp: null });
    const fixed = settleReferences(t, 0, plan.rows);
    expect(plan.rows[1]!.fileOp).toBeNull();
    expect(plan.rows[1]!.status).toBe('signal');
    expect(fixed.get('A-2')).toBe(2);
  });

  it('R4n : chaîne de 4 997 réécritures (5 000 lignes) bloquée au bout → calcul borné, la ligne d’origine est nommée', () => {
    const n = 4997;
    const items: Item[] = [a1];
    const links: SheetLink[] = [link('i-a1', 'A-1', 'Premier')];
    const rows: string[][] = [['A-1', 'Premier']];
    // Ligne k (référence A-k) reliée à l'objet O_k dont la référence est devenue A-(k+1) ; deux lignes A-(n+2) en double
    // au bout (clé ambiguë, jamais réécrite).
    for (let k = 2; k <= n + 1; k++) {
      items.push(item(`o${k}`, `A-${k + 1}`, `Objet ${k}`));
      links.push(link(`o${k}`, `A-${k}`, `Objet ${k}`));
      rows.push([`A-${k}`, `Objet ${k}`]);
    }
    rows.push([`A-${n + 2}`, 'Doublon 1'], [`A-${n + 2}`, 'Doublon 2']);
    const t = table(rows);
    const t0 = performance.now();
    const plan = planSheetSync(input({ table: t, items, links }));
    const ms = performance.now() - t0;
    expect(plan.rows.filter((r) => r.kind === 'linked' && r.status === 'signal').length).toBe(n);
    expect(atLine(plan.rows, 3).warnings.at(-1)).toMatch(new RegExp(`la ligne à corriger est la ligne ${n + 3}\\.$`));
    expect(ms).toBeLessThan(3000);
  }, 120_000);
});

describe('R5 : créations bornées', () => {
  it('R5n : 4 999 créations (5 000 lignes), chaîne décalée, dernière refusée → un passage, la ligne qui bloque est nommée', () => {
    const n = 4998;
    const rows: string[][] = [['A-1', 'Premier'], ['', 'Nouvelle']];
    for (let k = 2; k <= n + 1; k++) rows.push([`A-${k}`, `Ligne ${k}`]);
    const t = table(rows);
    const choices = { rows: Object.fromEntries(Array.from({ length: n + 1 }, (_, j) => [`line:${j + 3}`, 'create' as const])) };
    const plan = planSheetSync(input({ table: t, items: [a1], links: [link('i-a1', 'A-1', 'Premier')], choices }));
    // Simulation : la dernière création est refusée (droits) ; les autres reçoivent A-2, A-3, … dans l'ordre.
    Object.assign(atLine(plan.rows, n + 3), { status: 'error', op: null, fileOp: null, linkOp: null });
    const made = new Map<string, string>();
    let k = 2;
    for (const r of plan.rows) if (r.op?.kind === 'create') made.set(r.id, `A-${k++}`);
    const t0 = performance.now();
    const clashes = settleCreations(t, 0, plan.rows, made);
    explainCreationClashes(plan.rows, clashes);
    const ms = performance.now() - t0;
    expect(plan.rows.filter((r) => r.status === 'error').map((r) => r.line)).toEqual([3, n + 3]);
    expect(atLine(plan.rows, 3).errors[0]).toBe('La référence A-2 que recevrait l’objet créé figure aujourd’hui à la ligne 4 du fichier, que cette application crée ou réécrit : rien n’est créé pour cette ligne cette fois. Relancez l’analyse après l’application.');
    expect(plan.rows.filter((r) => r.op?.kind === 'create').length).toBe(n - 1);
    expect(ms).toBeLessThan(1000);
  }, 120_000);

  it('motif (R9) : ligne « à revoir » qui porte la référence → renvoi à son message, sans « relier » ni « créer son objet »', () => {
    const t = table([['A-1', 'Premier'], ['', 'Nouvelle'], ['A-2', 'Écrite ailleurs']]);
    const plan = planSheetSync(input({ table: t, items: [a1], links: [link('i-a1', 'A-1', 'Premier')] }));
    expect(atLine(plan.rows, 4)).toMatchObject({ status: 'signal', allowed: ['keep', 'create'] });
    const made = new Map([[atLine(plan.rows, 3).id, 'A-2']]);
    explainCreationClashes(plan.rows, settleCreations(t, 0, plan.rows, made));
    expect(atLine(plan.rows, 3)).toMatchObject({ status: 'error', op: null, fileOp: null, linkOp: null });
    expect(atLine(plan.rows, 3).errors).toEqual([
      'La référence A-2 que recevrait l’objet créé figure déjà à la ligne 4 du fichier, qui attend votre choix : rien n’est créé pour cette ligne. Décidez d’abord de la ligne 4 (voir son message), ou retirez-la, ou corrigez sa référence, puis relancez l’analyse.',
    ]);
  });

  it('motif : ligne en erreur ou inchangée qui porte la référence → la corriger ; création dont la référence prévue est sa propre clé → permise', () => {
    const t = table([['A-1', 'Premier'], ['', 'Nouvelle'], ['A-2', 'Doublon'], ['A-2', 'Doublon bis']]);
    const plan = planSheetSync(input({ table: t, items: [a1], links: [link('i-a1', 'A-1', 'Premier')] }));
    explainCreationClashes(plan.rows, settleCreations(t, 0, plan.rows, new Map([[atLine(plan.rows, 3).id, 'A-2']])));
    expect(atLine(plan.rows, 3).errors).toEqual(['La référence A-2 que recevrait l’objet créé figure déjà à la ligne 4 du fichier : rien n’est créé pour cette ligne. Retirez ou corrigez la ligne 4, puis relancez l’analyse.']);
    // Ligne R3 d créée sur choix, dont l'objet reçoit justement sa référence : la cellule ne change pas, création permise.
    const t2 = table([['A-1', 'Premier'], ['A-2', 'Forme Project OS']]);
    const own = planSheetSync(input({ table: t2, items: [a1], links: [link('i-a1', 'A-1', 'Premier')], choices: { rows: { 'line:3': 'create' } } }));
    expect(settleCreations(t2, 0, own.rows, new Map([['line:3', 'A-2']]))).toEqual([]);
    expect(atLine(own.rows, 3)).toMatchObject({ status: 'create', op: { kind: 'create' } });
  });
});

describe('R6 : writtenDuplicateKeys', () => {
  it('doublon ajouté par une création compté ; doublon déjà présent et non touché non compté ; ligne retirée non comptée', () => {
    const t = table([['A-1', 'Premier'], ['A-5', 'Doublon'], ['A-5', 'Doublon'], ['', 'Nouvelle'], ['A-7', 'Retirée']]);
    const plan = planSheetSync(input({ table: t, items: [a1], links: [link('i-a1', 'A-1', 'Premier')] }));
    const created = atLine(plan.rows, 5);
    expect(created.op?.kind).toBe('create');
    // Aucune écriture : le doublon présent n'est pas compté.
    expect(writtenDuplicateKeys(t, CONFIG, plan.rows.map((r) => ({ ...r, op: null, fileOp: null, linkOp: null })))).toEqual([]);
    // Création qui reçoit A-1 (référence d'une autre ligne) : comptée.
    expect(writtenDuplicateKeys(t, CONFIG, plan.rows.map((r) => (r === created ? { ...r, ref: 'A-1' } : r)))).toEqual(['A-1']);
    // Création qui reçoit A-7, dont la ligne est retirée par la même application : non comptée.
    const removed = { ...atLine(plan.rows, 6), fileOp: { kind: 'remove' as const } };
    expect(writtenDuplicateKeys(t, CONFIG, plan.rows.map((r) => (r === created ? { ...r, ref: 'A-7' } : r.line === 6 ? removed : r)))).toEqual([]);
  });
});
