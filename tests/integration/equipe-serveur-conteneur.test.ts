/**
 * Le petit serveur dans son vrai conteneur (D-541), tel que le mode d'emploi le dit, et quatre ordinateurs qui s'échangent un projet à travers lui.
 * À la demande : `EQUIPE_CONTENEUR=1 npx vitest run tests/integration/equipe-serveur-conteneur.test.ts`. Il faut Docker, et openssl pour le relais.
 */
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as tls from 'node:tls';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ana, equipeAssemblee, membre, ordinateur, passage, profil, renomme, tour, type Ordinateur } from '../helpers/equipe-assemblee';

const voulu = process.env.EQUIPE_CONTENEUR === '1';
const docker = (...args: string[]): string => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const attends = (ms: number) => new Promise((f) => setTimeout(f, ms));
const portLibre = (): Promise<number> => new Promise((fait) => {
  const s = createServer().listen(0, '127.0.0.1', () => {
    const { port } = s.address() as AddressInfo;
    s.close(() => fait(port));
  });
});

describe.skipIf(!voulu)('petit serveur en conteneur', () => {
  const marque = `equipe-essai-${randomUUID().slice(0, 8)}`;
  const [image, reseau] = [marque, marque];
  const conteneurs = new Set<string>();
  const volumes = new Set<string>();
  let travail: string;

  beforeAll(() => {
    travail = mkdtempSync(join(tmpdir(), 'pos-conteneur-'));
    execFileSync(process.execPath, ['scripts/build-team-server.mjs'], { stdio: 'pipe' });
    docker('build', '-t', image, 'build/serveur-equipe');
    docker('network', 'create', reseau);
  }, 300_000);
  afterAll(() => {
    for (const c of conteneurs) docker('rm', '-f', c);
    for (const v of volumes) docker('volume', 'rm', '-f', v);
    docker('network', 'rm', reseau);
    docker('rmi', '-f', image);
    rmSync(travail, { recursive: true, force: true });
  }, 120_000);
  equipeAssemblee();

  async function lance(nom: string, volume: string, ...reglages: string[]): Promise<void> {
    conteneurs.add(nom);
    volumes.add(volume);
    docker('run', '-d', '--name', nom, '--network', reseau, '-v', `${volume}:/donnees`, ...reglages, image);
    await pret(nom);
  }
  async function pret(nom: string): Promise<void> {
    await expect.poll(() => { try { return commande(nom, 'verifier'); } catch { return ''; } }, { timeout: 20_000 }).toBe('Le serveur répond.');
  }
  const commande = (nom: string, ...args: string[]) => docker('exec', nom, 'node', '/app/serveur.js', ...args);
  const adresse = (nom: string) => commande(nom, 'lien');

  const entre = async (par: Ordinateur, qui: Ordinateur, serverAddress: string, deja: string | null = null) => {
    const { code } = await par.call('team.invite', { who: deja ? { kind: 'member', memberId: deja } : { kind: 'new', name: qui.nom, personId: null, admin: false } });
    await par.echange();
    await qui.call('team.join', { code, deviceLabel: `Poste ${qui.nom}`, serverAddress });
    await tour(qui, par, qui);
    await par.call('team.answerRequest', { requestId: (await par.equipe()).requests[0]!.id, accept: true });
    await tour(par, qui, qui);
  };
  /** Assez de passages pour que chacun ait reçu ce que tous ont envoyé. */
  const tous = async (...qui: Ordinateur[]) => {
    await tour(...qui);
    await tour(...qui);
  };

  /** Quatre ordinateurs, trois personnes : tout le parcours. `coupe` arrête brutalement le serveur, `releve` le remet. */
  async function parcours(lien: () => string, coupe: () => void, releve: () => Promise<void>, donnees: () => string): Promise<void> {
    expect((await ana.call('team.movePlace', { serverAddress: lien() })).problem).toBeNull();
    await ana.echange();
    const invite = lien();
    expect(invite).not.toContain('code=');
    const [bo, portable, chloe] = [await ordinateur('Bo'), await ordinateur('Portable'), await ordinateur('Chloé')];
    await entre(ana, bo, invite);
    await entre(ana, portable, invite, (await membre(bo)).id);
    await entre(ana, chloe, invite);
    const equipe = [ana, bo, portable, chloe];

    const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' })).id;
    const fiche = (await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Écrire le cahier des charges' })).id;
    const profileId = (await profil('Modification')).id;
    const acces = await Promise.all([bo, chloe].map(async (o) => ({ memberId: (await membre(o)).id, access: { kind: 'profile' as const, profileId } })));
    await ana.call('team.shareProject', { projectId: projet, access: acces });
    await tous(...equipe);
    for (const o of equipe) expect(await o.fiches(projet)).toEqual(['Écrire le cahier des charges']);

    // Chacun écrit de son côté, puis tous passent.
    for (const o of equipe) for (let n = 1; n <= 10; n++) await o.call('items.create', { projectId: projet, typeKey: 'action', title: `${o.nom} ${n}` });
    await renomme(portable, fiche, 'Repris sur le portable');
    await tous(...equipe);
    const attendu = await ana.fiches(projet);
    expect(attendu).toHaveLength(41);
    for (const o of equipe) expect(await o.fiches(projet)).toEqual(attendu);
    expect(attendu).toContain('Repris sur le portable');

    // Le serveur tombe d'un coup : le travail continue, et repart à son retour.
    coupe();
    await renomme(chloe, fiche, 'Pendant la panne');
    expect((await passage(chloe)).problem).toMatchObject({ kind: 'unreachable' });
    await releve();
    await tous(chloe, ana, bo, portable);
    for (const o of equipe) expect(await o.fiches(projet)).toContain('Pendant la panne');

    // Une personne part, avec ses deux ordinateurs.
    await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    await ana.echange();
    await renomme(ana, fiche, 'Sans Bo');
    await tous(ana, chloe);
    for (const o of [bo, portable]) {
      expect((await passage(o)).problem).toBeNull();
      expect(await o.call('team.overview')).toMatchObject({ kind: 'removed' });
      expect(await o.fiches(projet)).not.toContain('Sans Bo');
    }
    expect(await chloe.fiches(projet)).toContain('Sans Bo');

    const ecrits = donnees();
    expect(ecrits.length).toBeGreaterThan(10_000);
    for (const mot of ['Sans Bo', 'Pendant la panne', 'Site public', 'Chloé', 'Équipe projets']) expect(ecrits).not.toContain(Buffer.from(mot).toString('latin1'));
  }
  const lus = (nom: string) => (): string => {
    const dossier = mkdtempSync(join(travail, 'copie-'));
    docker('cp', `${nom}:/donnees`, dossier);
    return (readdirSync(dossier, { recursive: true }) as string[]).map((f) => join(dossier, f)).filter((f) => statSync(f).isFile()).map((f) => readFileSync(f, 'latin1')).join('\n');
  };

  it('quatre ordinateurs s’échangent un projet ; panne, mise à jour, départ et sauvegarde remise', async () => {
    const [nom, volume, port] = [`${marque}-direct`, `${marque}-direct`, await portLibre()];
    const reglages = ['-p', `127.0.0.1:${port}:8743`, '-e', `EQUIPE_ADRESSE=localhost:${port}`];
    await lance(nom, volume, ...reglages);
    // Mettre à jour : le conteneur est refait sur le même volume.
    await parcours(() => adresse(nom), () => void docker('rm', '-f', nom), () => lance(nom, volume, ...reglages), lus(nom));

    // La sauvegarde, remise dans un volume neuf, sert à la place.
    const copie = `${marque}-copie`;
    volumes.add(copie);
    docker('run', '--rm', '-v', `${copie}:/copie`, '--user', 'root', '--entrypoint', 'chown', image, 'node:node', '/copie');
    docker('run', '--rm', '-v', `${volume}:/donnees`, '-v', `${copie}:/copie`, image, 'sauvegarder', '/copie');
    docker('rm', '-f', nom);
    await lance(nom, copie, ...reglages);
    await ana.call('team.saveProfile', { profileId: null, name: 'Après la remise', cells: {} });
    await ana.echange();
    expect(docker('logs', nom)).toContain('L’équipe est en place.');

    // Arrêté proprement : le signal est entendu, sans attendre les dix secondes de Docker.
    const debut = Date.now();
    docker('stop', nom);
    expect(Date.now() - debut).toBeLessThan(9_000);
    expect(docker('inspect', '-f', '{{.State.ExitCode}}', nom)).toBe('0');
  }, 300_000);

  it('derrière un relais qui chiffre, comme chez un hébergeur', async () => {
    const [nom, relais, port] = [`${marque}-derriere`, `${marque}-relais`, await portLibre()];
    const conf = join(travail, 'relais');
    mkdirSync(conf);
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost', '-keyout', join(conf, 'cle.pem'), '-out', join(conf, 'cert.pem')], { stdio: 'pipe' });
    writeFileSync(join(conf, 'default.conf'), `server {
  listen 443 ssl;
  ssl_certificate /etc/nginx/conf.d/cert.pem;
  ssl_certificate_key /etc/nginx/conf.d/cle.pem;
  client_max_body_size 512m;
  location / { proxy_pass http://${nom}:8743; proxy_http_version 1.1; }
}
`);
    await lance(nom, nom, '-e', 'EQUIPE_SANS_TLS=1', '-e', `EQUIPE_ADRESSE=localhost:${port}`);
    conteneurs.add(relais);
    docker('run', '-d', '--name', relais, '--network', reseau, '-p', `127.0.0.1:${port}:443`, '-v', `${conf}:/etc/nginx/conf.d:ro`, 'nginx:alpine');
    await attends(1_000);
    expect(adresse(nom)).not.toContain('empreinte');
    // L'autorité de l'hébergeur est reconnue du système ; celle de l'essai, de cet essai seulement.
    const connues = tls.getCACertificates('default');
    tls.setDefaultCACertificates([...connues, readFileSync(join(conf, 'cert.pem'), 'utf8')]);
    try {
      await parcours(() => adresse(nom), () => void docker('kill', nom), async () => {
        docker('start', nom);
        await pret(nom);
        // Le relais a pu garder l'ancienne adresse du conteneur.
        docker('restart', '-t', '1', relais);
        await attends(1_000);
      }, lus(nom));
    } finally {
      tls.setDefaultCACertificates(connues);
    }
  }, 300_000);
});
