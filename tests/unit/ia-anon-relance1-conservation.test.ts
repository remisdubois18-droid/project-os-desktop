/**
 * IA-ANON, relance 1 (I4) — `store: false` : rien n'est présenté comme documenté ni comme une demande « ne rien
 * conserver » tant que la documentation officielle du service n'a pas été lue et citée. Code, aperçu et guide.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RETENTION_NOT_SENT, RETENTION_REQUESTED, RETENTION_VERIFIED } from '../../src/core/providers/retention';

const read = (path: string) => readFileSync(path, 'utf8');

describe('I4 — `store: false` : transmis, effet non vérifié', () => {
  it('le relevé dit qu’aucune documentation officielle n’a été lue pour ce paramètre', () => {
    expect(RETENTION_VERIFIED).toEqual({ openai: false });
  });

  it('mention de l’aperçu : paramètre transmis, effet non vérifié, conservation ordinaire inchangée ; aucune promesse', () => {
    expect(RETENTION_REQUESTED).toContain('store: false');
    expect(RETENTION_REQUESTED).toContain('transmis');
    expect(RETENTION_REQUESTED).toContain('non vérifié');
    expect(RETENTION_REQUESTED).toContain('ne change pas la conservation ordinaire du service');
    for (const text of [RETENTION_REQUESTED, RETENTION_NOT_SENT]) {
      for (const promise of ['documenté', 'La demande « ne rien conserver » est envoyée', 'rien n’est gardé', 'rien n’est conservé', 'aucune conservation', 'garantit']) expect(text, promise).not.toContain(promise);
    }
  });

  it('code : ni `retention.ts` ni `protocols.ts` ne présentent le paramètre comme documenté', () => {
    for (const path of ['src/core/providers/retention.ts', 'src/core/providers/protocols.ts']) {
      const lines = read(path).split('\n').filter((l) => /store|noRetention|conserver/i.test(l));
      for (const l of lines) expect(l, `${path} : ${l.trim()}`).not.toMatch(/paramètre documenté|documente un paramètre|est documenté par le service/);
    }
    expect(read('src/core/providers/retention.ts')).toContain('non vérifié');
  });

  it('guide : le paragraphe dit « non vérifié » et ne décrit plus l’effet du paramètre comme un fait', () => {
    const guide = read('docs/guide/12-connecteurs-assistants.md');
    const at = guide.indexOf('**IA de ce poste d’abord');
    expect(at).toBeGreaterThan(0);
    const paragraph = guide.slice(at, guide.indexOf('**Limites.**', at)).replace(/\s+/g, ' ');
    expect(paragraph).toContain('non vérifié');
    expect(paragraph).toContain('ne change pas la conservation ordinaire du service');
    expect(paragraph).not.toContain('qui demande au service de ne pas garder la réponse');
    expect(paragraph).not.toContain('référence du paramètre');
  });
});
