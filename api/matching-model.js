const FEATURE_KEYS = Object.freeze([
  'pickupProximity',
  'destinationProximity',
  'departureFit',
  'routeCompatibility',
  'routeEfficiency',
  'preferenceFit',
  'reliability',
  'verification',
  'capacity',
]);

const DEFAULT_LEARNING_WEIGHTS = Object.freeze({
  pickupProximity: 1.7,
  destinationProximity: 1.7,
  departureFit: 1.25,
  routeCompatibility: 1.15,
  routeEfficiency: 0.9,
  preferenceFit: 0.55,
  reliability: 0.8,
  verification: 0.35,
  capacity: 0.2,
});

export const LEARNING_MODEL_VERSION = 'online-logistic-v1';
export const MIN_TRAINING_EXAMPLES = 8;

function clamp(value, min = 0, max = 1) {
  return Math.max(min, Math.min(max, value));
}

function finiteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function sigmoid(value) {
  if (value >= 0) {
    const z = Math.exp(-value);
    return 1 / (1 + z);
  }
  const z = Math.exp(value);
  return z / (1 + z);
}

function emptyWeights() {
  return Object.fromEntries(FEATURE_KEYS.map((key) => [key, DEFAULT_LEARNING_WEIGHTS[key]]));
}

export function coldStartLearningModel() {
  return {
    version: LEARNING_MODEL_VERSION,
    bias: -3.35,
    weights: emptyWeights(),
    sampleCount: 0,
    trained: false,
    trainingStatus: 'cold_start',
  };
}

export function scoreLearningModel(features = {}, model = coldStartLearningModel()) {
  const weights = model?.weights ?? DEFAULT_LEARNING_WEIGHTS;
  const linear = FEATURE_KEYS.reduce(
    (sum, key) => {
      const feature = clamp(finiteNumber(features[key]) ?? 0.5);
      const weight = finiteNumber(weights[key]) ?? DEFAULT_LEARNING_WEIGHTS[key];
      return sum + feature * weight;
    },
    finiteNumber(model?.bias) ?? -3.35,
  );

  return clamp(sigmoid(linear));
}

function featuresFromOutcome(outcome) {
  const breakdown = outcome?.breakdown;
  if (!breakdown || typeof breakdown !== 'object' || Array.isArray(breakdown)) return null;
  const nested = breakdown.features;
  const source =
    nested && typeof nested === 'object' && !Array.isArray(nested) ? nested : breakdown;
  const features = {};
  for (const key of FEATURE_KEYS) {
    const value = finiteNumber(source[key]);
    if (value != null) features[key] = clamp(value);
  }
  return Object.keys(features).length === FEATURE_KEYS.length ? features : null;
}

function labelTarget(label) {
  switch (label) {
    case 'useful':
      return 0.75;
    case 'requested':
      return 0.7;
    case 'accepted':
      return 0.9;
    case 'completed':
      return 1;
    case 'not_useful':
      return 0;
    default:
      return null;
  }
}

function trainingRows(outcomes, feedback) {
  const byOutcome = new Map((outcomes ?? []).filter((row) => row?.id).map((row) => [row.id, row]));
  return (feedback ?? [])
    .map((row) => {
      const outcome = byOutcome.get(row.outcome_id);
      const features = featuresFromOutcome(outcome);
      const target = labelTarget(row.label);
      return features && target != null ? { features, target } : null;
    })
    .filter(Boolean)
    .slice(-2000);
}

export function trainLearningModel(outcomes = [], feedback = []) {
  const rows = trainingRows(outcomes, feedback);
  const model = coldStartLearningModel();
  model.sampleCount = rows.length;
  if (rows.length < MIN_TRAINING_EXAMPLES) return model;

  let bias = model.bias;
  const weights = { ...model.weights };
  const learningRate = 0.035;
  const regularization = 0.025;

  for (let step = 0; step < 240; step += 1) {
    let biasGradient = 0;
    const gradients = Object.fromEntries(FEATURE_KEYS.map((key) => [key, 0]));

    for (const row of rows) {
      const probability = scoreLearningModel(row.features, { bias, weights });
      const error = probability - row.target;
      biasGradient += error;
      for (const key of FEATURE_KEYS) {
        gradients[key] += error * (row.features[key] ?? 0.5);
      }
    }

    const scale = 1 / rows.length;
    bias -= learningRate * biasGradient * scale;
    for (const key of FEATURE_KEYS) {
      const gradient = gradients[key] * scale + regularization * weights[key];
      weights[key] = Math.max(-4, Math.min(4, weights[key] - learningRate * gradient));
    }
  }

  model.bias = Math.max(-6, Math.min(2, bias));
  model.weights = weights;
  model.trained = true;
  model.trainingStatus = 'trained';
  return model;
}

export function adaptiveBlendWeight(model = coldStartLearningModel()) {
  if (!model.trained || model.sampleCount < MIN_TRAINING_EXAMPLES) return 0;
  return Math.min(0.35, 0.12 + model.sampleCount / 400);
}

export function modelInfo(model = coldStartLearningModel()) {
  return {
    version: model.version ?? LEARNING_MODEL_VERSION,
    sampleCount: model.sampleCount ?? 0,
    trained: model.trained === true,
    trainingStatus: model.trainingStatus ?? 'cold_start',
    blendWeight: adaptiveBlendWeight(model),
  };
}

export function aggregateReliabilitySignals(events = []) {
  const signals = new Map();
  for (const event of events) {
    if (!event?.user_id) continue;
    const current = signals.get(event.user_id) ?? {
      completedRides: 0,
      onTimeRides: 0,
      lateCancellations: 0,
      confirmedNoShows: 0,
    };
    const confidence = clamp(finiteNumber(event.confidence) ?? 1);
    if (event.verified === false) continue;
    if (event.event_type === 'completed') current.completedRides += confidence;
    if (event.event_type === 'on_time') current.onTimeRides += confidence;
    if (event.event_type === 'late_cancel') current.lateCancellations += confidence;
    if (event.event_type === 'confirmed_no_show') current.confirmedNoShows += confidence;
    signals.set(event.user_id, current);
  }
  return signals;
}

export { FEATURE_KEYS };
