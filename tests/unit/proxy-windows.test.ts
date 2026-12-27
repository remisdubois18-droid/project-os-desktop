/** D-652 : réponse de Windows lue, et question posée au bon moment. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseProxyList } from '../../src/backend/util/proxy';
import { proxyFinder } from '../../src/main/proxy-finder';

describe('réponse de Windows', () => {
  it('proxy, proxy chiffré, liaison directe, SOCKS', () => {
    expect(parseProxyList('PROXY proxy.exemple.fr:8080; HTTPS [2001:db8::1]:443;DIRECT;SOCKS5 s:1080')).toEqual([
      { kind: 'proxy', secure: false, host: 'proxy.exemple.fr', port: 8080 },
      { kind: 'proxy', secure: true, host: '2001:db8::1', port: 443 },
      { kind: 'direct' },
      { kind: 'other' },
    ]);
  });
  it('vide ou illisible : liaison directe', () => {
    for (const r of ['', ';', 'PROXY', 'PROXY sans-port', 'PROXY a:0', 'PROXY a:99999', 'PROXY nom:mdp@a:80']) expect(parseProxyList(r), r).toEqual([{ kind: 'direct' }]);
  });
});

describe('question à Windows', () => {
  const monte = () => {
    const suivi: string[] = [];
    let ouvert = 0;
    const etat = { t: 0, reseau: 'bureau', rate: false, muet: false, lente: '' };
    const cherche = proxyFinder({
      resolve: async (url) => {
        suivi.push(`${url} ${ouvert > 0 ? 'noms ouverts' : 'noms coupés'}`);
        if (etat.muet || url === etat.lente) return new Promise<string>(() => undefined);
        if (etat.rate) throw new Error('illisible');
        return `PROXY ${etat.reseau}:80`;
      },
      reload: async () => void suivi.push(ouvert > 0 ? 'relu' : 'relu, noms coupés'),
      network: () => etat.reseau,
      withNames: async (travail) => {
        ouvert++;
        try {
          return await travail();
        } finally {
          ouvert--;
        }
      },
      now: () => etat.t,
      waitMs: 30,
    });
    return { suivi, etat, cherche, ouverts: () => ouvert };
  };

  it('seule l’origine est donnée, les noms sont ouverts, la réponse sert une minute', async () => {
    const { suivi, etat, cherche } = monte();
    expect(await cherche('https://a.exemple.fr/chemin?cle=secret')).toBe('PROXY bureau:80');
    etat.t = 59_000;
    await cherche('https://a.exemple.fr');
    expect(suivi).toEqual(['relu', 'https://a.exemple.fr noms ouverts']);
    etat.t = 61_000;
    await cherche('https://a.exemple.fr');
    expect(suivi).toHaveLength(3);
  });
  it('réseau changé ou demi-heure passée : réglage relu', async () => {
    const { suivi, etat, cherche } = monte();
    await cherche('https://a.exemple.fr');
    etat.reseau = 'maison';
    expect(await cherche('https://a.exemple.fr')).toBe('PROXY maison:80');
    etat.t = 31 * 60_000;
    await cherche('https://a.exemple.fr');
    expect(suivi.filter((s) => s === 'relu')).toHaveLength(3);
  });
  it('script muet : attente courte, une fois par minute, et la recherche de noms est recoupée', async () => {
    const { suivi, etat, cherche, ouverts } = monte();
    etat.muet = true;
    await expect(cherche('https://a.exemple.fr')).rejects.toThrow('pas de réponse à temps');
    expect(ouverts()).toBe(0);
    expect(await cherche('https://b.exemple.fr')).toBe('DIRECT');
    // Retour au bureau : rien n'est retenu de l'attente précédente.
    etat.muet = false;
    etat.reseau = 'retour';
    expect(await cherche('https://b.exemple.fr')).toBe('PROXY retour:80');
    expect(suivi.filter((s) => s === 'relu')).toHaveLength(2);
  });
  it('une adresse lente, ou une attente d’avant le changement de réseau, ne change rien aux autres', async () => {
    const { etat, cherche } = monte();
    expect(await cherche('https://a.exemple.fr')).toBe('PROXY bureau:80');
    etat.lente = 'https://lente.exemple.fr';
    await expect(cherche(etat.lente)).rejects.toThrow('pas de réponse à temps');
    expect(await cherche(etat.lente)).toBe('DIRECT');
    expect(await cherche('https://a.exemple.fr')).toBe('PROXY bureau:80');
    expect(await cherche('https://b.exemple.fr')).toBe('PROXY bureau:80');

    etat.reseau = 'maison';
    const ancienne = cherche(etat.lente);
    etat.reseau = 'vpn';
    expect(await cherche('https://a.exemple.fr')).toBe('PROXY vpn:80');
    await expect(ancienne).rejects.toThrow('pas de réponse à temps');
    expect(await cherche('https://c.exemple.fr')).toBe('PROXY vpn:80');
  });
  it('un échec n’est pas gardé ; une adresse qui n’est pas du web ne pose aucune question', async () => {
    const { suivi, etat, cherche } = monte();
    etat.rate = true;
    await expect(cherche('https://a.exemple.fr')).rejects.toThrow('illisible');
    etat.rate = false;
    expect(await cherche('https://a.exemple.fr')).toBe('PROXY bureau:80');
    expect(await cherche('file:///c:/x')).toBe('DIRECT');
    expect(suivi).toHaveLength(3);
  });
});

it('aucune demande de la partie locale n’oublie le proxy : `fetch` n’est appelé que par `outbound.ts`', () => {
  const racine = join(__dirname, '../../src/backend');
  const fautes = readdirSync(racine, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.ts$/.test(f) && !f.replace(/\\/g, '/').endsWith('util/outbound.ts'))
    .filter((f) => /boundedFetch\(\s*fetch\b|\?\? fetch\b|(?<![\w.$]|function |async )fetch\((?!deviceId|transport|want|link|\))/.test(readFileSync(join(racine, f), 'utf8').replace(/^\s*(\*|\/\/).*$/gm, '')));
  expect(fautes).toEqual([]);
});
