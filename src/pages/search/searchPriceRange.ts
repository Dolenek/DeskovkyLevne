export interface NormalizedPriceRange {
  min: number | null;
  max: number | null;
}

const parseNonNegativePrice = (value: string): number | null => {
  if (!value.trim()) {
    return null;
  }
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) {
    return null;
  }
  return Math.max(0, numericValue);
};

export const buildNormalizedPriceRange = (
  minValue: string,
  maxValue: string
): NormalizedPriceRange => {
  const parsedMin = parseNonNegativePrice(minValue);
  const parsedMax = parseNonNegativePrice(maxValue);
  if (parsedMin !== null && parsedMax !== null && parsedMin > parsedMax) {
    return { min: parsedMax, max: parsedMin };
  }
  return { min: parsedMin, max: parsedMax };
};

export const toPriceFilterStrings = (range: NormalizedPriceRange) => ({
  min: range.min === null ? "" : String(range.min),
  max: range.max === null ? "" : String(range.max),
});

// Reserve 80% of a wide slider for the first 5,000 Kč without excluding expensive games.
export const priceScale = (min: number, max: number) => {
  const split = min + 5000;
  const end = Math.min(max, split + 1250);
  const ratio = max > end ? (max - split) / (end - split) : 1;
  const position = (price: number) =>
    price <= split ? price : Math.round(split + (price - split) / ratio);
  const price = (position: number) =>
    position <= split ? position : Math.round(split + (position - split) * ratio);
  const percent = (value: number) => 100 * (position(value) - min) / (end - min);
  return { end, position, price, percent };
};
