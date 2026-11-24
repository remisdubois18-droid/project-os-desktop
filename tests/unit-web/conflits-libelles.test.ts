/**
 * CORR-QA13-14 (UC-42, UC-09) : la carte « Conflit » parle en clair. QA-13 : le message du point cite les clés brutes
 * (identifiant du point d'ordre du jour compris) ; le poste les remplace par les libellés du tableau, sans toucher au
 * texte du point. QA-14 : sans la liste des comptes, les deux valeurs du compte d'un rôle se distinguent sans révéler
 * d'identité (jamais l'identifiant).
 */
import { describe, expect, it } from "vitest";
import type { SyncConflict } from "../../src/core/contracts/api/sync";
import {
  conflictMessage,
  shownRow,
} from "../../src/renderer/features/sync/ConflictsSection";

const POINT = "01a17d63-0289-7d7d-9062-e0c0e08923bb";
const SUFFIX =
  " modifié(s) aussi sur un autre poste depuis votre lecture ; rien n’est appliqué au point, arbitrage à faire sur ce poste.";
const conflict = (
  keys: string[],
  message: string,
): Pick<SyncConflict, "message" | "fields"> => ({
  message,
  fields: keys.map((key) => ({ key, base: null, mine: "a", theirs: "b" })),
});

describe("D-267 : forme neutre à l’écran, sans accord ; anciennes formes gardées reconnues", () => {
  const ONE =
    " modifié aussi sur un autre poste depuis votre lecture ; rien n’est appliqué au point, arbitrage à faire sur ce poste.";
  const MANY =
    " modifiés aussi sur un autre poste depuis votre lecture ; rien n’est appliqué au point, arbitrage à faire sur ce poste.";
  const TAIL = " ; rien n’est appliqué au point, arbitrage à faire sur ce poste.";
  const NEUTRE = (labels: string) => `Conflit : changement fait aussi sur un autre poste depuis votre lecture — ${labels}${TAIL}`;
  it("une clé, deux clés : forme neutre sans « modifié »", () => {
    expect(conflictMessage(conflict(["generalNotes"], `Conflit : generalNotes${ONE}`))).toBe(NEUTRE("notes de la réunion"));
    expect(conflictMessage(conflict(["generalNotes", "roles.chef.accountId"], `Conflit : generalNotes, roles.chef.accountId${MANY}`))).toBe(
      NEUTRE("notes de la réunion, compte associé au rôle « chef »"),
    );
    expect(conflictMessage(conflict(["generalNotes"], `Conflit : generalNotes${ONE}`))).not.toMatch(/modifiés?/);
  });
  it("ancienne forme « modifié(s) » d’un conflit déjà gardé : reconnue, rendue en forme neutre", () => {
    expect(conflictMessage(conflict(["generalNotes"], `Conflit : generalNotes${SUFFIX}`))).toBe(NEUTRE("notes de la réunion"));
  });
});

describe("QA-13 message de la carte", () => {
  it("remplace la clé d’un point d’ordre du jour par son libellé, sans identifiant", () => {
    const k = `agenda.${POINT}.notes`;
    const out = conflictMessage(
      conflict([k], `Conflit : ${k}${SUFFIX}`),
      new Map([[POINT, "Budget"]]),
    );
    expect(out).toBe(`Conflit : changement fait aussi sur un autre poste depuis votre lecture — notes du point « Budget » ; rien n’est appliqué au point, arbitrage à faire sur ce poste.`);
    expect(out).not.toContain(POINT);
  });
  it("libellé sans titre quand le point est inconnu de cette copie", () => {
    const k = `agenda.${POINT}.notes`;
    expect(conflictMessage(conflict([k], `Conflit : ${k}${SUFFIX}`))).toBe(
      `Conflit : changement fait aussi sur un autre poste depuis votre lecture — notes du point ; rien n’est appliqué au point, arbitrage à faire sur ce poste.`,
    );
  });
  it("notes générales et compte d’un rôle, plusieurs clés", () => {
    const msg = `Conflit : generalNotes, roles.chef.accountId${SUFFIX}`;
    const out = conflictMessage(
      conflict(["generalNotes", "roles.chef.accountId"], msg),
    );
    expect(out).toBe(
      `Conflit : changement fait aussi sur un autre poste depuis votre lecture — notes de la réunion, compte associé au rôle « chef » ; rien n’est appliqué au point, arbitrage à faire sur ce poste.`,
    );
  });
  it("laisse intact un message d’une autre forme ou dont les clés ne correspondent pas", () => {
    const other =
      "Conflit : objet supprimé d’un côté, modifié de l’autre ; rien n’est appliqué au point, arbitrage à faire sur ce poste.";
    expect(conflictMessage(conflict(["deleted"], other))).toBe(other);
    const mismatch = `Conflit : autre.chose${SUFFIX}`;
    expect(conflictMessage(conflict(["generalNotes"], mismatch))).toBe(
      mismatch,
    );
  });
});

describe("QA-14 compte associé à un rôle sans liste des comptes", () => {
  const row = (base: unknown, mine: unknown, theirs: unknown) => ({
    key: "roles.chef.accountId",
    base,
    mine,
    theirs,
  });
  it("distingue le compte du poste de l’autre compte", () => {
    const r = shownRow(
      row(null, "acc-lou", "acc-camille"),
      new Map(),
      "acc-lou",
    );
    expect(r).toEqual({
      base: "(vide)",
      mine: "un compte de l’espace (le vôtre)",
      theirs: "un autre compte de l’espace",
    });
  });
  it("distingue deux comptes dont aucun n’est le sien", () => {
    const r = shownRow(row(null, "acc-x", "acc-y"), new Map(), "acc-lou");
    expect(r.mine).toBe("un compte de l’espace");
    expect(r.theirs).toBe("un autre compte de l’espace");
  });
  it("une même valeur garde le même libellé", () => {
    const r = shownRow(row("acc-x", "acc-y", "acc-x"), new Map(), null);
    expect(r.base).toBe(r.theirs);
    expect(r.mine).not.toBe(r.base);
  });
  it("ne montre jamais l’identifiant ; le nom prévaut quand la liste est lisible", () => {
    const none = shownRow(
      row(null, "acc-lou", "acc-camille"),
      new Map(),
      "acc-lou",
    );
    expect(JSON.stringify(none)).not.toMatch(/acc-/);
    const named = shownRow(
      row(null, "acc-lou", "acc-camille"),
      new Map([
        ["acc-lou", "Lou"],
        ["acc-camille", "Camille"],
      ]),
      "acc-lou",
    );
    expect(named).toEqual({ base: "(vide)", mine: "Lou", theirs: "Camille" });
  });
  it("les autres champs sont présentés comme avant", () => {
    expect(
      shownRow(
        {
          key: "status",
          base: "pending",
          mine: "accepted",
          theirs: "rejected",
        },
        new Map(),
        null,
      ),
    ).toEqual({ base: "en attente", mine: "acceptée", theirs: "rejetée" });
  });
});
