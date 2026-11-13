/**
 * AUD-4 — mots à l’écran et dans les messages du domaine « réunions, imports, connecteurs existants » :
 * aucun pluriel entre parenthèses (« ligne(s) », « conflit(s) ») ni accord entre parenthèses (« inconnu(e) »),
 * règle du guide du ton (`docs/ergonomie/TON.md`). La vérification lit le **source** (commentaires exclus) ; elle ne voit
 * pas un texte construit à l’exécution depuis une donnée. `SyncPanel.tsx` n’est pas de ce domaine (FIN-A).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');

/**
 * Exceptions motivées (Demandes AUD-4-D1 et AUD-4-D2 de la fiche) : `mspdi.ts` rend « (n élément(s)) » que `tests/unit/formats-pieces.test.ts`
 * (FIN-D, formats) attend tel quel ; la correction exige de modifier cet essai, qui n’est pas de ce domaine.
 */
const TOLEREES = [
  'src/core/imports/mspdi.ts:211',
  // Demande AUD-4-D2 : « malgré n alerte(s) à vérifier » est le vocabulaire fixe relu tel quel par `access/service.ts` (ligne 2644)
  // et `backup/audit.ts` (ligne 846), hors de ce domaine ; le changer seul casserait la réduction du résumé d’historique.
  'src/backend/modules/meetings/service.ts:1106',
];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

/** Lignes de code (hors commentaires pleins) portant un « mot(s) » ou « inconnu(e) » : mot entièrement en minuscules, pas un appel de fonction. */
function offenders(dirs: string[]): string[] {
  const hits: string[] = [];
  for (const d of dirs) {
    for (const file of walk(join(ROOT, d))) {
      if (file.endsWith('SyncPanel.tsx')) continue;
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        const t = line.trim();
        if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return;
        for (const m of line.matchAll(/(?<![\w.])([a-zéèêàùîôçï]{3,})\((s|es?)\)/g)) {
          const word = m[1]!;
          // « toApiError(e) », « setScan(s) » : appels de code ; seuls les mots du français comptent.
          if (/^(toapierror|errormessages|messageof|errormessage|analyse)$/i.test(word)) continue;
          if (m[2] !== 's' && !/^(inconnu|inconnue)$/.test(word)) continue;
          const where = `${file.slice(ROOT.length + 1)}:${i + 1}`;
          if (!TOLEREES.includes(where)) hits.push(`${where} « ${m[0]} »`);
        }
      });
    }
  }
  return hits;
}

/**
 * Messages affichés avec une apostrophe droite (« l'espace » au lieu de « l’espace ») : chaînes entre guillemets doubles ou
 * accents graves, hors requêtes SQL, commentaires et lignes de code. Seule une apostrophe collée à deux lettres compte.
 */
const APOSTROPHES_TOLEREES = [
  // Demande AUD-4-D1 : messages lus par le module Documents, attendus tels quels par `tests/unit/formats-pieces.test.ts` (FIN-D).
  'src/core/imports/mpx.ts:313',
  'src/core/imports/mpx.ts:326',
  'src/core/imports/mspdi.ts:120',
  'src/core/imports/mspdi.ts:145',
];
function straightApostrophes(dirs: string[]): string[] {
  const hits: string[] = [];
  for (const d of dirs) {
    for (const file of walk(join(ROOT, d))) {
      if (file.endsWith('SyncPanel.tsx')) continue;
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        const t = line.trim();
        if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return;
        if (/\b(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|PRAGMA|WHERE)\b/.test(line)) return;
        const code = line.replace(/\s\/\/.*$/, '').replace(/\/\*.*?\*\//g, '');
        for (const m of code.matchAll(/"([^"\n]*)"|`([^`\n]*)`/g)) {
          const text = m[1] ?? m[2] ?? '';
          if (/\p{L}'\p{L}/u.test(text)) {
            const where = `${file.slice(ROOT.length + 1)}:${i + 1}`;
            if (!APOSTROPHES_TOLEREES.includes(where)) hits.push(`${where} ${text.slice(0, 80)}`);
          }
        }
      });
    }
  }
  return hits;
}

/**
 * Clé technique entre parenthèses au bout d’un message (« … Debian 13 amd64. (PLATFORM_UNSUPPORTED) », « (PROTOCOL_INVALID) ») :
 * la clé voyage à part (`details.reason`, `code` de l’état), jamais dans la phrase lue par la personne. Seuls comptent les textes
 * entre guillemets (hors commentaires) ; les codes système d’un échec réseau (« injoignable (ECONNREFUSED) ») sont un diagnostic voulu.
 */
const CLES_TOLEREES = [
  // Demande AUD-4-D5 : messages d’erreurs levées, dont les clés sont attendues telles quelles par une cinquantaine d’assertions
  // de `tests/unit/imports-odb.test.ts`, `imports-access.test.ts` et `documents-one.test.ts` (FIN-D) ; seule la phrase d’état
  // montrée à l’écran d’import est corrigée (`aud-4-odb-message.test.ts`).
  'src/core/imports/access.ts:19',
  'src/core/imports/odb.ts:28',
  'src/backend/modules/imports/access.ts:141',
  'src/backend/modules/imports/odb.ts:32',
];
function technicalKeys(dirs: string[], withCode = false): string[] {
  const hits: string[] = [];
  for (const d of dirs) {
    for (const file of walk(join(ROOT, d))) {
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        const t = line.trim();
        if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return;
        for (const m of line.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`([^`\n]*)`/g)) {
          const text = m[1] ?? m[2] ?? m[3] ?? '';
          if ((withCode ? /(?<=\s)\(\$\{code\}\)/ : /(?<=[\s.])\([A-Z][A-Z0-9]*_[A-Z0-9_]+\)/).test(text)) if (!CLES_TOLEREES.includes(`${file.slice(ROOT.length + 1)}:${i + 1}`)) hits.push(`${file.slice(ROOT.length + 1)}:${i + 1} ${text.slice(0, 90)}`);
        }
      });
    }
  }
  return hits;
}

/** Nom du produit : « Project OS » à l’écran, jamais « ProjectOS » (lignes de code et de texte, commentaires exclus). */
function productSpelling(dirs: string[]): string[] {
  const hits: string[] = [];
  for (const d of dirs) {
    for (const file of walk(join(ROOT, d))) {
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        const t = line.trim();
        if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return;
        if (/\bProjectOS\b/.test(line)) hits.push(`${file.slice(ROOT.length + 1)}:${i + 1}`);
      });
    }
  }
  return hits;
}

describe('AUD-4 — nom du produit', () => {
  it('imports, connecteurs et réunions : « Project OS » en deux mots', () => {
    expect(
      productSpelling([
        'src/core/imports', 'src/backend/modules/imports', 'src/renderer/features/imports',
        'src/core/connectors', 'src/backend/modules/connectors', 'src/renderer/features/connectors',
        'src/core/meetings', 'src/backend/modules/meetings', 'src/renderer/features/meetings',
      ]),
    ).toEqual([]);
  });
});

describe('AUD-4 — aucune clé technique dans les messages', () => {
  it('imports, connecteurs et réunions : pas de « (CODE_TECHNIQUE) » dans une phrase affichée', () => {
    expect(
      technicalKeys([
        'src/core/imports', 'src/backend/modules/imports', 'src/renderer/features/imports',
        'src/core/connectors', 'src/backend/modules/connectors', 'src/renderer/features/connectors',
        'src/core/meetings', 'src/backend/modules/meetings', 'src/renderer/features/meetings',
      ]),
    ).toEqual([]);
    // Codes d’échec réseau des connecteurs de messagerie (« injoignable (ECONNREFUSED) ») : diagnostic voulu, hors de ce balayage.
    expect(technicalKeys(['src/core/imports', 'src/backend/modules/imports', 'src/renderer/features/imports'], true)).toEqual([]);
  });
});

describe('AUD-4 — apostrophe typographique dans les messages', () => {
  it('imports, connecteurs et réunions : aucune apostrophe droite dans un message', () => {
    expect(
      straightApostrophes([
        'src/core/imports', 'src/backend/modules/imports', 'src/renderer/features/imports',
        'src/core/connectors', 'src/backend/modules/connectors', 'src/renderer/features/connectors',
        'src/core/meetings', 'src/backend/modules/meetings', 'src/renderer/features/meetings',
      ]),
    ).toEqual([]);
  });
});

describe('AUD-4 — aucun pluriel ni accord entre parenthèses', () => {
  it('imports (noyau, service, écrans)', () => {
    expect(offenders(['src/core/imports', 'src/backend/modules/imports', 'src/renderer/features/imports'])).toEqual([]);
  });
  it('connecteurs existants (noyau, service, écrans hors SyncPanel.tsx)', () => {
    expect(offenders(['src/core/connectors', 'src/backend/modules/connectors', 'src/renderer/features/connectors'])).toEqual([]);
  });
  it('réunions (noyau, service, écrans)', () => {
    expect(offenders(['src/core/meetings', 'src/backend/modules/meetings', 'src/renderer/features/meetings'])).toEqual([]);
  });
});
