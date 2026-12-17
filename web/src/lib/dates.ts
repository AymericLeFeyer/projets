// Dates lisibles : « Aujourd'hui », « Demain », « lun. 22 déc. ».
import { addDaysTo, today } from '@shared/types';

export function dayLabel(date: string): string {
  const t = today();
  if (date === t) return 'Aujourd’hui';
  if (date === addDaysTo(t, 1)) return 'Demain';
  if (date === addDaysTo(t, -1)) return 'Hier';
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
}

export const isLate = (date: string | null): boolean => !!date && date < today();

/** Raccourcis de date : aujourd'hui, demain, lundi prochain. */
export function quickDates(): { label: string; value: string }[] {
  const t = today();
  const [y, m, d] = t.split('-').map(Number) as [number, number, number];
  const dow = new Date(y, m - 1, d).getDay();
  const toMonday = ((8 - dow) % 7) || 7;
  return [
    { label: 'Aujourd’hui', value: t },
    { label: 'Demain', value: addDaysTo(t, 1) },
    { label: 'Lundi', value: addDaysTo(t, toMonday) },
  ];
}
