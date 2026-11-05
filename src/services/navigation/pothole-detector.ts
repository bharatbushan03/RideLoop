const ROAD_TOP = 0.42;
const ROAD_BOTTOM = 0.92;
const ROAD_LEFT = 0.14;
const ROAD_RIGHT = 0.86;
const MIN_MEDIAN = 28;
const MIN_AREA = 8;
const MAX_AREA_RATIO = 0.22;
const MIN_CONTRAST = 18;
const MIN_CONFIDENCE = 0.55;

export type PotholeHit = {
  /** Left edge of the patch, 0–1 across the camera frame. */
  x: number;
  /** Top edge of the patch, 0–1 down the camera frame. */
  y: number;
  width: number;
  height: number;
  confidence: number;
};

type Patch = {
  area: number;
  sum: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  touchesBorder: boolean;
  id: number;
};

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function lumaValue(luma: Uint8Array, index: number): number {
  return luma[index] ?? 0;
}

/**
 * Finds a dark, compact patch in the lower part of a forward-facing road frame.
 * The grid is the full camera image, one brightness value per cell.
 */
export function detectPotholesInLuma(luma: Uint8Array, width: number, height: number): PotholeHit[] {
  if (width < 16 || height < 16 || luma.length < width * height) return [];

  const x0 = Math.floor(width * ROAD_LEFT);
  const x1 = Math.floor(width * ROAD_RIGHT);
  const y0 = Math.floor(height * ROAD_TOP);
  const y1 = Math.floor(height * ROAD_BOTTOM);
  const cols = x1 - x0;
  const rows = y1 - y0;
  if (cols < 8 || rows < 8) return [];

  const road = new Uint8Array(cols * rows);
  const histogram = new Uint16Array(256);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const value = lumaValue(luma, (y + y0) * width + (x + x0));
      road[y * cols + x] = value;
      const bucket = histogram[value] ?? 0;
      histogram[value] = bucket + 1;
    }
  }

  const midpoint = Math.floor(road.length / 2);
  let seen = 0;
  let median = 0;
  for (let value = 0; value < 256; value += 1) {
    seen += histogram[value] ?? 0;
    if (seen >= midpoint) {
      median = value;
      break;
    }
  }
  if (median < MIN_MEDIAN) return [];

  const threshold = Math.min(median - 26, median * 0.64);
  if (threshold < 8) return [];

  const dark = new Uint8Array(road.length);
  for (let index = 0; index < road.length; index += 1) {
    if (lumaValue(road, index) <= threshold) dark[index] = 1;
  }

  const component = new Int16Array(road.length);
  const patches: Patch[] = [];
  const stack: number[] = [];
  let nextId = 1;

  for (let start = 0; start < dark.length; start += 1) {
    if (dark[start] !== 1 || component[start] !== 0) continue;
    const id = nextId;
    nextId += 1;
    const patch: Patch = {
      area: 0,
      sum: 0,
      minX: cols,
      maxX: 0,
      minY: rows,
      maxY: 0,
      touchesBorder: false,
      id,
    };
    stack.push(start);
    component[start] = id;

    while (stack.length > 0) {
      const index = stack.pop();
      if (index === undefined) break;
      const x = index % cols;
      const y = Math.floor(index / cols);
      patch.area += 1;
      patch.sum += lumaValue(road, index);
      if (x < patch.minX) patch.minX = x;
      if (x > patch.maxX) patch.maxX = x;
      if (y < patch.minY) patch.minY = y;
      if (y > patch.maxY) patch.maxY = y;
      if (x === 0 || y === 0 || x === cols - 1 || y === rows - 1) patch.touchesBorder = true;

      const neighbors = [index - 1, index + 1, index - cols, index + cols];
      for (const next of neighbors) {
        if (next < 0 || next >= dark.length) continue;
        if ((next === index - 1 && x === 0) || (next === index + 1 && x === cols - 1)) continue;
        if (dark[next] !== 1 || component[next] !== 0) continue;
        component[next] = id;
        stack.push(next);
      }
    }

    patches.push(patch);
  }

  const hits: PotholeHit[] = [];
  const maxArea = Math.floor(road.length * MAX_AREA_RATIO);

  for (const patch of patches) {
    if (patch.touchesBorder || patch.area < MIN_AREA || patch.area > maxArea) continue;
    const boxWidth = patch.maxX - patch.minX + 1;
    const boxHeight = patch.maxY - patch.minY + 1;
    const aspect = boxWidth / boxHeight;
    if (aspect < 0.3 || aspect > 3.2) continue;
    const fill = patch.area / (boxWidth * boxHeight);
    if (fill < 0.38) continue;

    let ringSum = 0;
    let ringCount = 0;
    const ringMinX = Math.max(0, patch.minX - 1);
    const ringMaxX = Math.min(cols - 1, patch.maxX + 1);
    const ringMinY = Math.max(0, patch.minY - 1);
    const ringMaxY = Math.min(rows - 1, patch.maxY + 1);
    for (let y = ringMinY; y <= ringMaxY; y += 1) {
      for (let x = ringMinX; x <= ringMaxX; x += 1) {
        const index = y * cols + x;
        if (component[index] === patch.id) continue;
        ringSum += lumaValue(road, index);
        ringCount += 1;
      }
    }
    if (ringCount < 4) continue;
    const contrast = ringSum / ringCount - patch.sum / patch.area;
    if (contrast < MIN_CONTRAST) continue;
    const confidence = Math.min(1, (contrast / 72) * fill);
    if (confidence < MIN_CONFIDENCE) continue;

    const padX = boxWidth * 0.22;
    const padY = boxHeight * 0.22;
    const left = clamp01((x0 + patch.minX - padX) / width);
    const top = clamp01((y0 + patch.minY - padY) / height);
    const right = clamp01((x0 + patch.maxX + 1 + padX) / width);
    const bottom = clamp01((y0 + patch.maxY + 1 + padY) / height);
    hits.push({
      x: left,
      y: top,
      width: Math.max(0.02, right - left),
      height: Math.max(0.02, bottom - top),
      confidence,
    });
  }

  hits.sort((left, right) => right.confidence - left.confidence);
  return hits.slice(0, 2);
}

/** Samples a camera frame down to a coarse brightness grid, then looks for a pothole. */
export function detectPotholesFromRgba(
  rgba: Uint8Array,
  sourceWidth: number,
  sourceHeight: number,
): PotholeHit[] {
  if (sourceWidth < 16 || sourceHeight < 16) return [];
  const gridWidth = 40;
  const gridHeight = 72;
  const luma = new Uint8Array(gridWidth * gridHeight);
  for (let y = 0; y < gridHeight; y += 1) {
    const sourceY = Math.min(sourceHeight - 1, Math.floor(((y + 0.5) * sourceHeight) / gridHeight));
    for (let x = 0; x < gridWidth; x += 1) {
      const sourceX = Math.min(sourceWidth - 1, Math.floor(((x + 0.5) * sourceWidth) / gridWidth));
      const offset = (sourceY * sourceWidth + sourceX) * 4;
      const red = rgba[offset] ?? 0;
      const green = rgba[offset + 1] ?? 0;
      const blue = rgba[offset + 2] ?? 0;
      luma[y * gridWidth + x] = Math.trunc(red * 0.299 + green * 0.587 + blue * 0.114);
    }
  }
  return detectPotholesInLuma(luma, gridWidth, gridHeight);
}
