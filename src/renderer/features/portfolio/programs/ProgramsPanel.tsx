/**
 * Onglet « Programmes » du Portefeuille (audit du 2026-12-11, FUN-03 / US-031) : programmes de l'espace (créer, renommer, mettre de
 * côté), programme et direction de chaque projet, et totaux par programme ou par direction calculés sur les lignes déjà lues de
 * la synthèse (`groupTotals`, aucun calcul du serveur en plus).
 */
import { useState, type FormEvent } from 'react';
import type { PortfolioOverview, PortfolioProjectRow } from '../../../../core/contracts/api/portfolio';
import type { PortfolioProgram, PortfolioPrograms } from '../../../../core/contracts/api/portfolio-demand';
import { groupTotals, type PortfolioGrouping } from '../../../../core/portfolio/programs';
import { call, toApiError, type ApiError } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { plural } from '../../../components/text';
import { Button, ErrorBanner, Spinner } from '../../../components/ui';
import { useOpenProject } from '../shared';
import '../demand.css';

function useRun(): { busy: boolean; error: ApiError | null; run: (fn: () => Promise<unknown>) => Promise<boolean> } {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const run = async (fn: () => Promise<unknown>) => {
    if (busy) return false;
    setBusy(true);
    setError(null);
    try {
      await fn();
      return true;
    } catch (e) {
      setError(toApiError(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

function GroupTable({ rows, by }: { rows: PortfolioProjectRow[]; by: PortfolioGrouping }) {
  const totals = groupTotals(rows, by);
  const label = by === 'program' ? 'Programme' : 'Direction';
  return (
    <div className="table-wrap">
      <table className="table" aria-label={`Totaux par ${label.toLowerCase()}`} data-totaux={by}>
        <thead>
          <tr>
            <th scope="col">{label}</th>
            <th scope="col">Projets</th>
            <th scope="col">Avancement</th>
            <th scope="col">En retard</th>
            <th scope="col">Bloqués</th>
            <th scope="col">Décisions en attente</th>
            <th scope="col">Dépendances en conflit</th>
          </tr>
        </thead>
        <tbody>
          {totals.map((g) => (
            <tr key={g.key || '—'} data-groupe={g.label}>
              <th scope="row">{g.label}</th>
              <td className="portfolio-num">{g.projectIds.length}</td>
              <td className="portfolio-num" title={`${g.done} terminés sur ${g.counted} éléments comptés`}>
                {g.ratio === null ? '—' : `${Math.round(g.ratio * 100)} %`}
              </td>
              <td className="portfolio-num">{g.overdue}</td>
              <td className="portfolio-num">{g.blocked}</td>
              <td className="portfolio-num">{g.pendingDecisions}</td>
              <td className="portfolio-num">{g.dependencyConflicts}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ProgramRow({ program, run, busy }: { program: PortfolioProgram; run: (fn: () => Promise<unknown>) => Promise<boolean>; busy: boolean }) {
  const [name, setName] = useState<string | null>(null);
  const archived = program.archivedAt !== null;
  const rename = async (e: FormEvent) => {
    e.preventDefault();
    if (name !== null && (await run(() => call('portfolio.saveProgram', { id: program.id, name })))) setName(null);
  };
  return (
    <li data-programme={program.name} className={archived ? 'muted' : ''}>
      {name === null ? (
        <>
          <strong>{program.name}</strong> <span className="muted small">({plural(program.projectIds.length, 'projet', 'projets')}{archived ? ', mis de côté' : ''})</span>{' '}
          {!archived && (
            <Button size="sm" onClick={() => setName(program.name)}>
              Renommer
            </Button>
          )}{' '}
          <Button size="sm" disabled={busy} onClick={() => void run(() => call('portfolio.archiveProgram', { id: program.id, archived: !archived }))}>
            {archived ? 'Remettre' : 'Mettre de côté'}
          </Button>
        </>
      ) : (
        <form className="demand-inline" onSubmit={rename}>
          <label htmlFor={`prog-${program.id}`} className="sr-only">
            Nouveau nom du programme {program.name}
          </label>
          <input id={`prog-${program.id}`} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          <Button data-shortcut="save" size="sm" variant="primary" type="submit" disabled={busy || !name.trim()}>
            Enregistrer
          </Button>
          <Button size="sm" onClick={() => setName(null)}>
            Annuler
          </Button>
        </form>
      )}
    </li>
  );
}

function ClassifyRow({ row, programs, run, busy }: { row: PortfolioProjectRow; programs: PortfolioProgram[]; run: (fn: () => Promise<unknown>) => Promise<boolean>; busy: boolean }) {
  const open = useOpenProject();
  const [direction, setDirection] = useState(row.direction ?? '');
  const save = (programId: string | null, dir: string) => run(() => call('portfolio.classifyProject', { projectId: row.projectId, programId, direction: dir.trim() || null }));
  const choices = programs.filter((p) => p.archivedAt === null || p.id === row.program?.id);
  return (
    <tr data-classement={row.name}>
      <th scope="row">
        <button type="button" className="link-button" onClick={() => open(row.projectId, 'cockpit')}>
          {row.code ? `${row.code} — ` : ''}
          {row.name}
        </button>
      </th>
      <td>
        <select aria-label={`Programme de ${row.name}`} disabled={busy} value={row.program?.id ?? ''} onChange={(e) => void save(e.target.value || null, row.direction ?? '')}>
          <option value="">Aucun</option>
          {choices.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </td>
      <td>
        <input
          aria-label={`Direction de ${row.name}`}
          list="prog-directions"
          value={direction}
          onChange={(e) => setDirection(e.target.value)}
          onBlur={() => {
            if (direction.trim() !== (row.direction ?? '')) void save(row.program?.id ?? null, direction);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          }}
        />
      </td>
    </tr>
  );
}

export function ProgramsPanel({ overview }: { overview: PortfolioOverview | undefined }) {
  const programs = useQuery<PortfolioPrograms>(() => call('portfolio.programs'), []);
  const { busy, error, run } = useRun();
  const [by, setBy] = useState<PortfolioGrouping>('program');
  const [name, setName] = useState('');
  const create = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => call('portfolio.saveProgram', { name }))) setName('');
  };
  if (programs.error) return <ErrorBanner error={programs.error} />;
  if (!programs.data || !overview) return <Spinner />;
  const list = programs.data.programs;
  return (
    <div className="portfolio-panel demand-programs">
      <ErrorBanner error={error} />
      <section className="portfolio-block" aria-label="Totaux">
        <div className="demand-toolbar">
          <span>Totaliser par</span>
          <label>
            <input type="radio" name="prog-by" checked={by === 'program'} onChange={() => setBy('program')} /> programme
          </label>
          <label>
            <input type="radio" name="prog-by" checked={by === 'direction'} onChange={() => setBy('direction')} /> direction
          </label>
        </div>
        <GroupTable rows={overview.rows} by={by} />
        <p className="muted small">Totaux calculés sur les projets de la synthèse ; un indicateur sans objet pour la méthode d’un projet n’est pas compté.</p>
      </section>
      <section className="portfolio-block" aria-label="Programmes">
        <h2>Programmes</h2>
        {list.length === 0 ? <p className="muted">Aucun programme. Un programme regroupe des projets qui servent un même objectif.</p> : (
          <ul className="demand-program-list">
            {list.map((p) => (
              <ProgramRow key={p.id} program={p} run={run} busy={busy} />
            ))}
          </ul>
        )}
        <form className="demand-inline" onSubmit={create}>
          <label htmlFor="prog-new">Nouveau programme</label>
          <input id="prog-new" value={name} onChange={(e) => setName(e.target.value)} />
          <Button variant="primary" type="submit" disabled={busy || !name.trim()}>
            Ajouter
          </Button>
        </form>
      </section>
      <section className="portfolio-block" aria-label="Classement des projets">
        <h2>Classement des projets</h2>
        <datalist id="prog-directions">
          {programs.data.directions.map((d) => (
            <option key={d} value={d} />
          ))}
        </datalist>
        <div className="table-wrap">
          <table className="table" aria-label="Programme et direction des projets">
            <thead>
              <tr>
                <th scope="col">Projet</th>
                <th scope="col">Programme</th>
                <th scope="col">Direction</th>
              </tr>
            </thead>
            <tbody>
              {overview.rows.map((r) => (
                <ClassifyRow key={`${r.projectId}|${r.program?.id ?? ''}|${r.direction ?? ''}`} row={r} programs={list} run={run} busy={busy} />
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
