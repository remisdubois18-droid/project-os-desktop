/**
 * Chantier SAV-ANON-COURRIELS, relance 1 — corrections demandées par la relecture adverse de l'export anonymisé :
 * 1. identifiant ou libellé à « \ » ou « " » rangé dans une colonne JSON (`DOMAINE\utilisateur`) ;
 * 2. nom de l'expéditeur des formes « Nom <adresse> » (même numéro que l'adresse) ;
 * 3. variante de casse du nom d'un compte Microsoft 365 ;
 * 4. nom écrit en accents décomposés dans un texte qui porte « @ » ;
 * 5. compte dont le nom est une adresse non enregistrée (un seul numéro) ;
 * 6. libellé ou identifiant fait d'un mot vide, d'un nombre ou d'un mot réservé JSON ; adresse enregistrée contenue dans
 *    une adresse plus longue ; « ſ » ; apostrophe (limite constatée).
 *
 * Aide de l'export bâtie sur la session réelle d'un espace d'équipe, avec des tables données par l'essai (formes que
 * l'API ne produit pas toutes) ; un cas passe par l'API réelle (connexion WebDAV).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { newId } from '../../src/core/domain/ids';
import { FICTITIOUS, PSEUDONYM, anonymizerOver, dump, expectAbsent, listOf, openSpace, type Space } from './sav-anon-commun';

let sp: Space;
/** Compte de l'espace dont le nom est une adresse (point 5). */
let addressAccountId: string;
const ADDRESS_ACCOUNT = 'paul.roux@ville.exemple.test';

beforeAll(async () => {
  sp = await openSpace();
  await sp.as('exporter');
  addressAccountId = (await sp.app.call('access.createAccount', { name: ADDRESS_ACCOUNT })).id;
}, 120_000);
afterAll(() => sp?.env.cleanup());

const numberOf = (v: unknown): string => /(\d+)/.exec(String(v))![1]!;
const sends = (recipients: string[]) => dump('connector_mail_sends', [{ id: newId(), account_id: newId(), by_name: 'Bernard', recipients: JSON.stringify(recipients), subject: 's', error: null }]);

describe('1 — identifiant ou libellé à « \\ » ou « " » dans une colonne JSON', () => {
  const DOMAIN_USER = 'STRUCTURE\\jdupont';

  it('`remote.username` = « DOMAINE\\utilisateur » : remplacé dans le JSON de `connector_connections.remote`, qui reste lisible', async () => {
    const row = { id: newId(), label: 'Suivi', remote: JSON.stringify({ kind: 'webdav', url: 'https://nuage.exemple.test/dav/files/STRUCTURE%5Cjdupont/suivi.csv', auth: 'basic', username: DOMAIN_USER }), config: '{}', file_path: 'https://nuage.exemple.test/dav/files/STRUCTURE%5Cjdupont/suivi.csv', created_by: 'Bernard' };
    // Témoin : la colonne d'origine porte l'identifiant sous sa forme JSON (barre oblique doublée).
    expect(row.remote).toContain('STRUCTURE\\\\jdupont');
    const out = anonymizerOver(sp.app, [dump('connector_connections', [row])]).deep(row);
    const remote = JSON.parse(out.remote) as { username: string; url: string };
    expect(remote.username).toMatch(PSEUDONYM);
    expect(out.file_path).toBe(remote.url);
    expectAbsent(JSON.stringify(out), ['jdupont', 'STRUCTURE']);
  });

  it('`imap.username` et `smtp.username` = « DOMAINE\\utilisateur » : remplacés dans `connector_mail_accounts.imap` et `smtp`', async () => {
    const row = {
      id: newId(),
      label: 'Boîte du service',
      imap: JSON.stringify({ host: 'imap.exemple.test', port: 993, security: 'tls', username: DOMAIN_USER, mailbox: 'INBOX' }),
      smtp: JSON.stringify({ host: 'smtp.exemple.test', port: 465, security: 'tls', username: 'STRUCTURE\\envoi.projet', from: 'service@exemple.test' }),
      created_by: 'Bernard',
    };
    const out = anonymizerOver(sp.app, [dump('connector_mail_accounts', [row])]).deep(row);
    const imap = JSON.parse(out.imap) as { username: string; host: string };
    const smtp = JSON.parse(out.smtp) as { username: string; from: string };
    expect(imap.username).toMatch(PSEUDONYM);
    expect(smtp.username).toMatch(PSEUDONYM);
    expect(smtp.username).not.toBe(imap.username);
    expect(smtp.from).toMatch(FICTITIOUS);
    expect(imap.host).toBe('imap.exemple.test');
    expectAbsent(JSON.stringify(out), ['jdupont', 'envoi.projet', 'STRUCTURE']);
  });

  it('libellé à guillemets : remplacé dans sa colonne et dans un JSON rangé en texte qui le cite (guillemets échappés)', async () => {
    const label = 'Boîte "Projet" de Zoé';
    const row = { id: newId(), label, remote: null, config: '{}', file_path: null, created_by: 'Bernard' };
    const sync = { id: newId(), details: JSON.stringify({ note: `Connexion « ${label} » relue` }), error: null };
    expect(sync.details).toContain('Boîte \\"Projet\\" de Zoé');
    const a = anonymizerOver(sp.app, [dump('connector_connections', [row]), dump('connector_syncs', [sync])]);
    const out = a.deep(row);
    expect(out.label).toMatch(PSEUDONYM);
    const details = JSON.parse(a.deep(sync).details) as { note: string };
    expect(details.note).toBe(`Connexion « ${out.label} » relue`);
  });

  it('par l’API réelle : une connexion WebDAV d’identifiant « DOMAINE\\utilisateur » ne laisse rien dans l’export anonymisé', async () => {
    const config = { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'project' as const }] };
    await sp.as('bernard');
    await sp.app.call('connectors.create', { projectId: sp.projectId, kind: 'spreadsheet', label: 'Suivi du domaine', remote: { kind: 'webdav', url: 'https://nuage.exemple.test/dav/suivi.csv', auth: 'basic', username: 'STRUCTURE\\kleroy' }, spreadsheet: config });
    const clear = await sp.exported(false);
    expect(clear.raw).toContain('kleroy');
    const { table, raw } = await sp.exported(true);
    await sp.as('exporter');
    const row = table('connector_connections').rows.find((r) => r.remote !== null)!;
    expect((JSON.parse(String(row.remote)) as { username: string }).username).toMatch(PSEUDONYM);
    expectAbsent(raw, ['kleroy']);
  });
});

describe('2 — nom de l’expéditeur des formes « Nom <adresse> »', () => {
  const excerpt = (from: string) => `Message de ${from} du 2026-09-28, objet « Relance du prestataire » — « Merci de rappeler avant vendredi. »`;
  const proposal = (from: string) => ({ id: newId(), projectId: sp.projectId, sourceKind: 'mail', sourceExcerpt: excerpt(from), payload: { title: 't', fields: {} } }) as never;

  it('extrait d’une proposition venue d’un message : le nom et l’adresse de l’expéditeur portent le même numéro, et le nom est remplacé partout', async () => {
    const a = anonymizerOver(sp.app, [], { proposals: [proposal('Zoé Lambert <zoe.lambert@exemple.test>')] });
    const out = a.text(excerpt('Zoé Lambert <zoe.lambert@exemple.test>'));
    const m = /^Message de Personne (\d+) <personne-(\d+)@anonyme\.invalid> du 2026-09-28, objet/.exec(out);
    expect(m, out).not.toBeNull();
    expect(m![1]).toBe(m![2]);
    expect(a.text('Zoé Lambert rappelle demain.')).toBe(`Personne ${m![1]} rappelle demain.`);
    expect(a.text('Écrire à ZOE.LAMBERT@exemple.test.')).toBe(`Écrire à personne-${m![1]}@anonyme.invalid.`);
  });

  it('expéditeur d’un seul mot, ou écrit entre guillemets avec une virgule : relevé aussi', async () => {
    const one = anonymizerOver(sp.app, [], { proposals: [proposal('Zoé <zoe@exemple.test>')] });
    expect(one.text(excerpt('Zoé <zoe@exemple.test>'))).toMatch(/^Message de Personne (\d+) <personne-\1@anonyme\.invalid> du /);
    const quoted = anonymizerOver(sp.app, [], { proposals: [proposal('"Lambert, Zoé" <zoe@exemple.test>')] });
    expect(quoted.text(excerpt('"Lambert, Zoé" <zoe@exemple.test>'))).toMatch(/^Message de "Personne (\d+)" <personne-\1@anonyme\.invalid> du /);
  });

  it('expéditeur sans adresse : son nom reçoit un pseudonyme', async () => {
    const a = anonymizerOver(sp.app, [], { proposals: [proposal('Gaston Morel')] });
    expect(a.text(excerpt('Gaston Morel'))).toMatch(/^Message de Personne \d+ du 2026-09-28/);
  });

  it('forme « Prénom Nom <adresse> » dans un texte libre : le nom prend le numéro de l’adresse', async () => {
    const note = dump('notes_libres', [{ id: newId(), body: 'Voir avec Hervé Lemoine <herve.lemoine@exemple.test> avant le comité.' }]);
    const a = anonymizerOver(sp.app, [note]);
    expect(a.text(String(note.rows[0]!.body))).toMatch(/^Voir avec Personne (\d+) <personne-\1@anonyme\.invalid> avant le comité\.$/);
    expect(a.text('Hervé Lemoine valide.')).toMatch(/^Personne \d+ valide\.$/);
  });

  it('l’adresse est celle d’un compte Microsoft 365 : le nom écrit devant elle prend le numéro de ce compte', async () => {
    const account = dump('connector_m365_accounts', [{ id: newId(), label: 'Boîte', username: 'camille.essai@exemple.test', display_name: 'Camille Essai', owner_id: sp.bernardId, created_by: 'Bernard', updated_by: 'Bernard' }]);
    const note = dump('notes_libres', [{ id: newId(), body: 'Reçu de Cam Essai <camille.essai@exemple.test> hier.' }]);
    const a = anonymizerOver(sp.app, [account, note]);
    const n = numberOf(a.text('Camille Essai'));
    expect(a.text(String(note.rows[0]!.body))).toBe(`Reçu de Personne ${n} <personne-${n}@anonyme.invalid> hier.`);
  });
});

describe('3 — variante de casse du nom d’un compte Microsoft 365', () => {
  it('« Jean Dupont » écrit dans une position de personne, à côté du compte Microsoft « Jean DUPONT » : remplacé (pseudonyme à lui)', async () => {
    const account = dump('connector_m365_accounts', [{ id: newId(), label: 'Boîte', username: 'jean.dupont@exemple.test', display_name: 'Jean DUPONT', owner_id: sp.bernardId, created_by: 'Bernard', updated_by: 'Bernard' }]);
    const other = { id: newId(), by_name: 'Jean Dupont', subject: 'Point avec Jean Dupont' };
    const a = anonymizerOver(sp.app, [account, dump('connector_mail_proposals', [other])]);
    const out = a.deep(other);
    expect(out.by_name).toMatch(PSEUDONYM);
    expect(out.subject).toBe(`Point avec ${out.by_name}`);
    expect(a.deep(account.rows[0]!).display_name).toMatch(PSEUDONYM);
    expectAbsent(JSON.stringify([out, a.deep(account.rows[0]!)]), ['Dupont']);
  });
});

describe('4 — nom en accents décomposés', () => {
  it('« Hélène Roux » enregistré en forme décomposée, cité dans un texte qui porte « @ » : remplacé', async () => {
    const nfd = 'Hélène Roux';
    expect(nfd).not.toBe(nfd.normalize('NFC'));
    const a = anonymizerOver(sp.app, [dump('connector_mail_proposals', [{ id: newId(), by_name: nfd }])]);
    const out = a.text(`${nfd} écrit à paul.martin@exemple.test demain.`);
    expect(out).toMatch(/^Personne \d+ écrit à personne-\d+@anonyme\.invalid demain\.$/);
    // Même pseudonyme pour l'écriture composée et pour l'écriture décomposée sans « @ ».
    const p = /^Personne \d+/.exec(out)![0];
    expect(a.text(`${nfd.normalize('NFC')} valide.`)).toBe(`${p} valide.`);
    expect(a.text(`${nfd} valide.`)).toBe(`${p} valide.`);
  });
});

describe('5 — compte dont le nom est une adresse non enregistrée', () => {
  it('un seul numéro : l’identifiant du compte, son nom dans une colonne et son adresse citée dans un texte', async () => {
    const row = { id: newId(), by_name: ADDRESS_ACCOUNT, note: `Écrire à ${ADDRESS_ACCOUNT} ou à PAUL.ROUX@ville.exemple.test.` };
    const a = anonymizerOver(sp.app, [dump('notes_libres', [row])]);
    const id = a.text(addressAccountId);
    expect(id).toMatch(PSEUDONYM);
    const n = numberOf(id);
    const out = a.deep(row);
    expect(out.by_name).toBe(`personne-${n}@anonyme.invalid`);
    expect(out.note).toBe(`Écrire à personne-${n}@anonyme.invalid ou à personne-${n}@anonyme.invalid.`);
  });

  it('une adresse lue seulement au fil du document (hors du balayage préalable) prend aussi le numéro du compte', async () => {
    const a = anonymizerOver(sp.app, []);
    const n = numberOf(a.text(addressAccountId));
    expect(a.text(`Copie à ${ADDRESS_ACCOUNT}.`)).toBe(`Copie à personne-${n}@anonyme.invalid.`);
  });
});

describe('6 — cas mineurs', () => {
  it('libellé ou identifiant fait d’un nombre, d’un mot réservé JSON ou d’un mot vide : remplacé dans sa colonne seulement', async () => {
    const connection = { id: newId(), label: '2', remote: JSON.stringify({ kind: 'webdav', url: 'https://nuage.exemple.test/dav/suivi.csv', auth: 'basic', username: 'null' }), config: '{"depth":2,"strict":true,"filter":null}', file_path: null, created_by: 'Bernard' };
    const box = { id: newId(), label: 'true', imap: JSON.stringify({ host: 'imap.exemple.test', port: 2, security: 'tls', username: 'de', mailbox: 'INBOX' }), smtp: null, created_by: 'Bernard' };
    const m365 = { id: newId(), label: 'le', username: null, display_name: null, owner_id: sp.bernardId, created_by: 'Bernard', updated_by: 'Bernard' };
    const a = anonymizerOver(sp.app, [dump('connector_connections', [connection]), dump('connector_mail_accounts', [box]), dump('connector_m365_accounts', [m365])]);
    const c = a.deep(connection);
    expect(c.label).toMatch(PSEUDONYM);
    expect(c.config).toBe(connection.config);
    expect((JSON.parse(c.remote) as { username: string; auth: string }).username).toMatch(PSEUDONYM);
    const b = a.deep(box);
    expect(b.label).toMatch(PSEUDONYM);
    const imap = JSON.parse(b.imap) as { username: string; port: number; security: string };
    expect(imap.username).toMatch(PSEUDONYM);
    expect(imap).toMatchObject({ port: 2, security: 'tls' });
    expect(a.deep(m365).label).toMatch(PSEUDONYM);
    // Hors de sa colonne : rien n'est remplacé (texte, JSON rangé en texte, autre ligne).
    const text = 'Les 2 lots de la tranche : le résultat est true ou null.';
    expect(a.text(text)).toBe(text);
    expect(a.text('{"a":2,"b":true,"c":null}')).toBe('{"a":2,"b":true,"c":null}');
    expect(a.deep({ id: newId(), label: '2' }).label).toBe('2');
  });

  it('adresse enregistrée contenue dans une adresse plus longue : chacune entière, chacune son adresse fictive', async () => {
    const text = 'Écrire à anna@localhost, à a@localhost et à a@localhost.exemple.test.';
    const note = dump('notes_libres', [{ id: newId(), body: text }]);
    const a = anonymizerOver(sp.app, [sends(['a@localhost']), note]);
    const [short] = listOf(a.deep(sends(['a@localhost']).rows[0]!).recipients);
    const m = /^Écrire à (\S+), à (\S+) et à (\S+)\.$/.exec(a.text(text));
    expect(m, a.text(text)).not.toBeNull();
    for (const x of m!.slice(1)) expect(x).toMatch(FICTITIOUS);
    expect(m![2]).toBe(short);
    expect(new Set(m!.slice(1)).size).toBe(3);
  });

  it('adresse enregistrée après un retour à la ligne échappé dans un JSON rangé en texte : la même adresse fictive', async () => {
    const stored = JSON.stringify({ note: 'Contacts :\nalice@exemple.test' });
    const a = anonymizerOver(sp.app, [sends(['alice@exemple.test']), dump('connector_syncs', [{ id: newId(), details: stored }])]);
    const [alice] = listOf(a.deep(sends(['alice@exemple.test']).rows[0]!).recipients);
    expect((JSON.parse(a.text(stored)) as { note: string }).note).toBe(`Contacts :\n${alice}`);
  });

  it('« ſ » : une écriture en s long n’est pas l’adresse enregistrée ; elle reçoit une adresse fictive à elle, fixée d’avance', async () => {
    const text = 'Copie à ſophie@exemple.test et à Sophie@Exemple.test.';
    const tables = [sends(['sophie@exemple.test']), dump('notes_libres', [{ id: newId(), body: text }])];
    const first = anonymizerOver(sp.app, tables);
    const [sophie] = listOf(first.deep(tables[0]!.rows[0]!).recipients);
    const m = /^Copie à (\S+) et à (\S+)\.$/.exec(first.text(text));
    expect(m, first.text(text)).not.toBeNull();
    expect(m![1]).toMatch(FICTITIOUS);
    expect(m![1]).not.toBe(sophie);
    expect(m![2]).toBe(sophie);
    // Le numéro ne dépend pas de l'ordre de lecture : une autre aide, qui lit d'abord une autre adresse, rend le même.
    const second = anonymizerOver(sp.app, tables);
    second.text('Nouvelle adresse : zelie@exemple.test.');
    expect(second.text(text)).toBe(first.text(text));
  });

  it('apostrophe : enregistrée, l’adresse est remplacée entière ; limite constatée pour une adresse à apostrophe citée seulement dans un texte', async () => {
    const a = anonymizerOver(sp.app, [sends(["o'brien@exemple.test"])]);
    expect(a.text("Écrire à O'Brien@exemple.test.")).toMatch(/^Écrire à personne-\d+@anonyme\.invalid\.$/);
    // « l'adresse d'alice@… » : l'apostrophe d'élision ne fait pas partie de l'adresse.
    const b = anonymizerOver(sp.app, [sends(['alice@exemple.test'])]);
    const [alice] = listOf(b.deep(sends(['alice@exemple.test']).rows[0]!).recipients);
    expect(b.text("L'adresse d'alice@exemple.test.")).toBe(`L'adresse d'${alice}.`);
    // Limite : non enregistrée, la partie avant l'apostrophe reste (« O' »).
    expect(anonymizerOver(sp.app, []).text("Écrire à O'Brien@exemple.test.")).toMatch(/^Écrire à O'personne-\d+@anonyme\.invalid\.$/);
  });
});
