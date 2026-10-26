const baseUrl = (process.env.API_BASE_URL || 'http://127.0.0.1:4000').replace(/\/$/, '');
const paths = (process.env.PERF_PATHS || '/health,/api/health/ready')
  .split(',')
  .map((path) => path.trim())
  .filter(Boolean);
const samples = Math.max(1, Number.parseInt(process.env.PERF_SAMPLES || '10', 10));

function percentile(values, fraction) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))];
}

for (const path of paths) {
  const durations = [];
  const statuses = [];
  for (let index = 0; index < samples; index += 1) {
    const startedAt = performance.now();
    const response = await fetch(`${baseUrl}${path}`);
    await response.arrayBuffer();
    durations.push(performance.now() - startedAt);
    statuses.push(response.status);
  }

  console.log(
    JSON.stringify({
      path,
      samples,
      statuses,
      p50Ms: Number(percentile(durations, 0.5).toFixed(2)),
      p95Ms: Number(percentile(durations, 0.95).toFixed(2)),
      durationsMs: durations.map((value) => Number(value.toFixed(2))),
    }),
  );
}
