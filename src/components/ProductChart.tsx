import { useId, useRef, useState, type ComponentProps } from "react";
import {
  CartesianGrid, Curve, DefaultZIndexes, Line, LineChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis, ZIndexLayer,
} from "recharts";
import { formatPrice } from "../utils/numberFormat";
import { PriceChartTooltip } from "./product-chart/PriceChartTooltip";
import type { CurrencyAxis, ProductChartProps } from "./product-chart/types";

const endpointStyle = { r: 4.5, fill: "#ffffff", strokeWidth: 3 };

// A seller's last price can precede the end of the shared timeline.
const renderEndpoint = ({ points = [], stroke }: ComponentProps<typeof Curve>) => {
  for (let index = points.length - 1; index >= 0; index--) {
    const { x, y } = points[index];
    if (x != null && y != null) {
      return (
        <ZIndexLayer zIndex={DefaultZIndexes.scatter}>
          <circle cx={x} cy={y} stroke={stroke} {...endpointStyle} />
        </ZIndexLayer>
      );
    }
  }
  return null;
};

// Recharts skips the curve for a single day, so only that case needs Line's dots.
const renderPriceLine = (props: ComponentProps<typeof Curve>) => (
  <>
    <Curve {...props} />
    {renderEndpoint(props)}
  </>
);

type PanelProps = ProductChartProps & { axes: CurrencyAxis[]; syncId?: string };

const renderLines = ({ axes, model }: PanelProps) =>
  axes.flatMap((axis) => axis.lines.map((line) => {
    const isBest = line.currentCurrency && model.legendItems.some((item) => item.id === line.sellerId && item.isBest);
    return (
      <Line
        key={line.id}
        yAxisId={axis.currency}
        type="monotone"
        dataKey={line.id}
        stroke={line.color}
        strokeWidth={isBest ? 3.5 : 2.5}
        shape={renderPriceLine}
        dot={model.data.length === 1 && endpointStyle}
        activeDot={{ r: 5 }}
        connectNulls
        isAnimationActive={false}
      />
    );
  }));

const renderAxes = ({ axes, locale }: PanelProps) =>
  axes.map(({ currency, domain }, index) => (
    <YAxis
      key={currency}
      yAxisId={currency}
      orientation={index === 0 ? "left" : "right"}
      domain={domain}
      stroke="#60708c"
      tick={{ fill: "#60708c", fontSize: 12 }}
      tickLine={false}
      width={66}
      tickFormatter={(value) => formatPrice(Number(value), currency, locale)}
    />
  ));

const ChartPanel = (props: PanelProps) => {
  const { model, locale, priceLabel, dateLabel, syncId } = props;
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  return (
    <div ref={chartContainerRef} className="h-[320px] w-full min-w-0"
      onPointerEnter={() => setHovered(true)} onPointerLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)} onBlur={() => setHovered(false)}>
      <ResponsiveContainer width="100%" height={320}>
        <LineChart data={model.data} syncId={syncId} margin={{ top: 14, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="#e7edf5" vertical={false} yAxisId={props.axes[0].currency} />
          <XAxis
            dataKey="date" minTickGap={30} interval="preserveStartEnd"
            tickFormatter={(value: string) => value.replace(/(?:[. ]+|\/)\d{4}$/, "")}
            stroke="#60708c" tick={{ fill: "#60708c", fontSize: 12 }} tickLine={false}
          />
          {renderAxes(props)}
          <Tooltip
            allowEscapeViewBox={{ x: true, y: true }}
            wrapperStyle={{ pointerEvents: "none", zIndex: 100 }}
            content={syncId && !hovered ? () => null : (
              <PriceChartTooltip chartContainerRef={chartContainerRef} locale={locale}
                sellerLabels={model.sellerLabels} currencyBySeller={model.currencyBySeller}
                priceLabel={priceLabel} dateLabel={dateLabel} />
            )}
          />
          {renderLines(props)}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};

export const ProductChart = (props: ProductChartProps) => {
  const syncId = useId();
  const { axes } = props.model;
  if (!axes.length) return null;
  if (axes.length <= 2) return <ChartPanel {...props} axes={axes} />;
  return (
    <div className="grid min-w-0 gap-4">
      {axes.map((axis) => (
        <ChartPanel key={axis.currency} {...props} axes={[axis]} syncId={syncId} />
      ))}
    </div>
  );
};
