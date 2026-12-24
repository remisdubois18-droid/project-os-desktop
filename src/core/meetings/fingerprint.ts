/**
 * Empreinte de la source d'un compte rendu (UC-32) : résume les données de la réunion dont le brouillon est tiré
 * (participants et présences, ordre du jour, notes, propositions, objets des sections `items`). Calculée à la
 * génération puis à la publication : si elle diffère, le brouillon est périmé et la publication est refusée.
 * Pure et déterministe ; le hachage est injecté (le noyau n'a pas accès aux modules de hachage du backend).
 * Ne pas confondre avec la somme de contrôle du texte publié.
 */
import { noteFormerlyLeftOut, type MinutesInput } from './minutes';
import { canonicalJson } from '../domain/canonical';

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const sortedBy = <T>(list: T[], key: (t: T) => string): T[] => [...list].sort((a, b) => cmp(key(a), key(b)));

type ItemLike = NonNullable<MinutesInput['sectionItems']> extends Map<string, (infer I)[]> ? I : never;
const itemSource = (i: ItemLike) => ({ id: i.id, ref: i.ref, typeKey: i.typeKey, title: i.title, state: i.state, fields: i.fields, deleted: !!i.deletedAt });

/**
 * Données normalisées de la source, indépendantes de l'ordre d'insertion non significatif. Les clés `minutesMode` et
 * `spoken` ne sont écrites que lorsque la donnée existe : sans elles l'instantané reste celui d'avant le chantier C1
 * (aucun brouillon existant n'est déclaré périmé). Le texte parlé n'y entre que par son empreinte et sa version.
 */
export function minutesSourceSnapshot(input: MinutesInput): unknown {
  return {
    ...(input.mode && input.mode !== 'notes' ? { minutesMode: input.mode } : {}),
    // Mandat D-288, ti-invitation (TI-5) : écrit seulement s'il est vrai (les empreintes des autres réunions ne changent pas).
    ...(input.withoutSpokenSource ? { withoutSpokenSource: true } : {}),
    ...(input.mode === 'transcription' && input.spoken
      ? {
          spoken: {
            recordingId: input.spoken.recordingId,
            transcriptId: input.spoken.transcriptId,
            version: input.spoken.version,
            textSha256: input.spoken.textSha256,
            marks: sortedBy(input.spoken.marks, (m) => `${m.agendaId}\u0000${m.startMs}`),
            // Mandat D-288, r2-seance : intervalles non recueillis, écrits seulement s'il y en a (aucun brouillon existant
            // sans intervalle n'est déclaré périmé).
            ...(input.spoken.gaps?.length ? { gaps: input.spoken.gaps.map((g) => ({ kind: g.kind, from: g.from, to: g.to, atMs: g.atMs })) } : {}),
          },
        }
      : {}),
    meetingType: input.meetingType.key,
    // Présences : l'ordre d'affichage n'est pas significatif, le contenu l'est.
    participants: sortedBy(
      input.participants.map((p) => ({ name: p.name, role: p.role, attendance: p.attendance })),
      (p) => `${p.name}\u0000${p.role ?? ''}\u0000${p.attendance}`,
    ),
    // Texte de la fiche repris faute de liste : écrit seulement s'il existe (les empreintes des autres réunions ne changent pas).
    ...(input.notedParticipants ? { notedParticipants: input.notedParticipants } : {}),
    // Ordre du jour : l'ordre des points est significatif (numérotation du compte rendu).
    agenda: [...input.agenda].sort((a, b) => a.position - b.position).map((p) => ({ title: p.title, itemId: p.itemId, notes: p.notes, uncertain: p.uncertain,
      // D-565 : écrits seulement s'ils existent (aucun brouillon d'une réunion sans plan n'est déclaré périmé).
      ...(p.durationMin ? { durationMin: p.durationMin } : {}), ...(p.presenter ? { presenter: p.presenter } : {}), ...(p.purpose ? { purpose: p.purpose } : {}), ...(p.outcome === 'postponed' ? { outcome: p.outcome } : {}) })),
    generalNotes: input.generalNotes,
    // V-05 (audit du 21/12/2026) : une note de cette réunion manquait au brouillon préparé avant la correction ; écrit seulement dans ce
    // cas, pour que ce brouillon soit dit à régénérer (les autres empreintes ne changent pas, une version validée non plus).
    ...(noteFormerlyLeftOut(input) ? { notesPlaced: true } : {}),
    proposals: sortedBy(input.proposals, (p) => p.id).map((p) => ({
      id: p.id,
      status: p.status,
      targetTypeKey: p.targetTypeKey,
      payload: p.payload,
      sourceExcerpt: p.sourceExcerpt,
      decidedBy: p.decidedBy,
      decisionNote: p.decisionNote,
      resultItemId: p.resultItemId,
    })),
    resultItems: sortedBy([...input.resultItems.values()], (i) => i.id).map(itemSource),
    // Mandat D-288, suites-cr (D-310 Q8) : une section dont l'état du jour est gardé ne dépend plus de l'état actuel des objets.
    sectionItems: sortedBy([...(input.sectionItems ?? new Map<string, ItemLike[]>()).entries()].filter(([k]) => !input.dayItems?.has(k)), ([k]) => k).map(([key, items]) => ({
      key,
      items: sortedBy(items, (i) => i.id).map(itemSource),
    })),
    // D-422 : décisions enregistrées prises en séance, écrites seulement s'il y en a (aucune empreinte existante ne change) ; une
    // décision prise en séance après le brouillon le rend périmé.
    ...(input.decidedHere?.length ? { decidedHere: sortedBy(input.decidedHere, (i) => i.id).map(itemSource) } : {}),
    // Mandat D-288, suites-cr : écrits seulement s'ils existent (les empreintes des autres brouillons ne changent pas).
    ...(input.dayItems?.size ? { dayItems: sortedBy([...input.dayItems.entries()], ([k]) => k).map(([key, body]) => ({ key, body })) } : {}),
    // Après la version 1 (état du jour gardé), les levées ne rendent plus le brouillon périmé : une correction se publie sans
    // régénérer, même si l'élément levé a été renommé depuis.
    ...(input.lifts?.length && !input.dayItems?.size
      ? { lifts: sortedBy(input.lifts, (l) => `${l.agendaId}\u0000${l.itemId}`).map((l) => ({ agendaId: l.agendaId, itemId: l.itemId, ref: l.ref, title: l.title, state: l.state, stateLabel: l.stateLabel, typeLabel: l.typeLabel, on: l.on })) }
      : {}),
  };
}

/** Empreinte (texte hexadécimal choisi par `hash`) de la source du compte rendu. */
export function fingerprintMinutesSource(input: MinutesInput, hash: (canonicalText: string) => string): string {
  return hash(canonicalJson(minutesSourceSnapshot(input)));
}
