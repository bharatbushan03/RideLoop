type PerformanceFields = Record<string, boolean | number | string | null | undefined>;

const enabled = import.meta.env.VITE_PERF_LOGGING === 'true' || import.meta.env.DEV;

export function performanceEvent(name: string, fields: PerformanceFields = {}): void {
  if (!enabled) return;
  console.info(
    JSON.stringify({
      event: `performance.${name}`,
      at: new Date().toISOString(),
      ...fields,
    }),
  );
}

export function performanceNow(): number {
  return typeof globalThis.performance?.now === 'function' ? globalThis.performance.now() : Date.now();
}
