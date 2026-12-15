/**
 * Chantier SAV-ANON-COURRIELS, relecture de suivi (intégration D-260) — constats corrigés dans `backup/anonymize.ts` :
 * 1. nom entre guillemets devant une adresse, dans un JSON rangé en texte : le JSON se relit après le remplacement ;
 * 2. identifiant de connexion fait d'un nombre : un matricule ou un téléphone est remplacé partout ; un nombre d'un à
 *    trois chiffres reste « mot gardé », mais il est remplacé aussi dans les autres clés de sa colonne JSON ;
 * 3. nom écrit en forme décomposée (NFD) dans un texte sans « @ » ; nom placé juste après un retour à la ligne échappé
 *    dans un JSON rangé en texte ; formes « Nom <adresse> » non reconnues (limites constatées, écrites au guide).
 *
 * Aide de l'export bâtie sur la session réelle d'un espace d'équipe, avec des tables données par l'essai.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { newId } from '../../src/core/domain/ids';
import { columnOnlyWord } from '../../src/backend/modules/backup/anonymize-text';
import { PSEUDONYM, anonymizerOver, dump, expectAbsent, openSpace, type Space } from './sav-anon-commun';

let sp: Space;
beforeAll(async () => {
  sp = await openSpace();
}, 120_000);
afterAll(() => sp?.env.cleanup());

describe('1 — nom entre guillemets devant une adresse, dans un JSON rangé en texte', () => {
  it('« \\"Lambert, Zoé\\" <adresse> » : le nom est relevé sans la barre oblique, le JSON se relit, nom et adresse portent le même numéro', () => {
    const stored = JSON.stringify({ note: 'Reçu de "Lambert, Zoé" <zoe@exemple.test> hier.', n: 2 });
    // Témoin : dans la colonne, le guillemet est écrit avec sa barre oblique.
    expect(stored).toContain('\\"Lambert, Zoé\\" <zoe@exemple.test>');
    const sync = { id: newId(), details: stored, error: null };
    const a = anonymizerOver(sp.app, [dump('connector_syncs', [sync])]);
    const out = a.deep(sync).details;
    const relu = JSON.parse(out) as { note: string; n: number };
    expect(relu.note).toMatch(/^Reçu de "Personne (\d+)" <personne-\1@anonyme\.invalid> hier\.$/);
    expect(relu.n).toBe(2);
    expectAbsent(out, ['Lambert', 'Zoé', 'zoe@exemple.test']);
    // Le nom relevé est remplacé ailleurs aussi, sous le même numéro.
    expect(a.text('Lambert, Zoé rappelle demain.')).toBe(`${/Personne \d+/.exec(relu.note)![0]} rappelle demain.`);
  });

  it('même forme hors d’un JSON (guillemets simples du texte) : inchangée', () => {
    const note = { id: newId(), body: 'Reçu de "Lambert, Zoé" <zoe@exemple.test> hier.' };
    const a = anonymizerOver(sp.app, [dump('notes_libres', [note])]);
    expect(a.deep(note).body).toMatch(/^Reçu de "Personne (\d+)" <personne-\1@anonyme\.invalid> hier\.$/);
  });
});

describe('2 — identifiant de connexion fait d’un nombre', () => {
  it('garde bornée : un à trois chiffres seulement', () => {
    for (const kept of ['2', '42', '007', '1,5', '+33']) expect(columnOnlyWord(kept), kept).toBe(true);
    for (const replaced of ['104233', '+33 6 12 34 56 78', '06.12.34.56.78', '1234']) expect(columnOnlyWord(replaced), replaced).toBe(false);
  });

  it('matricule : remplacé dans `remote.username`, dans le chemin de `remote.url`, dans `file_path` et dans les événements', () => {
    const url = 'https://nuage.exemple.test/dav/files/104233/suivi.csv';
    const row = { id: newId(), label: 'Suivi du lot', remote: JSON.stringify({ kind: 'webdav', url, auth: 'basic', username: '104233' }), config: '{"depth":2}', file_path: url, created_by: 'Bernard' };
    const event = { id: newId(), entityKind: 'connector', entityId: row.id, data: { title: 'Suivi du lot', summary: 'Connexion ouverte par le compte 104233 (https://nuage.exemple.test/dav/files/104233/suivi.csv)' } };
    const a = anonymizerOver(sp.app, [dump('connector_connections', [row])], { events: [event as never] });
    const out = a.deep(row);
    const remote = JSON.parse(out.remote) as { username: string; url: string };
    expect(remote.username).toMatch(PSEUDONYM);
    expect(out.file_path).toBe(remote.url);
    expect(out.config).toBe('{"depth":2}');
    expectAbsent(JSON.stringify([out, a.deep(event)]), ['104233']);
    // Un autre nombre n'est pas touché.
    expect(a.text('Lot 104234, 3 livrables.')).toBe('Lot 104234, 3 livrables.');
  });

  it('téléphone servant d’identifiant : remplacé partout, forme d’URL comprise', () => {
    const phone = '+33 6 12 34 56 78';
    const url = `https://nuage.exemple.test/dav/files/${encodeURIComponent(phone)}/suivi.csv`;
    const row = { id: newId(), label: 'Suivi', remote: JSON.stringify({ kind: 'webdav', url, auth: 'basic', username: phone }), config: '{}', file_path: url, created_by: 'Bernard' };
    const a = anonymizerOver(sp.app, [dump('connector_connections', [row])]);
    const out = a.deep(row);
    expectAbsent(JSON.stringify(out), [phone, '12 34 56 78', '%2B33', '12%2034']);
    expect(a.text(`Rappeler le ${phone} demain.`)).toMatch(/^Rappeler le Personne \d+ demain\.$/);
    expect(out.file_path).toBe((JSON.parse(out.remote) as { url: string }).url);
  });

  it('nombre d’un à trois chiffres : gardé ailleurs, mais remplacé dans les autres clés de sa colonne JSON et dans `file_path`', () => {
    const url = 'https://nuage.exemple.test/dav/files/42/suivi-42.csv';
    const row = { id: newId(), label: 'Suivi', remote: JSON.stringify({ kind: 'webdav', url, auth: 'basic', username: '42', port: 42 }), config: '{"depth":42}', file_path: url, created_by: 'Bernard' };
    const a = anonymizerOver(sp.app, [dump('connector_connections', [row])]);
    const out = a.deep(row);
    const remote = JSON.parse(out.remote) as { username: string; url: string; port: number };
    expect(remote.username).toMatch(PSEUDONYM);
    expect(remote.url).toBe(`https://nuage.exemple.test/dav/files/${remote.username}/suivi-42.csv`);
    expect(remote.port).toBe(42);
    expect(out.file_path).toBe(remote.url);
    // Hors de la colonne JSON : rien n'est remplacé (configuration, texte libre).
    expect(out.config).toBe('{"depth":42}');
    expect(a.text('Les 42 lots.')).toBe('Les 42 lots.');
  });
});

describe('3 — cas mineurs', () => {
  it('nom enregistré en forme composée, cité en forme décomposée dans un texte sans « @ » : remplacé', () => {
    const name = 'Hélène Béranger'.normalize('NFC');
    const people = dump('people', [{ id: newId(), name, account_id: null, created_at: '2026-11-19T08:00:00.000Z' }]);
    const a = anonymizerOver(sp.app, [people]);
    const written = name.normalize('NFD');
    expect(written).not.toBe(name);
    expect(a.text(`Vu avec ${written} hier.`)).toMatch(/^Vu avec Personne \d+ hier\.$/);
    expect(a.text(`Vu avec ${name} hier.`)).toBe(a.text(`Vu avec ${written} hier.`));
  });

  it('nom sans accent : il ne remplace pas le début d’un nom voisin écrit en forme décomposée', () => {
    const people = dump('people', [{ id: newId(), name: 'Zoe', account_id: null, created_at: '2026-11-19T08:00:00.000Z' }]);
    const a = anonymizerOver(sp.app, [people]);
    const other = 'Zoé'.normalize('NFD');
    expect(a.text(`${other} arrive.`)).toBe(`${other} arrive.`);
  });

  it('nom placé juste après un retour à la ligne échappé dans un JSON rangé en texte : remplacé, le JSON se relit', () => {
    const stored = JSON.stringify({ note: 'Présents :\nGaston\tet\n\nGaston', chemin: 'C:\\notes\\nGaston' });
    expect(stored).toContain('\\nGaston');
    const people = dump('people', [{ id: newId(), name: 'Gaston', account_id: null, created_at: '2026-11-19T08:00:00.000Z' }]);
    const a = anonymizerOver(sp.app, [people, dump('connector_syncs', [{ id: newId(), details: stored }])]);
    const g = a.text('Gaston');
    expect(g).toMatch(PSEUDONYM);
    const relu = JSON.parse(a.text(stored)) as { note: string; chemin: string };
    expect(relu.note).toBe(`Présents :\n${g}\tet\n\n${g}`);
    // Une barre oblique écrite (doublée dans le JSON) suivie de « n » n'est pas un échappement : le mot « nGaston » reste.
    expect(relu.chemin).toBe('C:\\notes\\nGaston');
  });

  it('« Nom <adresse> » juste après un retour à la ligne échappé dans un JSON rangé en texte : le nom est relevé', () => {
    const stored = JSON.stringify({ note: 'Contacts :\nHervé Lemoine <herve.lemoine@exemple.test>' });
    const a = anonymizerOver(sp.app, [dump('connector_syncs', [{ id: newId(), details: stored }])]);
    expect((JSON.parse(a.text(stored)) as { note: string }).note).toMatch(/^Contacts :\nPersonne (\d+) <personne-\1@anonyme\.invalid>$/);
  });

  it('formes « Nom <adresse> » non reconnues (limites écrites au guide) : l’adresse est toujours remplacée, le nom reste en partie', () => {
    const texts = {
      unMot: 'Voir <a.b@exemple.test> ou Zoé <zoe@exemple.test>.',
      particule: 'Reçu de Jean de La Tour <jean.delatour@exemple.test>.',
      minuscules: 'Reçu de zoé lambert <zoe.lambert@exemple.test>.',
      nomApres: 'Reçu de <paul.morel@exemple.test> (Paul Morel).',
      virguleSansGuillemets: 'Reçu de Lambert, Zoé <zoe2@exemple.test>.',
    };
    const note = dump('notes_libres', Object.entries(texts).map(([k, body]) => ({ id: newId(), k, body })));
    const a = anonymizerOver(sp.app, [note]);
    const out = Object.fromEntries(Object.entries(texts).map(([k, body]) => [k, a.text(body)]));
    // Aucune adresse ne reste, dans aucune forme.
    expectAbsent(JSON.stringify(out), ['@exemple.test']);
    // Constats : ce qui reste du nom.
    expect(out.unMot).toMatch(/^Voir <personne-\d+@anonyme\.invalid> ou Zoé <personne-\d+@anonyme\.invalid>\.$/);
    expect(out.particule).toMatch(/^Reçu de Jean de Personne \d+ <personne-\d+@anonyme\.invalid>\.$/);
    expect(out.minuscules).toMatch(/^Reçu de zoé lambert <personne-\d+@anonyme\.invalid>\.$/);
    expect(out.nomApres).toMatch(/^Reçu de <personne-\d+@anonyme\.invalid> \(Paul Morel\)\.$/);
    expect(out.virguleSansGuillemets).toMatch(/^Reçu de Lambert, Zoé <personne-\d+@anonyme\.invalid>\.$/);
  });
});
