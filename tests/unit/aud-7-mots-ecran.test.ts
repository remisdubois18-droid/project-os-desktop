/**
 * AUD-7 (angle 4, mots à l'écran) : aucun pluriel entre parenthèses « (s) » dans les textes vus par une personne, domaine
 * synchronisation et enregistrements (`docs/ergonomie/TON.md` : une seule règle de pluriel, `plural()`). Lecture du texte
 * des sources : lignes de code (commentaires exclus) où un mot français est suivi de « (s) ».
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');
const WORD_S = /(?<![A-Za-z0-9_$.{])(?!push\(s\))[a-zàâçéèêëîïôûùüœ’']{2,}\(s\)/;

function sources(rel: string): string[] {
  const p = join(ROOT, rel);
  if (statSync(p).isFile()) return [rel];
  return readdirSync(p, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.tsx?$/.test(e.name))
    .map((e) => join(rel, e.parentPath.slice(p.length + 1), e.name).split('\\').join('/'));
}

function offenders(rels: string[]): string[] {
  const out: string[] = [];
  for (const rel of rels.flatMap(sources)) {
    readFileSync(join(ROOT, rel), 'utf8')
      .split('\n')
      .forEach((line, i) => {
        const t = line.trim();
        if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return;
        if (WORD_S.test(line)) out.push(`${rel}:${i + 1}: ${t.slice(0, 110)}`);
      });
  }
  return out;
}

describe('AUD-7 : pas de « (s) » à l’écran', () => {
  it('interface : synchronisation, panneau de synchronisation des connecteurs, enregistrements', () => {
    expect(offenders(['src/renderer/features/sync', 'src/renderer/features/connectors/SyncPanel.tsx', 'src/renderer/features/recordings'])).toEqual([]);
  });
  it('messages du service : cycle de synchronisation, réalignement, enregistrements (journal, bilans)', () => {
    // V2-7 : le point (`src/backend/sync-server`, messages de conflit, de refus et sorties d'erreur) y est aussi ; l'écran reconnaît encore l'ancienne forme « modifié(s) » des conflits déjà gardés.
    expect(offenders(['src/backend/modules/sync', 'src/backend/sync-server', 'src/backend/modules/recordings', 'src/core/sync', 'src/core/recordings'])).toEqual([]);
  });
  it('le détecteur voit un mot suivi de « (s) » et ignore un appel de fonction', () => {
    expect(WORD_S.test('{n} fichier(s) joint(s)')).toBe(true);
    expect(WORD_S.test('sweepRetentionDue(s);')).toBe(false);
    expect(WORD_S.test('x.map(s)')).toBe(false);
    expect(WORD_S.test('for (const s of rs) push(s);')).toBe(false);
    expect(WORD_S.test('`${fmt(s)} s`')).toBe(false);
  });
});

describe('AUD-7 : note « Limites » de la page Synchronisation, vraie', () => {
  const page = readFileSync(join(ROOT, 'src/renderer/features/sync/SyncPage.tsx'), 'utf8');
  it('ne dit plus que les réunions ne sont pas synchronisées ni que seuls le noyau et les droits le sont', () => {
    expect(page).not.toMatch(/réunions elles-mêmes ne sont pas/);
    expect(page).not.toMatch(/seuls le noyau et les comptes et droits/);
  });
  it('dit ce qui est synchronisé et ce qui reste propre au poste', () => {
    expect(page).toMatch(/réunions, documents et pièces jointes/);
    expect(page).toMatch(/l’audio[^;]*restent\s+sur le poste qui a enregistré tant qu’ils\s+ne sont pas partagés/);
  });
});

describe('AUD-7 : apostrophe typographique dans les phrases vues (messages entre guillemets doubles ou accents graves)', () => {
  const STRAIGHT = /"[^"]*[A-Za-zàâçéèêëîïôûùüœ]'[A-Za-zàâçéèêëîïôûùüœ][^"]*"|`[^`]*[A-Za-zàâçéèêëîïôûùüœ]'[A-Za-zàâçéèêëîïôûùüœ][^`]*`/;
  function straight(rels: string[]): string[] {
    const out: string[] = [];
    for (const rel of rels.flatMap(sources)) {
      readFileSync(join(ROOT, rel), 'utf8').split('\n').forEach((line, i) => {
        const t = line.trim();
        if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return;
        if (STRAIGHT.test(line) && /[ée]|à/.test(line)) out.push(`${rel}:${i + 1}: ${t.slice(0, 110)}`);
      });
    }
    return out;
  }
  it('service de synchronisation et réalignement : phrases en apostrophe ’', () => {
    expect(straight(['src/backend/modules/sync/service.ts', 'src/backend/modules/sync/station.ts', 'src/backend/modules/sync/realign.ts'])).toEqual([]);
  });
  it('le détecteur voit une apostrophe droite dans une phrase', () => {
    expect(STRAIGHT.test("x(`l'espace reste`)")).toBe(true);
    expect(STRAIGHT.test('x(`l’espace reste`)')).toBe(false);
  });
});
