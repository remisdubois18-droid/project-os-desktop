/**
 * BAO-21, étape 2 (UC-16, UC-37, UC-42) : calcul pur de « Pour vous » à partir d'événements d'historique (formes relevées sur des
 * événements réels : `item` créé avec `data.typeKey` et `data.fields`, `item` modifié avec `changes` en `fields.<clé>` et `data.ref`
 * seul, `comment.*` avec `data.commentId` et le texte après la modification dans `data["Texte après"]`).
 *
 * Lignes : mention de moi par un autre ; assignation à moi par un autre (création ou changement d'un champ « personne » d'une action
 * vers mon nom, `designatedOn`, égalité stricte) ; commentaire d'un autre sur un élément qui me désigne. Mes propres gestes exclus ;
 * commentaire supprimé ou mention retirée par modification : plus de ligne (dernier état du commentaire).
 */
import { describe, expect, it } from 'vitest';
import { computeForYou, unseenCount, type ActivityMe, type ActivityProjectInput } from '../../src/core/activity';
import type { HistoryEvent } from '../../src/core/contracts/entities';
import { simpleMethod } from '../../src/core/methods/builtin';

const PAUL = 'acc-paul';
const LUCIE = 'acc-lucie';
const PEOPLE = [{ name: 'Lucie', aliases: ['L. Morel'] }, { name: 'Paul' }, { name: 'Jean Martin' }];
const lucie: ActivityMe = { actorId: LUCIE, name: 'Lucie' };
const paul: ActivityMe = { actorId: PAUL, name: 'Paul' };

let seq = 0;
const at = (n: number) => new Date(Date.UTC(2026, 10, 19, 8, n)).toISOString();
function ev(e: Partial<HistoryEvent> & Pick<HistoryEvent, 'entityKind' | 'entityId' | 'action'>, by: 'paul' | 'lucie' = 'paul'): HistoryEvent {
  seq += 1;
  return {
    seq,
    id: `e${seq}`,
    at: at(seq),
    actorId: by === 'paul' ? PAUL : LUCIE,
    actorName: by === 'paul' ? 'Paul' : 'Lucie',
    projectId: 'p1',
    changes: [],
    data: {},
    correlationId: null,
    ...e,
  };
}
const created = (id: string, fields: Record<string, unknown>, by: 'paul' | 'lucie' = 'paul', typeKey = 'action', title = `Titre ${id}`) =>
  ev({ entityKind: 'item', entityId: id, action: 'created', data: { ref: `A-${id}`, typeKey, title, state: 'a_faire', fields, phase: null, origin: { kind: 'manual' } } }, by);
const updated = (id: string, changes: { field: string; before: unknown; after: unknown }[], by: 'paul' | 'lucie' = 'paul') =>
  ev({ entityKind: 'item', entityId: id, action: 'updated', changes, data: { ref: `A-${id}` } }, by);
const comment = (action: 'added' | 'edited' | 'removed', item: string, commentId: string, text: string | null, by: 'paul' | 'lucie' = 'paul', before: string | null = null) =>
  ev(
    {
      entityKind: 'comment',
      entityId: item,
      action: `comment.${action}`,
      data: { ref: `A-${item}`, title: `Titre ${item}`, summary: 's', commentId, ...(before === null ? {} : { 'Texte avant': before }), ...(text === null ? {} : { 'Texte après': text }) },
    },
    by,
  );
const project = (events: HistoryEvent[], over: Partial<ActivityProjectInput> = {}): ActivityProjectInput => ({
  id: 'p1',
  name: 'Projet Alpha',
  definition: simpleMethod,
  // `history.list` rend les événements du plus récent au plus ancien.
  events: [...events].reverse(),
  ...over,
});
const kinds = (lines: ReturnType<typeof computeForYou>['lines']) => lines.map((l) => `${l.kind}:${l.itemId}`);

describe('« Pour vous » : personne renommée ou fusionnée', () => {
  const renamed: ActivityMe = { actorId: LUCIE, name: 'Lucie Morel', otherNames: ['Lucie'] };
  it('un collègue corrige mon nom : aucune action ne m’est dite « confiée » pour autant', () => {
    const e = [created('i1', { responsable: 'Lucie' }, 'lucie'), updated('i1', [{ field: 'fields.responsable', before: 'Lucie', after: 'Lucie Morel' }])];
    expect(computeForYou([project(e)], renamed, PEOPLE).lines).toEqual([]);
  });

  it('une action confiée sous mon ancien nom reste dite, à sa date', () => {
    const e = [created('i1', { responsable: 'Lucie' }), updated('i1', [{ field: 'fields.responsable', before: 'Lucie', after: 'Lucie Morel' }], 'lucie')];
    expect(computeForYou([project(e)], renamed, PEOPLE).lines).toEqual([expect.objectContaining({ kind: 'assigned', itemId: 'i1', seq: e[0]!.seq })]);
  });
});

describe('« Pour vous » : mentions', () => {
  it('mention de moi par un autre : une ligne, titre et référence de l’événement', () => {
    const r = computeForYou([project([comment('added', 'i1', 'c1', 'Bonjour @Lucie')])], lucie, PEOPLE);
    expect(r.lines).toEqual([
      expect.objectContaining({ kind: 'mention', projectId: 'p1', projectName: 'Projet Alpha', itemId: 'i1', ref: 'A-i1', title: 'Titre i1', by: 'Paul' }),
    ]);
    expect(r.mentionsUnread).toBe(false);
  });

  it('alias confirmé : compte comme une mention de moi ; nom inexact ou autre personne : rien', () => {
    expect(kinds(computeForYou([project([comment('added', 'i1', 'c1', 'Vu @L. Morel')])], lucie, PEOPLE).lines)).toEqual(['mention:i1']);
    expect(computeForYou([project([comment('added', 'i1', 'c1', '@lucie @Lucienne @Jean Martin lucie@Lucie.fr')])], lucie, PEOPLE).lines).toEqual([]);
  });

  it('ma propre mention de moi-même, ou celle de l’auteur sur son poste : exclue', () => {
    expect(computeForYou([project([comment('added', 'i1', 'c1', '@Lucie', 'lucie')])], lucie, PEOPLE).lines).toEqual([]);
    expect(computeForYou([project([comment('added', 'i1', 'c1', '@Lucie')])], paul, PEOPLE).lines).toEqual([]);
  });

  it('mention retirée par modification : plus de ligne ; ajoutée par modification : une ligne à la date de la modification', () => {
    const retirée = [comment('added', 'i1', 'c1', '@Lucie relis'), comment('edited', 'i1', 'c1', 'relis', 'paul', '@Lucie relis')];
    expect(computeForYou([project(retirée)], lucie, PEOPLE).lines).toEqual([]);
    const ajoutée = [comment('added', 'i1', 'c1', 'relis'), comment('edited', 'i1', 'c1', '@Lucie relis', 'paul', 'relis')];
    const [line] = computeForYou([project(ajoutée)], lucie, PEOPLE).lines;
    expect(line).toMatchObject({ kind: 'mention', seq: ajoutée[1]!.seq, at: ajoutée[1]!.at });
  });

  it('modification qui garde la mention : la ligne garde la date de la première mention', () => {
    const e = [comment('added', 'i1', 'c1', '@Lucie relis'), comment('edited', 'i1', 'c1', '@Lucie relis vite', 'paul', '@Lucie relis')];
    expect(computeForYou([project(e)], lucie, PEOPLE).lines.map((l) => l.seq)).toEqual([e[0]!.seq]);
  });

  it('commentaire supprimé : ne notifie plus', () => {
    const e = [comment('added', 'i1', 'c1', '@Lucie relis'), comment('removed', 'i1', 'c1', null, 'paul', '@Lucie relis')];
    expect(computeForYou([project(e)], lucie, PEOPLE).lines).toEqual([]);
  });

  it('liste des personnes non lue : aucune mention comptée, et c’est dit', () => {
    const r = computeForYou([project([comment('added', 'i1', 'c1', '@Lucie')])], lucie, null);
    expect(r.lines).toEqual([]);
    expect(r.mentionsUnread).toBe(true);
  });
});

describe('« Pour vous » : assignations', () => {
  it('création d’une action avec mon nom dans un champ « personne » par un autre : une ligne', () => {
    expect(kinds(computeForYou([project([created('i1', { responsable: 'Lucie' })])], lucie, PEOPLE).lines)).toEqual(['assigned:i1']);
  });

  it('changement du champ vers mon nom : une ligne ; vers un autre ensuite : plus de ligne', () => {
    const e = [created('i1', { responsable: 'Paul' }), updated('i1', [{ field: 'fields.responsable', before: 'Paul', after: 'Lucie' }])];
    expect(computeForYou([project(e)], lucie, PEOPLE).lines).toEqual([expect.objectContaining({ kind: 'assigned', seq: e[1]!.seq, title: 'Titre i1', ref: 'A-i1' })]);
    const e2 = [...e, updated('i1', [{ field: 'fields.responsable', before: 'Lucie', after: 'Jean Martin' }])];
    expect(computeForYou([project(e2)], lucie, PEOPLE).lines).toEqual([]);
  });

  it('égalité stricte : « lucie » ou « Lucie » suivi d’une espace ne désignent pas', () => {
    expect(computeForYou([project([created('i1', { responsable: 'lucie' }), created('i2', { responsable: 'Lucie ' })])], lucie, PEOPLE).lines).toEqual([]);
  });

  it('champ « personne » d’un type sans le trait « action » (décideur) : pas une assignation', () => {
    expect(computeForYou([project([created('d1', { decideur: 'Lucie' }, 'paul', 'decision')])], lucie, PEOPLE).lines).toEqual([]);
  });

  it('je m’assigne moi-même : aucune ligne', () => {
    expect(computeForYou([project([created('i1', { responsable: 'Lucie' }, 'lucie')])], lucie, PEOPLE).lines).toEqual([]);
  });

  it('création hors de l’horizon lu : le type se déduit de la méthode (champ porté par des actions seulement)', () => {
    const e = [updated('i9', [{ field: 'fields.responsable', before: null, after: 'Lucie' }])];
    expect(kinds(computeForYou([project(e)], lucie, PEOPLE).lines)).toEqual(['assigned:i9']);
    // Sans titre dans l'événement : la ligne garde la référence, sans titre inventé.
    expect(computeForYou([project(e)], lucie, PEOPLE).lines[0]).toMatchObject({ ref: 'A-i9', title: null });
  });

  it('création hors de l’horizon et champ porté aussi par un type sans le trait « action » : rien n’est deviné', () => {
    const shared = {
      ...simpleMethod,
      objectTypes: simpleMethod.objectTypes.map((t) => (t.key === 'decision' ? { ...t, fields: [...t.fields, { key: 'responsable', label: 'Responsable', type: 'person' as const }] } : t)),
    };
    const e = [updated('i9', [{ field: 'fields.responsable', before: null, after: 'Lucie' }])];
    expect(computeForYou([project(e, { definition: shared })], lucie, PEOPLE).lines).toEqual([]);
    // Avec la création lue (type connu), la même méthode désigne bien l'action.
    const known = [created('i8', { responsable: 'Paul' }), updated('i8', [{ field: 'fields.responsable', before: 'Paul', after: 'Lucie' }])];
    expect(kinds(computeForYou([project(known, { definition: shared })], lucie, PEOPLE).lines)).toEqual(['assigned:i8']);
  });

  it('élément supprimé : plus de ligne ; restauré : la ligne revient', () => {
    const del = [created('i1', { responsable: 'Lucie' }), ev({ entityKind: 'item', entityId: 'i1', action: 'deleted', data: { ref: 'A-i1', title: 'Titre i1' } })];
    expect(computeForYou([project(del)], lucie, PEOPLE).lines).toEqual([]);
    const back = [...del, ev({ entityKind: 'item', entityId: 'i1', action: 'restored', data: { ref: 'A-i1' } })];
    expect(kinds(computeForYou([project(back)], lucie, PEOPLE).lines)).toEqual(['assigned:i1']);
  });

  it('titre modifié : la ligne montre le dernier titre lu', () => {
    const e = [created('i1', { responsable: 'Lucie' }), updated('i1', [{ field: 'title', before: 'Titre i1', after: 'Nouveau titre' }])];
    expect(computeForYou([project(e)], lucie, PEOPLE).lines[0]).toMatchObject({ title: 'Nouveau titre' });
  });
});

describe('« Pour vous » : commentaires sur un élément qui me désigne', () => {
  it('commentaire d’un autre sur une action dont je suis responsable : une ligne', () => {
    const e = [created('i1', { responsable: 'Lucie' }, 'lucie'), comment('added', 'i1', 'c1', 'Où en est-on ?')];
    expect(kinds(computeForYou([project(e)], lucie, PEOPLE).lines)).toEqual(['comment:i1']);
  });

  it('mon propre commentaire, ou un élément qui ne me désigne pas : rien', () => {
    const e = [created('i1', { responsable: 'Lucie' }, 'lucie'), comment('added', 'i1', 'c1', 'Fait', 'lucie'), created('i2', { responsable: 'Paul' }), comment('added', 'i2', 'c2', 'Note')];
    expect(computeForYou([project(e)], lucie, PEOPLE).lines).toEqual([]);
  });

  it('désignation inconnue (création hors de l’horizon, aucun changement lu) : rien n’est deviné', () => {
    expect(computeForYou([project([comment('added', 'i7', 'c1', 'Où en est-on ?')])], lucie, PEOPLE).lines).toEqual([]);
  });

  it('commentaire qui me mentionne sur un élément qui me désigne : une seule ligne, « mention »', () => {
    const e = [created('i1', { responsable: 'Lucie' }, 'lucie'), comment('added', 'i1', 'c1', '@Lucie regarde')];
    expect(kinds(computeForYou([project(e)], lucie, PEOPLE).lines)).toEqual(['mention:i1']);
  });

  describe('réponse à mon commentaire (D-1390)', () => {
    const reponse = (id: string, to: string, text = 'D’accord', author = LUCIE, by: 'paul' | 'lucie' = 'paul') => {
      const e = comment('added', 'i1', id, text, by);
      return { ...e, data: { ...(e.data as object), replyTo: to, replyToAuthor: author } };
    };
    it('une ligne « réponse », même si mon commentaire est plus vieux que ce qui est lu', () => {
      expect(kinds(computeForYou([project([comment('added', 'i1', 'c1', 'Quand ?', 'lucie'), reponse('c2', 'c1')])], lucie, PEOPLE).lines)).toEqual(['reply:i1']);
      expect(computeForYou([project([reponse('c2', 'c1')])], lucie, PEOPLE).lines.map((l) => l.key)).toEqual(['reply:c2']);
    });
    it('écrite sur un de mes autres ordinateurs : mon commentaire est reconnu', () => {
      expect(kinds(computeForYou([project([reponse('c2', 'c1-marque', 'Vu', 'ancien-profil')])], { ...lucie, ownMarks: ['-marque'] }, PEOPLE).lines)).toEqual(['reply:i1']);
    });
    it('une seule ligne si la réponse me mentionne ; rien pour ma propre réponse, celle faite à un autre, ou une réponse supprimée', () => {
      expect(kinds(computeForYou([project([reponse('c2', 'c1', '@Lucie oui')])], lucie, PEOPLE).lines)).toEqual(['mention:i1']);
      expect(computeForYou([project([reponse('c2', 'c1', 'Fait', LUCIE, 'lucie')])], lucie, PEOPLE).lines).toEqual([]);
      expect(computeForYou([project([reponse('c2', 'c1', 'Fait', PAUL)])], lucie, PEOPLE).lines).toEqual([]);
      expect(computeForYou([project([reponse('c2', 'c1'), comment('removed', 'i1', 'c2', null)])], lucie, PEOPLE).lines).toEqual([]);
    });
    it('un fil réglé ou rouvert par un autre ne fait pas de ligne et ne change pas l’auteur du commentaire', () => {
      const regle = (action: string, by: 'paul' | 'lucie') => ev({ entityKind: 'comment', entityId: 'i1', action, data: { ref: 'A-i1', title: 'Titre i1', summary: 's', commentId: 'c1' } }, by);
      expect(computeForYou([project([regle('comment.settled', 'paul'), regle('comment.reopened', 'paul')])], lucie, PEOPLE).lines).toEqual([]);
      expect(computeForYou([project([regle('comment.settled', 'lucie'), comment('edited', 'i1', 'c1', '@Lucie relis', 'paul', 'x')])], lucie, PEOPLE).lines.map((l) => l.kind)).toEqual(['mention']);
    });
  });

  it('commentaire supprimé ensuite : plus de ligne', () => {
    const e = [created('i1', { responsable: 'Lucie' }, 'lucie'), comment('added', 'i1', 'c1', 'x'), comment('removed', 'i1', 'c1', null, 'paul', 'x')];
    expect(computeForYou([project(e)], lucie, PEOPLE).lines).toEqual([]);
  });
});

describe('« Pour vous » : horizon, ordre, marque « vu », poste seul', () => {
  it('lignes du plus récent au plus ancien, plusieurs projets mêlés', () => {
    const a = [created('i1', { responsable: 'Lucie' })];
    const b = [comment('added', 'j1', 'c9', '@Lucie')];
    const r = computeForYou([project(a), project(b, { id: 'p2', name: 'Bêta' })], lucie, PEOPLE);
    expect(r.lines.map((l) => `${l.projectName}:${l.kind}`)).toEqual(['Bêta:mention', 'Projet Alpha:assigned']);
  });

  it('événement plus ancien que l’horizon : sert à l’état, ne fait pas de ligne', () => {
    const e = [created('i1', { responsable: 'Lucie' }, 'lucie'), comment('added', 'i1', 'c1', 'vieux'), comment('added', 'i1', 'c2', 'récent')];
    const r = computeForYou([project(e)], lucie, PEOPLE, { since: e[2]!.at });
    expect(r.lines.map((l) => l.key)).toEqual(['comment:c2']);
  });

  it('nombre de lignes non vues : `seq` au-delà de la marque', () => {
    const e = [created('i1', { responsable: 'Lucie' }), comment('added', 'i2', 'c1', '@Lucie')];
    const { lines } = computeForYou([project(e)], lucie, PEOPLE);
    expect(unseenCount(lines, null)).toBe(2);
    expect(unseenCount(lines, e[0]!.seq)).toBe(1);
    expect(unseenCount(lines, e[1]!.seq)).toBe(0);
  });

  it('poste seul : tous les gestes sont ceux de la personne, « Pour vous » est vide par construction', () => {
    const solo: ActivityMe = { actorId: 'profil-du-poste', name: 'Lucie' };
    const mine = (e: HistoryEvent) => ({ ...e, actorId: 'profil-du-poste', actorName: 'Lucie' });
    const e = [created('i1', { responsable: 'Lucie' }), comment('added', 'i1', 'c1', '@Lucie')].map(mine);
    expect(computeForYou([project(e)], solo, [{ name: 'Lucie' }]).lines).toEqual([]);
    // Projet reçu d'un autre (événements d'un autre acteur) : ses lignes apparaissent, « moi » reconnu par le nom du profil.
    const reçu = [created('i1', { responsable: 'Lucie' }), comment('added', 'i1', 'c1', '@Lucie')];
    expect(kinds(computeForYou([project(reçu)], solo, [{ name: 'Lucie' }]).lines)).toEqual(['mention:i1', 'assigned:i1']);
  });

  it('événement sans données : ignoré sans erreur', () => {
    const bare = ev({ entityKind: 'comment', entityId: 'i1', action: 'comment.added', data: null });
    expect(computeForYou([project([bare])], lucie, PEOPLE).lines).toEqual([]);
  });
});

describe('responsable rempli par un changement de statut (D-596)', () => {
  it('compte comme une assignation', () => {
    const start = created('i1', {});
    const passage = ev({ entityKind: 'item', entityId: 'i1', action: 'transitioned', changes: [{ field: 'state', before: 'a_faire', after: 'en_cours' }, { field: 'fields.responsable', before: null, after: 'Lucie' }], data: { ref: 'A-i1' } });
    expect(kinds(computeForYou([project([start, passage])], lucie, PEOPLE).lines)).toEqual(['assigned:i1']);
  });
});
