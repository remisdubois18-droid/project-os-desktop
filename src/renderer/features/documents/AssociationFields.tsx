/**
 * Choix FACULTATIF d'une méthode et d'un type de document pour un modèle. « Aucune » laisse le modèle sans
 * association (bibliothèque, préparation) : il est conservé et pourra être associé plus tard.
 */
import { useContext, useEffect, useState } from 'react';
import type { MethodVersionSummary } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { typesWithTrait } from '../../../core/domain/method-model';
import { compareSemver } from '../../../core/domain/semver';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';
import { Button, FormField } from '../../components/ui';
import { afterLeaveGuards } from '../../components/leave-guard';
import { NavigationContext } from '../../shell/navigation';
import { MOTS } from './mots-modeles';

/** Version de référence de chaque méthode : dernière en service, sinon dernière retirée (dépréciée), sinon son brouillon (D-753). */
const RANK = { published: 2, deprecated: 1, draft: 0 } as const;
export function useReferenceMethods() {
  return useQuery(async () => {
    const all = await call('methods.list', { includeDrafts: true });
    const byKey = new Map<string, MethodVersionSummary>();
    const projects = new Map<string, number>();
    for (const m of all) {
      const cur = byKey.get(m.key);
      const better =
        !cur ||
        RANK[m.status] > RANK[cur.status] ||
        (m.status === cur.status && compareSemver(m.version, cur.version) > 0);
      if (better) byKey.set(m.key, m);
      projects.set(m.key, (projects.get(m.key) ?? 0) + m.projectCount);
    }
    return [...byKey.values()].map((m) => ({ ...m, projectCount: projects.get(m.key) ?? 0 })).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  }, [], exceptProjectContent);
}

/** Méthode qui sert au plus grand nombre de projets ; `null` si aucun projet n'existe encore. */
export function mostUsed<T extends Pick<MethodVersionSummary, 'projectCount'>>(methods: readonly T[]): T | null {
  return methods.reduce<T | null>((best, m) => (m.projectCount > (best?.projectCount ?? 0) ? m : best), null);
}

export interface Association {
  methodKey: string;
  typeKey: string;
}

export function AssociationFields({
  idPrefix,
  value,
  onChange,
  allowNone,
}: {
  idPrefix: string;
  value: Association | null;
  onChange: (a: Association | null) => void;
  allowNone: boolean;
}) {
  const nav = useContext(NavigationContext);
  const methods = useReferenceMethods();
  const [def, setDef] = useState<MethodDefinition | null>(null);
  const method = methods.data?.find((m) => m.key === value?.methodKey);

  useEffect(() => {
    setDef(null);
    if (!method) return;
    let alive = true;
    void call('methods.get', { key: method.key, version: method.version }).then((r) => {
      if (!alive) return;
      setDef(r.definition);
      const types = typesWithTrait(r.definition, 'document');
      if (value && !types.some((t) => t.key === value.typeKey)) onChange({ methodKey: value.methodKey, typeKey: types[0]?.key ?? '' });
    });
    return () => {
      alive = false;
    };
  }, [method?.key, method?.version]);

  const docTypes = def ? typesWithTrait(def, 'document') : [];
  return (
    <>
      <FormField label="Méthode" htmlFor={`${idPrefix}-method`} hint={allowNone ? MOTS.methodeFacultative : undefined}>
        <select id={`${idPrefix}-method`} value={value?.methodKey ?? ''} onChange={(e) => onChange(e.target.value ? { methodKey: e.target.value, typeKey: e.target.value === value?.methodKey ? value.typeKey : '' } : null)}>
          {allowNone && <option value="">{MOTS.methodeAucune}</option>}
          {!allowNone && !value && <option value="">— Choisir —</option>}
          {(methods.data ?? []).map((m) => (
            <option key={m.key} value={m.key}>
              {m.name} ({m.version}
              {m.status === 'deprecated' ? ', archivée' : m.status === 'draft' ? ', brouillon' : ''})
            </option>
          ))}
        </select>
      </FormField>
      {value && (
        <FormField label="Type de document" htmlFor={`${idPrefix}-type`}>
          <select id={`${idPrefix}-type`} value={value.typeKey} onChange={(e) => onChange({ methodKey: value.methodKey, typeKey: e.target.value })} disabled={docTypes.length === 0}>
            {docTypes.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </FormField>
      )}
      {value && def && docTypes.length === 0 && (
        <div className="banner banner-warning" role="status">
          {MOTS.aucunTypeDocument}{' '}
          {nav && <Button size="sm" onClick={() => afterLeaveGuards(() => nav.navigate({ kind: 'section', key: 'studio' }))}>Ouvrir Méthodes</Button>}
        </div>
      )}
    </>
  );
}
