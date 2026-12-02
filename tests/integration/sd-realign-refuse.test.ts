/**
 * Étude SD-REALIGNEMENT-REFUSE (zone synchronisation, passage CH-298 ; UC-42, UC-08) : un poste dont le réalignement est
 * refusé « version plus récente » garde la copie d'un projet retiré — ce qu'il sert pendant ce temps. Mesures seulement :
 * aucun code produit n'est changé, chaque attente **passe** et décrit l'état réel à la tête `e36436bbf` ; le commentaire de
 * chaque mesure dit si l'état est voulu.
 *
 * Montage : `sd-realign-refuse-monde.ts` (aides copiées de `equipe-droits-s0d6-monde.ts`, jamais importées). O est le poste
 * de Noor (rôle « Collaboration », attribué par projet), logiciel **d'avant** ; le point est mis à jour, puis les
 * attributions de Noor sur Beta et Gamma sont retirées. Beta (méthode `builtin.simple`) porte un élément, un document avec
 * un fichier joint et une réunion ; Gamma (méthode d'exemple à charge) porte un élément et une saisie de temps de O.
 *
 * Limite : le montage ne reproduit pas un vrai écart de version des droits (un poste d'avant décide avec les rôles
 * d'avant) ; les deux logiciels ne diffèrent que par la migration témoin `sdrr.0002_reglage`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import {
  aLaMigration2,
  appel,
  etat,
  MESSAGE_REFUS,
  monde,
  NOTE_TEMPS,
  OCTETS_JOINT,
  posteO,
  retirerBetaEtGamma,
  TITRE_DOCUMENT,
  TITRE_ELEMENT,
  TITRE_GAMMA,
  TITRE_REUNION,
  type Monde,
  type PosteO,
} from './sd-realign-refuse-monde';

let m: Monde;
let P: PosteO;
let o: BackendApp;
/** Bilan du cycle de O qui tire le retrait et tente le réalignement. */
let bilan: { ok: boolean; message: string; sent: number; refused: number; received: number; needsRealign?: boolean; realigned?: boolean };
/** Écriture de O sur Beta faite **avant** que son poste ne tire le retrait (travail hors ligne), encore « à envoyer ». */
const TITRE_NON_ENVOYE = 'Titre Zircon non envoyé';

beforeAll(async () => {
  m = await monde();
  P = await posteO(m);
  o = P.o;
  await retirerBetaEtGamma(m);
  await o.call('items.update', { id: P.element.id, rev: P.element.rev, title: TITRE_NON_ENVOYE });
  bilan = await o.call('sync.syncNow');
}, 120_000);
afterAll(async () => {
  await m?.fermer();
});

const titres = (b: BackendApp): string[] => b.requireSession().db.all<{ title: string }>('SELECT title FROM items').map((r) => r.title).sort();
const noms = (b: BackendApp): string[] => b.requireSession().db.all<{ name: string }>('SELECT name FROM projects ORDER BY name').map((r) => r.name);

describe('SD-REALIGNEMENT-REFUSE, point 1 : le montage reproduit le constat de départ', () => {
  it('le point tient les données de Beta et de Gamma créées par O ; les temps de O n’y sont pas (tables propres au poste)', () => {
    const pdb = m.point().requireSession().db;
    expect(titres(m.point())).toEqual([TITRE_GAMMA, TITRE_DOCUMENT, TITRE_ELEMENT, TITRE_REUNION].sort());
    expect(pdb.get<{ n: number }>('SELECT COUNT(*) AS n FROM timesheets_entries')!.n).toBe(0);
    // Le point est à jour, le poste O est d'avant.
    expect(aLaMigration2(m.point())).toBe(true);
    expect(aLaMigration2(o)).toBe(false);
  });

  it('le retrait est tiré et appliqué, le réalignement est refusé « version plus récente », la copie garde Beta et Gamma', () => {
    // Refus voulu (jamais une copie plus récente ouverte par un logiciel d'avant) ; la personne lit le motif dans le bilan.
    expect(bilan).toMatchObject({ ok: true, realigned: false, needsRealign: true, sent: 0, refused: 1, received: 2 });
    expect(bilan.message).toContain(MESSAGE_REFUS);
    expect(etat(o, 'needs_realign')).toBe('1');
    // État réel, objet de l'étude : la copie d'avant, gardée, tient encore les deux projets retirés.
    expect(noms(o)).toEqual(['Alpha', 'Beta', 'Gamma']);
    // Les attributions retirées ont bien été appliquées sur le poste : seule celle d'Alpha reste à Noor.
    expect(o.requireSession().db.all<{ n: number }>('SELECT COUNT(*) AS n FROM access_assignments WHERE account_id = ?', m.noor.id)[0]!.n).toBe(1);
    // Données du montage présentes sur le poste : élément (titre de l'écriture non envoyée), document, réunion, action de Gamma,
    // saisie de temps avec sa note, fichier joint et ses octets.
    const db = o.requireSession().db;
    expect(titres(o)).toEqual([TITRE_GAMMA, TITRE_DOCUMENT, TITRE_REUNION, TITRE_NON_ENVOYE].sort());
    expect(db.all<{ project_id: string; quantity: number; note: string }>('SELECT project_id, quantity, note FROM timesheets_entries')).toEqual([{ project_id: m.gamma, quantity: 2, note: NOTE_TEMPS }]);
    expect(existsSync(P.document.version)).toBe(true);
    expect(readFileSync(P.document.version, 'utf8')).toBe(OCTETS_JOINT);
    expect(P.document.size).toBe(Buffer.byteLength(OCTETS_JOINT));
  });

  it('le bilan complet du cycle, mot pour mot', () => {
    // Trois phrases s'ajoutent au constat de départ : l'écriture hors ligne refusée par le point, le fichier joint de Beta
    // que le poste tente de **redéposer** (il ne le voit plus au point : refus 403), et le rappel de la portée différente.
    expect(bilan.message).toBe(
      `0 opération envoyée, 1 refusée par le point, 2 reçues et appliquées, 1 fichier joint non déposé : le compte « Noor » n’écrit pas dans ce projet au point ; aucune écriture en attente ne les porte (nouvel essai de dépôt à chaque synchronisation), ${MESSAGE_REFUS}, portée de la copie différente de celle que le compte lit au point : réalignement de la copie requis.`,
    );
  });
});
