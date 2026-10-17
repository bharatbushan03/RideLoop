import { supabase } from './supabase';

export async function staffRows<T>(fn: string): Promise<T[]> {
  const { data, error } = await supabase.rpc(fn);
  if (error) throw new Error(error.message);
  return (Array.isArray(data) ? data : []) as T[];
}

export function titleCase(value: unknown): string {
  const text = String(value ?? '').trim();
  if (!text) return '';
  return text.charAt(0).toUpperCase() + text.slice(1).replace(/_/g, ' ');
}

export function when(iso: unknown): { date: string; time: string } {
  if (!iso) return { date: '', time: '' };
  const date = new Date(String(iso));
  if (Number.isNaN(date.getTime())) return { date: '', time: '' };
  return {
    date: date.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
    time: date.toLocaleTimeString('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
    }),
  };
}
