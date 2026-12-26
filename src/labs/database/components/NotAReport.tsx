export const RESULT_TITLE = 'Query result as a table';

/** Stands on the map when a query returned something else than the report. */
export function NotAReport({ problem }: { problem: string }) {
  return (
    <>
      <p>{problem}</p>
      <p>You find the full result in “{RESULT_TITLE}”.</p>
    </>
  );
}
