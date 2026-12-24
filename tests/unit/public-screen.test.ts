/**
 * SCR-E4 (UC-30) : relais de l'écran public (processus principal seul relais), choix de l'écran et garde du canal
 * d'appel. Logique pure, sans Electron (`src/main/public-screen.ts`).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { choosePublicDisplay, isMainWindowSender, parsePublicState, planDisplayChange, PUBLIC_KEY_EVENT, PUBLIC_STATE_CHANNEL, PublicScreenRelay, publicScreenMode, publicWindowKey, type PublicState } from '../../src/main/public-screen';

const state = (over: Partial<PublicState> = {}): PublicState => ({
  titre: 'Hébergement',
  minuteur: { enMarche: true, secondesDeBase: 12, horodatage: 1_000_000 },
  noir: false,
  ...over,
});

describe('état reçu de la console', () => {
  it('ne garde que le titre, le minuteur et le noir : jamais de notes, de point suivant ni de données du projet', () => {
    const parsed = parsePublicState({ ...state(), notes: 'secret', suivant: 'Point 2', projet: { nom: 'X' } });
    expect(parsed).toEqual(state());
    expect(Object.keys(parsed!).sort()).toEqual(['minuteur', 'noir', 'titre']);
    expect(Object.keys(parsed!.minuteur).sort()).toEqual(['enMarche', 'horodatage', 'secondesDeBase']);
  });

  it('garde le temps prévu du point (D-565) et refuse un temps impossible', () => {
    const timed = (prevu: unknown) => ({ ...state(), minuteur: { ...state().minuteur, prevu } });
    expect(parsePublicState(timed(900))!.minuteur.prevu).toBe(900);
    for (const bad of [0, -1, 1.5, Number.NaN, '900', null]) expect(parsePublicState(timed(bad)), String(bad)).toBeNull();
  });

  it('refuse les formes invalides et borne le titre', () => {
    for (const bad of [null, 'x', 3, [], {}, state({ titre: 5 as unknown as string }), { ...state(), noir: 'oui' }, { ...state(), minuteur: null }, { ...state(), minuteur: { enMarche: true, secondesDeBase: -1, horodatage: 1 } }, { ...state(), minuteur: { enMarche: true, secondesDeBase: Number.NaN, horodatage: 1 } }, { ...state(), minuteur: { enMarche: 1, secondesDeBase: 1, horodatage: 1 } }]) {
      expect(parsePublicState(bad), JSON.stringify(bad)).toBeNull();
    }
    expect(parsePublicState(state({ titre: 'a'.repeat(5000) }))!.titre).toHaveLength(300);
  });
});

describe('relais du processus principal', () => {
  it('garde le dernier état, le rend à l’ouverture et prévient les écouteurs seulement d’un changement', () => {
    const relay = new PublicScreenRelay();
    const seen: PublicState[] = [];
    relay.onChange((s) => seen.push(s));
    expect(relay.last()).toBeNull();
    expect(relay.update({ junk: true })).toBe(false);
    expect(relay.update(state())).toBe(true);
    expect(relay.update(state())).toBe(false);
    expect(relay.update(state({ titre: 'Planning' }))).toBe(true);
    expect(relay.last()!.titre).toBe('Planning');
    expect(seen.map((s) => s.titre)).toEqual(['Hébergement', 'Planning']);
  });

  it('bascule l’écran noir (touches) sans toucher au reste, et le noir ne survit pas à la fermeture', () => {
    const relay = new PublicScreenRelay();
    expect(relay.toggleBlack()).toBeNull();
    relay.update(state());
    expect(relay.toggleBlack()!.noir).toBe(true);
    expect(relay.last()).toEqual(state({ noir: true }));
    expect(relay.toggleBlack()!.noir).toBe(false);
    relay.toggleBlack();
    relay.close();
    expect(relay.last()).toBeNull();
  });
});

describe('champ diapo (SCR-E5c) : JPEG data: borné', () => {
  const PREFIX = 'data:image/jpeg;base64,';
  const jpeg = `${PREFIX}/9j/4AAQSkZJRgABAQ==`;

  it('relaie un JPEG data: valide, et le garde dans l’état renvoyé à l’ouverture', () => {
    expect(parsePublicState(state({ diapo: jpeg }))!.diapo).toBe(jpeg);
    const relay = new PublicScreenRelay();
    expect(relay.update(state({ diapo: jpeg }))).toBe(true);
    expect(relay.last()).toEqual(state({ diapo: jpeg }));
    expect(relay.update(state({ diapo: `${PREFIX}/9j/` }))).toBe(true);
    expect(relay.update(state({ diapo: `${PREFIX}/9j/` }))).toBe(false);
  });

  it('accepte un base64 canonique à signature JPEG, avec 0, 1 ou 2 « = » de bourrage', () => {
    for (const payload of ['/9j/', '/9j/QUJD', '/9j/QUI=', '/9j/QQ==', '/9j/4AAQSkZJRgABAQ==']) {
      expect(parsePublicState(state({ diapo: PREFIX + payload }))!.diapo, payload).toBe(PREFIX + payload);
    }
    expect(Buffer.from('/9j/', 'base64').subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
  });

  it('refuse un base64 non canonique ou sans signature JPEG (FF D8 FF)', () => {
    const bad = [
      '/9j/A', // longueur non multiple de 4
      '/9j/AA', '/9j/AAA',
      '/9j/AA=A', // « = » au milieu
      '/9j/=AAA',
      '/9j/AAAA===',
      '/9j/AA===',
      'AAAA', // signature absente
      '/9j', // trop court pour porter la signature
      '/9j=',
      'iVBORw0K', // PNG (89 50 4E 47)
      'R0lGODlh', // GIF (47 49 46 38)
      '/9k/AAAA', // presque la signature
    ];
    for (const payload of bad) expect(parsePublicState(state({ diapo: PREFIX + payload })), payload).toBeNull();
    expect(parsePublicState(state({ diapo: `data:image/JPEG;base64,/9j/` }))).toBeNull();
  });

  it('une diapo absente (undefined) reste valide et n’ajoute pas le champ', () => {
    expect('diapo' in parsePublicState(state())!).toBe(false);
    expect('diapo' in parsePublicState({ ...state(), diapo: undefined })!).toBe(false);
  });

  it('refuse tout autre type, schéma ou contenu non base64 : l’état entier est refusé', () => {
    const bad: unknown[] = [
      'data:image/png;base64,iVBORw0K',
      'data:image/gif;base64,R0lGODlh',
      'data:image/JPEG;base64,/9j/',
      'data:image/jpg;base64,AAAA',
      'data:text/html;base64,PGgxPg==',
      'data:image/svg+xml;base64,AAAA',
      'javascript:alert(1)',
      'http://exemple.test/a.jpg',
      'https://exemple.test/a.jpg',
      'file:///etc/passwd',
      '',
      PREFIX,
      `${PREFIX}<script>`,
      `${PREFIX}AA AA`,
      `${PREFIX}AAAA\n`,
      `${PREFIX}AA=A`,
      `${PREFIX}AAAA===`,
      ` ${PREFIX}AAAA`,
      `DATA:IMAGE/JPEG;BASE64,AAAA`,
      null,
      42,
      { url: jpeg },
    ];
    for (const diapo of bad) expect(parsePublicState({ ...state(), diapo }), JSON.stringify(diapo)).toBeNull();
    const relay = new PublicScreenRelay();
    relay.update(state());
    expect(relay.update(state({ diapo: 'data:image/png;base64,iVBORw0K' }))).toBe(false);
    expect(relay.last()).toEqual(state());
  });

  it('plafonne à 8 Mio (longueur de la chaîne entière, préfixe compris)', () => {
    const MAX = 8 * 1024 * 1024;
    // Le préfixe fait 23 caractères : une chaîne de exactement MAX n'a pas un reste multiple de 4 (refusée
    // comme base64 non canonique) ; le plus grand état valide est donc MAX - 1, et +4 dépasse le plafond.
    const largest = PREFIX + '/9j/' + 'A'.repeat(MAX - 1 - PREFIX.length - 4);
    expect(largest).toHaveLength(MAX - 1);
    expect(parsePublicState(state({ diapo: largest }))!.diapo).toHaveLength(MAX - 1);
    expect(parsePublicState(state({ diapo: `${largest}AAAA` }))).toBeNull();
    expect(parsePublicState(state({ diapo: `${largest}A` }))).toBeNull();
  });

  it('l’écran noir reste prioritaire : l’état noir est relayé avec sa diapo valide (le masquage est fait par la page publique)', () => {
    const relay = new PublicScreenRelay();
    relay.update(state({ diapo: jpeg }));
    expect(relay.toggleBlack()).toEqual(state({ noir: true, diapo: jpeg }));
    expect(relay.last()!.diapo).toBe(jpeg);
    expect(parsePublicState(state({ noir: true, diapo: jpeg }))).toEqual(state({ noir: true, diapo: jpeg }));
    const src = readFileSync('src/renderer/public.tsx', 'utf8');
    expect(src).toMatch(/root\.dataset\.noir = String\(state === null \|\| state\.noir\)/);
  });

  it('rend le dernier état avec sa diapo à l’ouverture, et l’oublie à la fermeture', () => {
    const relay = new PublicScreenRelay();
    relay.update(state({ diapo: jpeg }));
    relay.update(state({ titre: 'Planning', diapo: `${PREFIX}/9j/` }));
    expect(relay.last()).toEqual(state({ titre: 'Planning', diapo: `${PREFIX}/9j/` }));
    relay.close();
    expect(relay.last()).toBeNull();
  });
});

describe('choix de l’écran', () => {
  const d = (id: number, x: number) => ({ id, bounds: { x, y: 0, width: 1920, height: 1080 } });
  it('prend un écran autre que celui de la fenêtre principale, sinon aucun (fenêtre ordinaire)', () => {
    expect(choosePublicDisplay([d(1, 0), d(2, 1920)], 1)?.id).toBe(2);
    expect(choosePublicDisplay([d(2, 1920), d(1, 0)], 2)?.id).toBe(1);
    expect(choosePublicDisplay([d(1, 0)], 1)).toBeNull();
    expect(choosePublicDisplay([], 1)).toBeNull();
  });
  it('préfère l’écran le plus proche à droite quand il y en a plusieurs', () => {
    expect(choosePublicDisplay([d(1, 0), d(3, 3840), d(2, 1920)], 1)?.id).toBe(2);
  });
});

describe('garde du canal d’appel', () => {
  it('n’admet que la fenêtre principale', () => {
    expect(isMainWindowSender(7, 7)).toBe(true);
    expect(isMainWindowSender(8, 7)).toBe(false);
    expect(isMainWindowSender(7, null)).toBe(false);
  });
});

describe('préload de l’écran public', () => {
  it('n’expose que onState, sans invoke, et sur le même canal que le relais', () => {
    const src = readFileSync('src/preload/preload-public.ts', 'utf8');
    expect(src).toContain(`'${PUBLIC_STATE_CHANNEL}'`);
    expect(src).not.toMatch(/\binvoke\b|\bsendSync\b|\.send\(/);
    expect(src).toMatch(/exposeInMainWorld\('publicScreen', \{\s*onState/);
  });
  it('la page publique n’importe ni App ni le client d’API', () => {
    const src = readFileSync('src/renderer/public.tsx', 'utf8');
    expect(src).not.toMatch(/from '\.\/App'|api\/client|projectOs/);
  });
});

describe('mandat D-288, tranche B-1 (L2bis-D8) : écran de projection débranché puis rebranché', () => {
  const d = (id: number, x: number) => ({ id, bounds: { x, y: 0, width: 1920, height: 1080 } });
  it('écran de la fenêtre publique débranché : repliée (jamais laissée en plein écran sur un écran absent)', () => {
    expect(planDisplayChange([d(1, 0)], 1, { ecran: 2, replie: false })).toEqual({ action: 'replier' });
    // Un autre écran disparaît (pas celui de la projection) : rien ne bouge.
    expect(planDisplayChange([d(1, 0), d(2, 1920)], 1, { ecran: 2, replie: false })).toEqual({ action: 'aucune' });
  });
  it('écran rebranché : la fenêtre repliée retourne en plein écran sur l’écran de projection, choisi comme à l’ouverture', () => {
    expect(planDisplayChange([d(1, 0), d(2, 1920)], 1, { ecran: null, replie: true })).toEqual({ action: 'placer', display: d(2, 1920) });
    expect(planDisplayChange([d(1, 0), d(3, 3840), d(2, 1920)], 1, { ecran: null, replie: true })).toEqual({ action: 'placer', display: d(2, 1920) });
    // Ouverte sans second écran, puis projecteur branché : elle s'y place aussi.
    expect(planDisplayChange([d(1, 0), d(2, 1920)], 1, { ecran: null, replie: false })).toEqual({ action: 'placer', display: d(2, 1920) });
  });
  it('toujours un seul écran : rien (la fenêtre reste ordinaire sur l’écran de la console)', () => {
    expect(planDisplayChange([d(1, 0)], 1, { ecran: null, replie: true })).toEqual({ action: 'aucune' });
    expect(planDisplayChange([], 1, { ecran: null, replie: true })).toEqual({ action: 'aucune' });
  });
  it('état dit à la console : plein écran, fenêtre ordinaire ou repliée', () => {
    expect(publicScreenMode({ ecran: 2, replie: false })).toBe('plein-ecran');
    expect(publicScreenMode({ ecran: null, replie: false })).toBe('fenetre');
    expect(publicScreenMode({ ecran: null, replie: true })).toBe('replie');
  });
});

describe('mandat D-288, tranche B-1 (L2bis-D1, D7) : touches de la fenêtre publique', () => {
  const k = (key: string, over: Partial<{ type: string; isAutoRepeat: boolean; control: boolean; alt: boolean; meta: boolean }> = {}) => ({ type: 'keyDown', key, isAutoRepeat: false, ...over });
  it('Espace et Échap : écran noir (inchangé depuis SCR-E4)', () => {
    expect(publicWindowKey(k(' '))).toEqual({ action: 'noir' });
    expect(publicWindowKey(k('Escape'))).toEqual({ action: 'noir' });
  });
  it('télécommande (Page suivante, Page précédente, flèches, B) : relayée telle quelle à la console, seule à savoir ce qu’elle commande', () => {
    for (const key of ['PageDown', 'PageUp', 'ArrowRight', 'ArrowLeft', 'b', '.', 'Home', 'End']) expect(publicWindowKey(k(key))).toEqual({ action: 'relayer', touche: key });
    expect(PUBLIC_KEY_EVENT).toBe('publicScreen.key');
    // Le nom est le même côté console (aucune dépendance de la fenêtre vers le principal : constante recopiée, vérifiée ici).
    expect(readFileSync('src/renderer/features/meetings/SlidesPane.tsx', 'utf8')).toContain(`PUBLIC_KEY_EVENT = '${PUBLIC_KEY_EVENT}'`);
  });
  it('relâchement, répétition, combinaisons et noms démesurés : ignorés', () => {
    expect(publicWindowKey(k('PageDown', { type: 'keyUp' }))).toBeNull();
    expect(publicWindowKey(k('PageDown', { isAutoRepeat: true }))).toBeNull();
    expect(publicWindowKey(k(' ', { isAutoRepeat: true }))).toBeNull();
    expect(publicWindowKey(k('r', { control: true }))).toBeNull();
    expect(publicWindowKey(k('F4', { alt: true }))).toBeNull();
    expect(publicWindowKey(k('q', { meta: true }))).toBeNull();
    expect(publicWindowKey(k(''))).toBeNull();
    expect(publicWindowKey(k('x'.repeat(17)))).toBeNull();
  });
  it('le relais vers la console ne porte qu’un nom de touche : aucun état, aucune note', () => {
    const r = publicWindowKey(k('PageDown'));
    expect(Object.keys(r!).sort()).toEqual(['action', 'touche']);
  });
});
