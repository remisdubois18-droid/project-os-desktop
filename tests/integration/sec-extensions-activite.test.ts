/**
 * Chantier `sec-fuites-modules`, correctif A (UC-38, UC-36 ; décision SEC-2 du propriétaire) : témoin unitaire de
 * `call-targets.ts` — textes des cibles du journal d'activité d'une extension identiques à ceux d'avant le correctif, relus à
 * l'identique. (Les essais du journal masqué pour un compte qui ne lit pas tout ont été retirés avec le mode équipe, D-313.)
 */
import { describe, expect, it } from 'vitest';
import { callTarget, callDesignation } from '../../src/backend/modules/extensions/call-targets';

describe('A call-targets : une seule source pour écrire et relire les cibles du journal', () => {
  it('textes identiques à ceux d’avant le correctif, relus à l’identique', () => {
    const p = '01a158a7-5dcf-72a6-b972-9678d165a955';
    const o = '01a158a7-5dd4-75ef-b234-b8c08967dc50';
    const cases: [string, string, ReturnType<typeof callDesignation>][] = [
      [callTarget.project(p), `projet ${p}`, { kind: 'project', projectId: p }],
      [callTarget.items(p), `objets du projet ${p}`, { kind: 'items', projectId: p, typeKeys: null }],
      [callTarget.items(p, ['action', 'decision']), `objets du projet ${p} (types action, decision)`, { kind: 'items', projectId: p, typeKeys: ['action', 'decision'] }],
      [callTarget.item(o), `objet ${o}`, { kind: 'item', itemId: o }],
      [callTarget.creation('action', p), `proposition de création (action) dans le projet ${p}`, { kind: 'project', projectId: p }],
      [callTarget.change('update', o), `proposition de modification de l’objet ${o}`, { kind: 'item', itemId: o }],
      [callTarget.change('transition', o), `proposition de changement d’état de l’objet ${o}`, { kind: 'item', itemId: o }],
      [callTarget.panel({ placement: 'project', projectId: p }), `panneau (projet ${p})`, { kind: 'project', projectId: p }],
      [callTarget.panel({ placement: 'workspace', projectId: null }), 'panneau (accueil de l’espace)', { kind: 'none' }],
      [callTarget.panel(null), 'panneau (aucun)', { kind: 'none' }],
    ];
    for (const [made, text, designation] of cases) {
      expect(made).toBe(text);
      expect(callDesignation(made), made).toEqual(designation);
    }
    // Cibles sans désignation.
    for (const t of ['', 'fichier « note.txt »', 'fichier : aucun choisi', 'fichier : exécution planifiée', 'requêtes du processus isolé', 'GET https://exemple.org/chemin', 'POST http://127.0.0.1:8080/a']) {
      expect(callDesignation(t), t).toEqual({ kind: 'none' });
    }
    // Inconnues : identifiant à espaces, texte tronqué, forme inattendue.
    for (const t of ['objet a b', `objets du projet ${p} (types action, `, 'projet ', 'quelque chose', `objet ${o}) ou autre`]) {
      expect(callDesignation(t), t).toEqual({ kind: 'unknown' });
    }
  });
});
