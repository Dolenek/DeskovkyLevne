import { useId, useRef, useState, type ReactElement } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatPrice } from "../utils/numberFormat";
import { PriceChartTooltip } from "./product-chart/PriceChartTooltip";
import type { CurrencyAxis, PriceChartDatum, ProductChartProps } from "./product-chart/types";

export type { PriceChartRange } from "./product-chart/types";

interface EndpointDotProps {
  cx?: number;
  cy?: number;
  payload?: PriceChartDatum;
}

const renderEndpointDot = (
  props: EndpointDotProps,
  dataKey: string,
  color: string,
): ReactElement<SVGElement> | null => {
  if (!props.payload?.[`${dataKey}IsLatest`] || props.cx === undefined || props.cy === undefined) {
    return null;
  }

  return <circle cx={props.cx} cy={props.cy} r={4.5} fill="#ffffff" stroke={color} strokeWidth={3} />;
};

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
        dot={(props) => renderEndpointDot(props, line.id, line.color)}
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
