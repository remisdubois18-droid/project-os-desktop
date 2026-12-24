import type { CommonViewProps } from './AllTasksPage';

export function AllTasksCalendar({ tools }: CommonViewProps) {
  return <div className="view">{tools()}</div>;
}
