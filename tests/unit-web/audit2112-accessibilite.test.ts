/**
 * Accessibilité (audit du 21/12/2026) : règles pures du menu repliable (ERG-04), des raccourcis (ERG-18), de la taille du texte
 * (DSA-23), du parcours des cartes (DSA-17), et contrôle du source pour les tableaux sans titre (DSA-14).
 * Le comportement à l'écran est joué dans `tests/e2e/audit2112-accessibilite.spec.ts`.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SPACES } from '../../src/core/ui/spaces';
import { nextCard, type CardBox } from '../../src/renderer/components/roving-cards';
import { findShortcuts, SHORTCUT_GROUPS } from '../../src/renderer/features/help/shortcuts-help';
import { keepMenuShown, menuShown, windowSize } from '../../src/renderer/shell/menu-fold';
import { appShortcut, type ShortcutKey } from '../../src/renderer/shell/shortcuts';
import { parseTextSize } from '../../src/renderer/shell/text-size';

const memoire = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('ERG-04 — menu repliable', () => {
  const largeur = (px: number) => (q: string) => ({ matches: px <= Number(/([\d.]+)px/.exec(q)![1]) });

  it('la taille suit la largeur : 720 px et 1200 px sont les limites', () => {
    expect([341, 720, 721, 1199, 1200, 1366].map((px) => windowSize(largeur(px)))).toEqual(['petite', 'petite', 'moyenne', 'moyenne', 'grande', 'grande']);
  });

  it('montré au départ en grande fenêtre seulement ; le choix est retenu à part pour chaque taille', () => {
    const poste = memoire();
    expect([menuShown('petite', poste), menuShown('moyenne', poste), menuShown('grande', poste)]).toEqual([false, false, true]);
    keepMenuShown('moyenne', true, poste);
    expect([menuShown('moyenne', poste), menuShown('grande', poste)]).toEqual([true, true]);
    keepMenuShown('grande', false, poste);
    expect([menuShown('moyenne', poste), menuShown('grande', poste)]).toEqual([true, false]);
  });

  it('stockage refusé : la règle de départ, sans erreur', () => {
    const refuse = {
      getItem: () => {
        throw new Error('refusé');
      },
      setItem: () => {
        throw new Error('refusé');
      },
    };
    expect(menuShown('grande', refuse)).toBe(true);
    expect(() => keepMenuShown('grande', false, refuse)).not.toThrow();
  });
});

describe('ERG-18 — raccourcis', () => {
  const touche = (p: Partial<ShortcutKey>): ShortcutKey => ({ key: '', code: '', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, repeat: false, isComposing: false, defaultPrevented: false, ...p });

  it('Ctrl + N, Ctrl + S et Ctrl + 1 à 5, clavier français compris', () => {
    expect(appShortcut(touche({ key: 'n', code: 'KeyN' }))).toEqual({ kind: 'new' });
    expect(appShortcut(touche({ key: 'S', code: 'KeyS' }))).toEqual({ kind: 'save' });
    // Rangée du haut d'un clavier français : « & » sans Maj.
    expect(appShortcut(touche({ key: '&', code: 'Digit1' }))).toEqual({ kind: 'space', index: 0 });
    expect(appShortcut(touche({ key: '5', code: 'Numpad5' }))).toEqual({ kind: 'space', index: 4 });
    expect(appShortcut(touche({ key: '6', code: 'Digit6' }))).toBeNull();
    // Pavé numérique sans Verr Num : Ctrl + Fin et Ctrl + flèche servent à écrire.
    expect(appShortcut(touche({ key: 'End', code: 'Numpad1' }))).toBeNull();
    expect(appShortcut(touche({ key: 'ArrowLeft', code: 'Numpad4' }))).toBeNull();
  });

  it('jamais sans Ctrl, avec AltGr, avec Maj, en répétition, pendant une composition ou si l’écran a déjà pris la touche', () => {
    for (const p of [{ ctrlKey: false }, { altKey: true }, { shiftKey: true }, { repeat: true }, { isComposing: true }, { defaultPrevented: true }]) {
      expect(appShortcut(touche({ key: 'n', code: 'KeyN', ...p })), JSON.stringify(p)).toBeNull();
    }
  });

  it('D-601 : Ctrl + Maj + 1 à 8 pour les espaces du projet, Ctrl + / pour la liste, jamais avec AltGr', () => {
    // Rangée du haut d'un clavier français avec Maj : « 1 » ; clavier américain : « ! ».
    expect(appShortcut(touche({ key: '1', code: 'Digit1', shiftKey: true }))).toEqual({ kind: 'project-space', index: 0 });
    expect(appShortcut(touche({ key: '*', code: 'Digit8', shiftKey: true }))).toEqual({ kind: 'project-space', index: 7 });
    expect(appShortcut(touche({ key: '9', code: 'Digit9', shiftKey: true }))).toBeNull();
    expect(appShortcut(touche({ key: '/', code: 'Period', shiftKey: true }))).toEqual({ kind: 'help' });
    expect(appShortcut(touche({ key: '/', code: 'NumpadDivide' }))).toEqual({ kind: 'help' });
    expect(appShortcut(touche({ key: '/', code: 'Slash', altKey: true }))).toBeNull();
    expect(appShortcut(touche({ key: '/', code: 'Slash', ctrlKey: false }))).toBeNull();
  });

  it('D-601 : la fenêtre des raccourcis trouve une touche, un effet ou un groupe entier, sans tenir compte des accents', () => {
    expect(findShortcuts('')).toHaveLength(SHORTCUT_GROUPS.length);
    expect(findShortcuts('ctrl enregistrer').flatMap((g) => g.rows.map((r) => r.keys))).toEqual(['Ctrl + S']);
    expect(findShortcuts('kanban').find((g) => g.title === 'Kanban')?.rows).toHaveLength(SHORTCUT_GROUPS.find((g) => g.title === 'Kanban')!.rows.length);
    expect(findShortcuts('zzz')).toEqual([]);
  });

  it('l’Aide cite chaque raccourci général, et les parties dans leur ordre', () => {
    const lignes = SHORTCUT_GROUPS[0]!.rows;
    for (const t of ['Ctrl + K', 'Ctrl + N', 'Ctrl + S', 'Ctrl + Maj + 1 à 8', 'Ctrl + /']) expect(lignes.map((l) => l.keys)).toContain(t);
    SPACES.forEach((s, i) => expect(lignes.find((l) => l.keys === `Ctrl + ${i + 1}`)?.does).toContain(`« ${s.label} »`));
    expect(SPACES).toHaveLength(5);
  });
});

describe('ERG-18 — Ctrl + S ne valide jamais un acte', () => {
  it('les boutons d’une décision, d’un visa, d’un vote ou d’un arbitrage ne sont pas marqués', () => {
    const racine = join(__dirname, '../../src/renderer');
    const marques: string[] = [];
    for (const f of readdirSync(racine, { recursive: true, encoding: 'utf8' }).filter((x) => x.endsWith('.tsx'))) {
      for (const m of readFileSync(join(racine, f), 'utf8').matchAll(/data-shortcut="save"[\s\S]*?<\/Button>/g)) marques.push(m[0]);
    }
    expect(marques.length).toBeGreaterThan(20);
    expect(marques.filter((b) => /décision|visa|bulletin|réponse|arbitrage|export|Clôturer|Valider/i.test(b.slice(b.lastIndexOf('>', b.length - 10))))).toEqual([]);
  });
});

describe('DSA-23 — taille du texte', () => {
  it('une valeur inconnue rend la taille normale', () => {
    expect(['grande', 'tres-grande', 'normale', null, '18px'].map(parseTextSize)).toEqual(['grande', 'tres-grande', 'normale', 'normale', 'normale']);
  });
});

describe('DSA-17 — flèches entre les cartes', () => {
  const boite = (group: number, left: number, top: number): CardBox => ({ group, left, top });

  it('colonnes : haut et bas dans la colonne, gauche et droite vers la carte voisine à la même hauteur', () => {
    const b = [boite(0, 0, 0), boite(0, 0, 50), boite(0, 0, 100), boite(1, 200, 0), boite(1, 200, 60)];
    expect(nextCard(b, 0, 'ArrowDown', 'columns')).toBe(1);
    expect(nextCard(b, 2, 'ArrowDown', 'columns')).toBeNull();
    expect(nextCard(b, 1, 'ArrowRight', 'columns')).toBe(4);
    expect(nextCard(b, 3, 'ArrowLeft', 'columns')).toBe(0);
    expect(nextCard(b, 3, 'ArrowRight', 'columns')).toBeNull();
  });

  it('grille : ordre de lecture à gauche et à droite, même colonne en haut et en bas', () => {
    const b = [boite(0, 0, 0), boite(0, 200, 0), boite(0, 400, 0), boite(0, 0, 100), boite(0, 200, 100), boite(1, 0, 300)];
    expect(nextCard(b, 2, 'ArrowRight', 'grid')).toBe(3);
    expect(nextCard(b, 1, 'ArrowDown', 'grid')).toBe(4);
    expect(nextCard(b, 4, 'ArrowUp', 'grid')).toBe(1);
    expect(nextCard(b, 4, 'ArrowDown', 'grid')).toBeNull();
    expect(nextCard(b, 4, 'ArrowRight', 'grid')).toBeNull();
  });
});

describe('DSA-14 — tableaux', () => {
  const racine = join(__dirname, '../../src/renderer');
  const sources = readdirSync(racine, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx'));

  it('chaque tableau a un titre lu, et aucun en-tête n’est vide', () => {
    const sansTitre: string[] = [];
    const enTeteVide: string[] = [];
    for (const f of sources) {
      const s = readFileSync(join(racine, f), 'utf8');
      for (const m of s.matchAll(/<table\b/g)) {
        const tableau = s.slice(m.index, s.indexOf('</table>', m.index));
        const balise = tableau.slice(0, tableau.indexOf('<', 1));
        if (!balise.includes('aria-label') && !tableau.includes('<caption')) sansTitre.push(`${f}:${s.slice(0, m.index).split('\n').length}`);
      }
      if (/<th(?:\s+scope="\w+")?\s*(?:\/>|><\/th>)/.test(s)) enTeteVide.push(f);
    }
    // Tableaux écrits par la personne ou venus d'un texte : leur titre est celui du texte qui les entoure.
    expect(sansTitre.filter((x) => !/^(features\/help\/markdown|components\/)/.test(x.replaceAll('\\', '/')))).toEqual([]);
    expect(enTeteVide).toEqual([]);
  });
});
