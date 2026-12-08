/** Words shown to the reader for statuses and levels. */

export const statusLabel = (s: string) =>
  ({ new: 'Not practised yet', learning: 'Practising', known: 'Known', ignored: 'Skipped (name or number)' })[s] ?? s;

/** A plain-words level for a placement threshold on the Zipf frequency scale. */
export function levelLabel(threshold: number): string {
  if (threshold > 6.5) return 'just starting';
  if (threshold > 5.5) return 'beginner';
  if (threshold > 4.5) return 'intermediate';
  if (threshold > 3.5) return 'upper intermediate';
  return 'advanced';
}
