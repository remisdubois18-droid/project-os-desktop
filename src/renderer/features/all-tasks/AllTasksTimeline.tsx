import type { CommonViewProps } from './AllTasksPage';

export function AllTasksTimeline({ tools }: CommonViewProps) {
  return <div className="view">{tools()}</div>;
}
