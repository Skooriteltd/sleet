type Shape =
  | { kind: "rect"; x: number; y: number; w: number; h: number; fill: string; stroke: string; sw: number }
  | { kind: "circle"; cx: number; cy: number; r: number; fill: string }
  | { kind: "poly"; points: [number, number][]; fill: string };

function attr(source: string, name: string): string {
  const match = source.match(new RegExp(`\\b${name}="([^"]*)"`));
  return match?.[1] ?? "";
}

function num(value: string): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function rgb(fill: string): string {
  const hex = fill.trim().replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return "0 0 0";
  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  return `${r.toFixed(4)} ${g.toFixed(4)} ${b.toFixed(4)}`;
}

export function svgShapes(svg: string): Shape[] {
  const shapes: Shape[] = [];
  const tags = svg.matchAll(/<(rect|circle|polygon)\b([^>]*?)\/?>/g);
  for (const tag of tags) {
    const body = tag[2] ?? "";
    if (tag[1] === "rect") {
      if (attr(body, "width") === "100%") continue;
      shapes.push({
        kind: "rect",
        x: num(attr(body, "x")),
        y: num(attr(body, "y")),
        w: num(attr(body, "width")),
        h: num(attr(body, "height")),
        fill: attr(body, "fill"),
        stroke: attr(body, "stroke"),
        sw: num(attr(body, "stroke-width")),
      });
    } else if (tag[1] === "circle") {
      shapes.push({
        kind: "circle",
        cx: num(attr(body, "cx")),
        cy: num(attr(body, "cy")),
        r: num(attr(body, "r")),
        fill: attr(body, "fill"),
      });
    } else {
      const points = attr(body, "points")
        .trim()
        .split(/\s+/)
        .map((pair) => pair.split(",").map(Number) as [number, number])
        .filter((pair) => pair.length === 2 && pair.every((n) => Number.isFinite(n)));
      if (points.length >= 3) shapes.push({ kind: "poly", points, fill: attr(body, "fill") });
    }
  }
  return shapes;
}

function paint(shape: Shape): string {
  if (shape.kind === "circle") {
    return `${rgb(shape.fill)} rg\n${shape.cx} ${shape.cy} ${shape.r} 0 360 arc\nf`;
  }
  if (shape.kind === "poly") {
    const [first, ...rest] = shape.points;
    const lines = rest.map((point) => `${point[0]} ${point[1]} l`).join("\n");
    return `${rgb(shape.fill)} rg\n${first[0]} ${first[1]} m\n${lines}\nh\nf`;
  }
  if (shape.fill === "none" && shape.stroke) {
    return `${rgb(shape.stroke)} RG\n${shape.sw || 1} w\n${shape.x} ${shape.y} ${shape.w} ${shape.h} re\nS`;
  }
  return `${rgb(shape.fill)} rg\n${shape.x} ${shape.y} ${shape.w} ${shape.h} re\nf`;
}

export function pdfPathCount(pdf: string): number {
  return pdf.split("\n").filter((line) => line === "f" || line === "S").length;
}

export function renderQrPdf(svg: string): Uint8Array {
  const box = svg.match(/viewBox="0 0 ([0-9.]+) ([0-9.]+)"/);
  const width = Number(box?.[1] ?? 300);
  const height = Number(box?.[2] ?? 300);
  const body = [`q`, `1 0 0 -1 0 ${height} cm`, ...svgShapes(svg).map(paint), `Q`].join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Contents 4 0 R >>`,
    `<< /Length ${body.length} >>\nstream\n${body}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (const offset of offsets.slice(1)) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(pdf);
}
