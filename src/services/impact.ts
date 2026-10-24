import { apiJson } from '@/lib/api';
import type { GreenImpactSummary } from '@/types/impact';

export function fetchPersonalImpact(): Promise<GreenImpactSummary> {
  return apiJson<GreenImpactSummary>('/api/mobile/impact');
}
