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
 * Exception motivée (Demande AUD-4-D1 de la fiche) : `mspdi.ts` rend « (n élément(s)) » que `tests/unit/formats-pieces.test.ts`
 * (FIN-D, formats) attend tel quel ; la correction exige de modifier cet essai, qui n’est pas de ce domaine.
 */
const TOLEREES = ['src/core/imports/mspdi.ts:211'];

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
          if (/^(toapierror|errormessages|messageof|errormessage)$/i.test(word)) continue;
          if (m[2] === 's' && !/(ligne|conflit|destinataire|autre|reconnue|signalée|valeur|colonne|événement|décision|suppression|retrait|création|option|inconnue|illisible|conservée|reportée|coupée|reliée|enregistrement|alerte|adresse|invalide|confirmée|lu|écrit|déjà|ignorée|élément|erreur|champ|objet|fichier|nom|jour|projet|tâche|ressource|pièce)$/.test(word)) continue;
          if (m[2] !== 's' && !/^(inconnu|inconnue)$/.test(word)) continue;
          const where = `${file.slice(ROOT.length + 1)}:${i + 1}`;
          if (!TOLEREES.includes(where)) hits.push(`${where} « ${m[0]} »`);
        }
      });
    }
  }
  return hits;
}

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
