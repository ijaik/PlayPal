export function shouldResetSubmittedSearch(
  text: string,
  submittedQuery: string,
): boolean {
  const trimmed = text.trim();
  return Boolean(submittedQuery) && (!trimmed || trimmed !== submittedQuery);
}
export function getActiveDebouncedQuery(
  query: string,
  submittedQuery: string,
  debouncedQuery: string,
): string {
  const trimmed = query.trim();
  return trimmed && trimmed !== submittedQuery ? debouncedQuery : "";
}
