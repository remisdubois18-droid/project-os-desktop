/**
 * EDITEUR, étape 4 — règle pure des adresses sûres d'un lien (`src/core/domain/rich-text-links.ts`) : une seule règle pour le
 * découpage, l'éditeur et le processus principal. Table des adresses refusées et permises ; rejouée avec `http://`.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { normalizeRichText } from '../../src/core/domain/rich-text';
import { RICH_LINK_MAX, RICH_LINK_REFUSAL, safeRichLink } from '../../src/core/domain/rich-text-links';
import { ADRESSES_PERMISES, ADRESSES_REFUSEES } from '../fixtures/editeur/adresses';

describe('adresses refusées', () => {
  it.each(ADRESSES_REFUSEES.map((a) => [a]))('%j', (adresse) => {
    expect(safeRichLink(adresse)).toBeNull();
  });
  it('la même table, rejouée avec http://, est refusée aussi', () => {
    for (const adresse of ADRESSES_REFUSEES.filter((a) => /^https:/i.test(a))) {
      expect(safeRichLink(adresse.replace(/^https:/i, 'http:')), adresse).toBeNull();
    }
  });
  it('une valeur qui n’est pas une chaîne est refusée', () => {
    for (const v of [null, undefined, 42, {}, ['https://exemple.fr'], new URL('https://exemple.fr')]) expect(safeRichLink(v as never)).toBeNull();
  });
});

describe('adresses permises : forme normalisée exacte', () => {
  it.each(ADRESSES_PERMISES.map((a) => [...a]))('%j → %j', (adresse, href, shown, insecure) => {
    const link = safeRichLink(adresse as string);
    expect(link).toEqual({ href, shown, kind: (href as string).startsWith('mailto:') ? 'mail' : 'web', insecure });
  });
  it('la forme normalisée est un point fixe : la rejuger rend la même', () => {
    for (const [, href] of ADRESSES_PERMISES) expect(safeRichLink(href)?.href).toBe(href);
  });
  it('les adresses https permises le sont aussi en http, avec l’avertissement « non chiffrée »', () => {
    for (const [adresse, href, shown] of ADRESSES_PERMISES.filter(([a]) => /^https:/i.test(a))) {
      const link = safeRichLink(adresse.replace(/^https:/i, 'http:'));
      expect(link?.insecure, adresse).toBe(true);
      // Le port 443 n'est pas le port par défaut de http : il reste écrit.
      if (!/:443\b/.test(adresse)) {
        expect(link?.href).toBe(href.replace(/^https:/, 'http:'));
        expect(link?.shown).toBe(shown);
      }
    }
  });
  it('2 048 signes au plus', () => {
    const base = 'https://exemple.fr/';
    expect(safeRichLink(base + 'a'.repeat(RICH_LINK_MAX - base.length))).not.toBeNull();
    expect(safeRichLink(base + 'a'.repeat(RICH_LINK_MAX - base.length + 1))).toBeNull();
    expect(RICH_LINK_MAX).toBe(2048);
  });
  it('la forme normalisée ne contient aucun signe que la grammaire des liens refuse', () => {
    for (const [, href] of ADRESSES_PERMISES) expect(href).not.toMatch(/[\s()<>"`\\]/);
  });
});

describe('caractères de contrôle : la même classe que la normalisation du texte riche', () => {
  it('tout signe que `normalizeRichText` retire ou change fait refuser l’adresse', () => {
    for (let code = 0; code <= 0x2100; code++) {
      const c = String.fromCharCode(code);
      if (normalizeRichText(`a${c}b`) !== `a${c}b`) expect(safeRichLink(`https://exemple.fr/${c}`), `U+${code.toString(16)}`).toBeNull();
    }
  });
});

describe('temps borné et pureté', () => {
  it('100 000 signes hostiles : refus immédiat', () => {
    for (const t of ['https://' + 'a'.repeat(100_000), 'https://' + '@'.repeat(100_000), 'mailto:' + 'a'.repeat(100_000) + '@', '[a'.repeat(50_000), 'mailto:' + 'a.'.repeat(50_000)]) {
      const t0 = Date.now();
      expect(safeRichLink(t)).toBeNull();
      expect(Date.now() - t0).toBeLessThan(200);
    }
  });
  it('le fichier n’importe rien, et ne touche ni fenêtre, ni processus', () => {
    const src = readFileSync('src/core/domain/rich-text-links.ts', 'utf8');
    expect(src).not.toMatch(/^import /m);
    expect(src).not.toMatch(/\bprocess\.|\bwindow\.|\bdocument\.|\brequire\(/);
  });
  it('le refus se dit en clair', () => {
    expect(RICH_LINK_REFUSAL).toBe('Seules les adresses https://, http:// et mailto: sont permises.');
  });
});
