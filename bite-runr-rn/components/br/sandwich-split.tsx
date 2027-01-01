import { memo } from "react";
import Svg, { G, Path } from "react-native-svg";
import { BR } from "@/lib/br-theme";

// Highlight the payer's slice. Large groups use fine cut marks instead of
// drawing the fillings and seeds individually on dozens of tiny pieces.
export const SandwichSplit = memo(function SandwichSplit({
  people,
  compact,
}: {
  people: number;
  compact: boolean;
}) {
  const step = 268 / people;
  const width = step - 5;
  return (
    <Svg
      width="100%"
      height={compact ? 44 : 68}
      viewBox="0 0 280 72"
      accessible={false}
      pointerEvents="none"
      stroke={BR.ink}
      strokeWidth={2.1}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {people > 10 ? (
        <G transform="translate(6 8)">
          <Path
            d="M0 25Q0 0 20 0H248Q268 0 268 25V41Q268 52 254 52H14Q0 52 0 41Z"
            fill="#FFDE9E"
          />
          <Path d="M0 26H268V38H0Z" fill="#B8C460" />
          <Path d={`M0 25Q0 0 ${step} 0V52Q0 52 0 41Z`} fill={BR.orange} />
          <Path
            d={Array.from(
              { length: people - 1 },
              (_, i) => `M${(i + 1) * step} 2v48`,
            ).join("")}
            strokeWidth={1.5}
          />
        </G>
      ) : (
        Array.from({ length: people }, (_, i) => {
          const x = 5 + i * step;
          const left = i === 0 ? Math.min(24, width) : 1;
          const right = i === people - 1 ? Math.min(24, width) : 1;
          const bun = i === 0 ? BR.orange : "#FFDE9E";
          return (
            <G key={x} x={x} y={i === 0 ? 4 : 9}>
              <Path
                d={`M0 36h${width}v4q0 12 -${right * 0.55} 12H${left * 0.55}Q0 52 0 39Z`}
                fill={bun}
              />
              <Path
                d={`M0 27h${width}v10${`q${-width / 8} 6 -${width / 4} 0`.repeat(4)}Z`}
                fill="#B8C460"
              />
              <Path
                d={`M0 25h${width}v8l-${width * 0.3} -3 -${width * 0.3} 5L0 31Z`}
                fill="#FFBF27"
              />
              <Path
                d={`M0 24Q0 0 ${left} 0H${width - right}Q${width} 0 ${width} 24Z`}
                fill={bun}
              />
              <Path
                d={`M${width * 0.28} 15l4-3m${width * 0.18} -2 4 2`}
                stroke={i === 0 ? BR.paper : "#B67436"}
                strokeWidth={2.6}
              />
            </G>
          );
        })
      )}
    </Svg>
  );
});
