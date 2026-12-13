import { useTranslation } from "../../hooks/useTranslation";
import { formatPrice } from "../../utils/numberFormat";
import { priceScale } from "./searchPriceRange";

interface PriceRangeSliderProps {
  bounds: { min: number; max: number };
  values: { min: number | null; max: number | null };
  onSliderChange: (key: "min" | "max", value: number) => void;
}

const sliderSelection = ({ bounds, values, onSliderChange }: PriceRangeSliderProps) => {
  const scale = priceScale(bounds.min, bounds.max);
  const min = Math.max(bounds.min, Math.min(values.min ?? bounds.min, bounds.max));
  const max = Math.min(bounds.max, Math.max(values.max ?? bounds.max, min));
  const left = scale.percent(min);
  const right = 100 - scale.percent(max);
  const change = (key: "min" | "max", position: number) => {
    const price = scale.price(position);
    onSliderChange(key, key === "min" ? Math.min(price, max) : Math.max(price, min));
  };
  return { min, max, scale, change, left, right, midpoint: (left + 100 - right) / 200 };
};

export const PriceRangeSlider = (props: PriceRangeSliderProps) => {
  const { t, locale } = useTranslation();
  const { min, max, scale, change, left, right, midpoint } = sliderSelection(props);
  return (
    <div className="price-range-slider relative mt-3 h-8 w-full">
      <div className="price-track absolute top-1/2 h-1 -translate-y-1/2">
        <div className="absolute h-full bg-primary" style={{ left: `${left}%`, right: `${right}%` }} />
      </div>
      {(["min", "max"] as const).map(key => {
        const lower = key === "min";
        const price = lower ? min : max;
        // Each native range owns its side of the midpoint, even when both prices coincide.
        const cut = `calc((100% - var(--thumb)) * ${lower ? 1 - midpoint : midpoint})`;
        return (
          <input
            key={key}
            type="range"
            min={props.bounds.min}
            max={scale.end}
            aria-label={t(lower ? "priceFilterMin" : "priceFilterMax")}
            aria-valuetext={formatPrice(price, "CZK", locale)}
            step={1}
            value={scale.position(price)}
            onChange={event => change(key, event.target.valueAsNumber)}
            style={{ clipPath: lower ? `inset(0 ${cut} 0 0)` : `inset(0 0 0 ${cut})` }}
            className={lower ? "left-0" : "right-0"}
          />
        );
      })}
    </div>
  );
};
