/**
 * T5b, étape 5 (UC-16) — fenêtre du collage de plusieurs lignes, rendu statique, et phrases exactes du collage. Le comportement
 * (coller, aperçu, créer, arrêter, focus) est prouvé par `tests/e2e/t5-collage.spec.ts` et `t5-collage` (intégration). Aucun mot
 * interdit par `m1-mots-ecrans`. Essai écrit dans la même passe que le code (écart dit au journal).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { normalizePaste } from '../../src/core/domain/board-paste';
import { KanbanPasteDialog, pasteResultSentence, type KanbanPasteDialogProps } from '../../src/renderer/features/projects/views/KanbanPasteDialog';
import * as M from '../../src/renderer/features/projects/views/kanban-paste-messages';
import type { PastePhase, PasteOutcome } from '../../src/renderer/features/projects/views/use-paste-cards';

const lines = (n: number) => Array.from({ length: n }, (_, i) => `Titre ${i + 1}`);
const done = (over: Partial<PasteOutcome> = {}): Extract<PastePhase, { kind: 'done' }> => ({ kind: 'done', lines: lines(5), outcome: { created: [], placed: 0, stopped: false, failure: null, ...over } });
const html = (phase: PastePhase, props: Partial<KanbanPasteDialogProps> = {}) =>
  renderToStaticMarkup(createElement(KanbanPasteDialog, { phase, columnLabel: 'À faire', limitNote: null, hiddenCount: 0, onCreate: () => undefined, onStop: () => undefined, onClose: () => undefined, ...props }));
const item = (n: number) => ({ id: `i${n}` }) as never;

describe('phrases du collage (exactes)', () => {
  it('l’aide, les boutons, l’aperçu et le renvoi du formulaire du haut', () => {
    expect(M.PASTE_HELP).toBe('Collez plusieurs lignes : chaque ligne devient une carte. Les lignes vides sont ignorées et la puce du début de ligne n’est pas gardée. Jusqu’à 50 cartes à la fois.');
    expect([M.PASTE_CREATE, M.PASTE_CANCEL, M.PASTE_STOP, M.PASTE_CLOSE]).toEqual(['Créer', 'Annuler', 'Arrêter', 'Fermer']);
    expect(M.pasteTitle(12, 'À faire')).toBe('Créer 12 cartes dans « À faire » ?');
    expect(M.pasteTitle(2, 'À faire')).toBe('Créer 2 cartes dans « À faire » ?');
    expect(M.pasteMore(3)).toBe('et 3 autres');
    expect(M.PASTE_TOP_FORM).toBe('Le collage de plusieurs lignes se fait dans « + Ajouter une carte », en bas de la colonne.');
  });
  it('les refus disent le nombre ou le numéro de la ligne et que rien n’est créé', () => {
    const refusal = (text: string) => {
      const r = normalizePaste(text);
      if (r.ok) throw new Error('accepté');
      return M.pasteRefusal(r.refusal);
    };
    expect(refusal(lines(51).join('\n'))).toBe('Le texte collé compte 51 lignes : le maximum est 50 cartes à la fois. Aucune carte n’a été créée ; collez-en moins.');
    expect(refusal(`a\n${'x'.repeat(501)}`)).toBe('La ligne 2 compte 501 signes : le maximum est 500 par ligne. Aucune carte n’a été créée ; raccourcissez-la.');
    expect(refusal('a'.repeat(20_001))).toBe('Le texte collé compte 20001 signes : le maximum est 20000. Aucune carte n’a été créée.');
  });
  it('limite, type à champ obligatoire, progression et résultats', () => {
    expect(M.pasteLimit('À faire', 5, 5, 3)).toBe('La colonne « À faire » compte 5 cartes sur 5 : en ajouter 3 dépasse sa limite. Vous pouvez créer les cartes quand même.');
    expect(M.pasteNeedsSheet('Risque')).toContain('le collage n’est pas proposé');
    expect(M.pasteRunning(12, 40)).toBe('Création en cours : 12 cartes créées sur 40.');
    expect(M.pasteDone(1)).toBe('1 carte créée sur 1.');
    expect(M.pasteStopped(12, 40)).toBe('Création arrêtée : 12 cartes créées sur 40. Les cartes déjà créées restent.');
    expect(M.pasteHidden(1)).toBe('Une carte créée est masquée par le filtre actif.');
    expect(M.pasteHidden(3)).toBe('3 cartes créées sont masquées par le filtre actif.');
  });
  it('un nom de colonne cité est entier ou coupé de façon idempotente', () => {
    const long = 'é'.repeat(80);
    const cut = M.pasteTitle(2, long);
    expect(cut).toBe(M.pasteTitle(2, cut.slice('Créer 2 cartes dans « '.length, -' » ?'.length)));
  });
  it('le mot « copie » ne désigne jamais une carte et aucun mot de jargon n’apparaît', () => {
    const all = [M.PASTE_HELP, M.PASTE_TOP_FORM, M.pasteTitle(2, 'x'), M.pasteLimit('x', 1, 1, 1), M.pasteFailed(1, 3, 'motif'), M.pasteNotPlaced(1, 'x', 'motif')].join(' ');
    expect(all).not.toMatch(/\bcopie\b/i);
    expect(all).not.toMatch(/workflow|objet|trait\b|Studio|dérogation/i);
  });
});

describe('fenêtre du collage', () => {
  it('aperçu : titre, les 10 premiers titres, « et N autres », Annuler et Créer ; un titre hostile est un texte', () => {
    const out = html({ kind: 'preview', lines: [...lines(11), '<img src=x onerror=alert(1)>', '=2+2'] });
    expect(out).toContain('Créer 13 cartes dans « À faire » ?');
    expect(out).toContain('>Titre 10<');
    expect(out).not.toContain('>Titre 11<');
    expect(out).toContain('et 3 autres');
    expect(out).toContain('>Annuler<');
    expect(out).toContain('>Créer<');
    expect(out).toContain(M.PASTE_HELP);
    const hostile = html({ kind: 'preview', lines: ['<img src=x onerror=alert(1)>'] });
    expect(hostile).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(hostile).not.toContain('<img');
  });
  it('aperçu : la limite de la colonne est dite dans la fenêtre, sans bouton de refus', () => {
    const out = html({ kind: 'preview', lines: lines(3) }, { limitNote: M.pasteLimit('À faire', 5, 5, 3) });
    expect(out).toContain('data-testid="paste-limit"');
    expect(out).toContain('dépasse sa limite');
    expect(out).toContain('data-testid="paste-create"');
    expect(html({ kind: 'preview', lines: lines(3) })).not.toContain('paste-limit');
  });
  it('création en cours : progression annoncée et bouton Arrêter ; ni Créer ni Annuler', () => {
    const out = html({ kind: 'running', lines: lines(40), done: 12 });
    expect(out).toContain('role="status"');
    expect(out).toContain('Création en cours : 12 cartes créées sur 40.');
    expect(out).toContain('data-testid="paste-stop"');
    expect(out).toContain('data-autofocus');
    expect(out).not.toContain('paste-create');
  });
  it('résultat : phrase annoncée et focalisable ; fin, arrêt, échec de création, échec de rangement, cartes masquées', () => {
    const ok = html(done({ created: [item(1), item(2), item(3), item(4), item(5)], placed: 5 }), { hiddenCount: 2 });
    expect(ok).toContain('tabindex="-1"');
    expect(ok).toContain('5 cartes créées sur 5.');
    expect(ok).toContain('2 cartes créées sont masquées par le filtre actif.');
    expect(ok).toContain('data-testid="paste-close"');
    expect(pasteResultSentence(done({ created: [item(1), item(2)], stopped: true }), 'À faire')).toBe('Création arrêtée : 2 cartes créées sur 5. Les cartes déjà créées restent.');
    expect(pasteResultSentence(done({ created: [item(1), item(2)], failure: { line: 3, stage: 'create', reason: 'Refus' } }), 'À faire')).toBe(
      '2 cartes créées sur 5 : la ligne 3 n’a pas pu être créée (Refus). Les cartes déjà créées restent ; les suivantes ne sont pas faites.',
    );
    expect(pasteResultSentence(done({ created: [item(1), item(2), item(3)], placed: 2, failure: { line: 3, stage: 'place', reason: 'Refus' } }), 'À faire')).toContain('la suivante est restée dans la première colonne');
  });
});
