import { useTranslation } from "../../hooks/useTranslation";
import { formatPrice } from "../../utils/numberFormat";
import { priceScale } from "./searchPriceRange";

interface PriceRangeSliderProps {
  bounds: { min: number; max: number };
  values: { min: number | null; max: number | null };
  onSliderChange: (key: "min" | "max", value: number) => void;
}

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(value, max));

export const PriceRangeSlider = ({ bounds, values, onSliderChange }: PriceRangeSliderProps) => {
  const minBound = Number.isFinite(bounds.min) ? bounds.min : 0;
  const maxBound = Number.isFinite(bounds.max) && bounds.max > minBound ? bounds.max : minBound + 100;
  const { t, locale } = useTranslation();
  const scale = priceScale(minBound, maxBound);
  const activeMin = clamp(values.min ?? minBound, minBound, Math.min(values.max ?? maxBound, maxBound));
  const activeMax = clamp(values.max ?? maxBound, activeMin, maxBound);
  const highlightStyle = {
    left: `${scale.percent(activeMin)}%`,
    right: `${100 - scale.percent(activeMax)}%`,
  };

  return (
    <div className="price-range-slider mt-3 w-full">
      <div className="relative h-8">
        <div className="absolute left-0 right-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-slate-200" />
        <div className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-primary" style={highlightStyle} />
        {(["min", "max"] as const).map((key, index) => (
          <input
            key={key}
            type="range"
            min={minBound}
            max={scale.end}
            aria-label={t(key === "min" ? "priceFilterMin" : "priceFilterMax")}
            aria-valuetext={formatPrice(key === "min" ? activeMin : activeMax, "CZK", locale)}
            step={1}
            value={scale.position(key === "min" ? activeMin : activeMax)}
            onChange={(event) => onSliderChange(key, scale.price(Number(event.target.value)))}
            className={`pointer-events-auto absolute left-0 top-1/2 h-0 w-full -translate-y-1/2 appearance-none bg-transparent focus:outline-hidden ${
              index === 0 ? "z-20" : "z-10"
            }`}
          />
        ))}
      </div>
    </div>
  );
};
