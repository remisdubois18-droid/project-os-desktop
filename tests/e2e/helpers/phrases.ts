/**
 * Phrases montrées par la page ouverte (NOV-04 et NOV-22, audit du 21/12/2026) : les textes visibles, un par bloc, coupés en phrases ;
 * rend celles qui dépassent la longueur admise ou qui contiennent un mot banni du lexique. Un texte replié ne compte pas.
 */
import type { Page } from '@playwright/test';
import { bannedWordsIn, MAX_SENTENCE_WORDS, sentencesOf, wordCount } from '../../../src/core/ui/lexique';

const TEXTES = `(() => {
  const enLigne = new Set(['STRONG', 'B', 'EM', 'I', 'CODE', 'KBD', 'A', 'ABBR', 'SPAN', 'BR', 'SMALL', 'MARK', 'BUTTON']);
  const vu = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden'; };
  const bloc = (e) => Array.from(e.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim()) && Array.from(e.querySelectorAll('*')).every((x) => enLigne.has(x.tagName));
  return Array.from(document.querySelectorAll('#contenu *, [role=dialog] *, body > :not(#root) *'))
    .filter((e) => vu(e) && bloc(e) && !(e.parentElement && bloc(e.parentElement)))
    .map((e) => e.innerText ?? e.textContent);
})()`;

export async function phrasesARevoir(page: Page): Promise<string[]> {
  const textes = (await page.evaluate(TEXTES)) as string[];
  return [...new Set(textes)].flatMap((t) => [
    ...sentencesOf(t).filter((p) => wordCount(p) > MAX_SENTENCE_WORDS).map((p) => `${wordCount(p)} mots : ${p}`),
    ...bannedWordsIn(t).map((m) => `mot banni « ${m} » : ${t}`),
  ]);
}
