/** Words shown to the reader for statuses and levels, in the interface language. */
import { t } from '../i18n';
import type { ItemStatus } from './db';

export const statusLabel = (s: ItemStatus) => t(`status.${s}`);

/** A plain-words level for a placement threshold on the Zipf frequency scale. */
export function levelLabel(threshold: number): string {
  if (threshold > 6.5) return t('level.start');
  if (threshold > 5.5) return t('level.beginner');
  if (threshold > 4.5) return t('level.intermediate');
  if (threshold > 3.5) return t('level.upper');
  return t('level.advanced');
}
