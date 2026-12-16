import { memo, type CSSProperties, type HTMLAttributes } from "react";
import { CODES, type Matrix } from "@/sprites/palette";

export interface PixelSpriteProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  matrix: Matrix;
  /** Size of one sprite pixel in logical scene pixels. */
  px?: number;
  /** Extra or replacement colour codes, e.g. { h: "#5B3A78" }. */
  colors?: Record<string, string>;
  x?: number;
  y?: number;
  /** Extra data attribute used by animations: data-a */
  anim?: string;
}

interface Run {
  x: number;
  y: number;
  w: number;
  fill: string;
}

function toRuns(matrix: Matrix, colors?: Record<string, string>): Run[] {
  const runs: Run[] = [];
  matrix.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const code = row[x];
      const fill = code === "." ? null : (colors?.[code] ?? CODES[code]);
      let w = 1;
      while (x + w < row.length && row[x + w] === code) w++;
      if (fill) runs.push({ x, y, w, fill });
      x += w;
    }
  });
  return runs;
}

/** Renders a pixel matrix as a crisp SVG. Rows are merged into runs to keep the DOM small. */
export const PixelSprite = memo(function PixelSprite({
  matrix,
  px = 1,
  colors,
  x = 0,
  y = 0,
  anim,
  style,
  className,
  ...rest
}: PixelSpriteProps) {
  const w = matrix[0]?.length ?? 0;
  const h = matrix.length;
  const runs = toRuns(matrix, colors);
  const s: CSSProperties = {
    position: "absolute",
    left: x,
    top: y,
    width: w * px,
    height: h * px,
    ...style,
  };
  return (
    <div className={className} style={s} data-a={anim} aria-hidden="true" {...rest}>
      <svg
        width={w * px}
        height={h * px}
        viewBox={`0 0 ${w} ${h}`}
        shapeRendering="crispEdges"
        style={{ display: "block", overflow: "visible" }}
      >
        {runs.map((r, i) => (
          <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
        ))}
      </svg>
    </div>
  );
});
