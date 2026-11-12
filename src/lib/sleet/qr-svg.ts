import QRCode from "qrcode";
import type { Design, EyeStyle, ModuleStyle } from "./model";

type Matrix = { modules: { size: number; get: (row: number, col: number) => boolean } };

const createCode = (QRCode as unknown as {
  create: (text: string, options: { errorCorrectionLevel: Design["ecc"] }) => Matrix;
}).create;

function safeLogo(logo: string): string {
  if (logo.length > 120_000 || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(logo)) return "";
  return logo;
}

function moduleMark(style: ModuleStyle, x: number, y: number, cell: number, fill: string): string {
  if (style === "dot") {
    const r = cell * 0.36;
    return `<circle cx="${x + cell / 2}" cy="${y + cell / 2}" r="${r}" fill="${fill}"/>`;
  }
  if (style === "diamond") {
    const cx = x + cell / 2;
    const cy = y + cell / 2;
    const r = cell * 0.46;
    return `<polygon points="${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}" fill="${fill}"/>`;
  }
  if (style === "rounded") {
    const inset = cell * 0.12;
    return `<rect x="${x + inset}" y="${y + inset}" width="${cell - inset * 2}" height="${cell - inset * 2}" rx="${cell * 0.32}" fill="${fill}"/>`;
  }
  return `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" fill="${fill}"/>`;
}

function eyeMark(style: EyeStyle, x: number, y: number, cell: number, fg: string, bg: string): string {
  const outer = cell * 7;
  if (style === "circle") {
    const cx = x + outer / 2;
    const cy = y + outer / 2;
    return [
      `<circle cx="${cx}" cy="${cy}" r="${outer / 2}" fill="${fg}"/>`,
      `<circle cx="${cx}" cy="${cy}" r="${(cell * 5) / 2}" fill="${bg}"/>`,
      `<circle cx="${cx}" cy="${cy}" r="${(cell * 3) / 2}" fill="${fg}"/>`,
    ].join("");
  }
  const rx = style === "rounded" ? cell * 1.3 : 0;
  const rxMid = style === "rounded" ? cell * 0.9 : 0;
  const rxIn = style === "rounded" ? cell * 0.5 : 0;
  return [
    `<rect x="${x}" y="${y}" width="${outer}" height="${outer}" rx="${rx}" fill="${fg}"/>`,
    `<rect x="${x + cell}" y="${y + cell}" width="${cell * 5}" height="${cell * 5}" rx="${rxMid}" fill="${bg}"/>`,
    `<rect x="${x + cell * 2}" y="${y + cell * 2}" width="${cell * 3}" height="${cell * 3}" rx="${rxIn}" fill="${fg}"/>`,
  ].join("");
}

function inFinder(row: number, col: number, size: number): boolean {
  const block = (br: number, bc: number) => row >= br && row < br + 7 && col >= bc && col < bc + 7;
  return block(0, 0) || block(0, size - 7) || block(size - 7, 0);
}

function xml(value: string): string {
  const amp = String.fromCharCode(38);
  return value
    .replaceAll(amp, `${amp}amp;`)
    .replaceAll("<", `${amp}lt;`)
    .replaceAll(">", `${amp}gt;`)
    .replaceAll('"', `${amp}quot;`);
}

export async function renderQrSvg(text: string, design: Design): Promise<string> {
  const logo = safeLogo(design.logo);
  const ecc = logo ? "H" : design.ecc;
  const qr = createCode(text || "sleet", { errorCorrectionLevel: ecc });
  const n = qr.modules.size;
  const margin = design.margin;
  const cell = 10;
  const quiet = (n + margin * 2) * cell;
  const plate = design.frame === "plate" ? cell * 2 : 0;
  const banner = design.frame === "banner" ? cell * 6 : 0;
  const width = quiet + plate * 2;
  const height = quiet + plate * 2 + banner;
  const origin = plate;
  const marks: string[] = [];
  for (let row = 0; row < n; row += 1) {
    for (let col = 0; col < n; col += 1) {
      if (!qr.modules.get(row, col) || inFinder(row, col, n)) continue;
      const x = origin + (col + margin) * cell;
      const y = origin + (row + margin) * cell;
      marks.push(moduleMark(design.modules, x, y, cell, design.fg));
    }
  }
  const eye = design.eye || design.fg;
  const eyes = [
    eyeMark(design.eyes, origin + margin * cell, origin + margin * cell, cell, eye, design.bg),
    eyeMark(design.eyes, origin + (n - 7 + margin) * cell, origin + margin * cell, cell, eye, design.bg),
    eyeMark(design.eyes, origin + margin * cell, origin + (n - 7 + margin) * cell, cell, eye, design.bg),
  ];
  let badge = "";
  if (logo) {
    const box = quiet * 0.22;
    const pad = cell;
    const x = origin + (quiet - box) / 2;
    const y = origin + (quiet - box) / 2;
    const radius = design.logoShape === "circle" ? box / 2 : cell;
    const clip = design.logoShape === "circle" ? ` clip-path="circle(${box / 2}px at ${x + box / 2}px ${y + box / 2}px)"` : "";
    badge = `<rect x="${x - pad}" y="${y - pad}" width="${box + pad * 2}" height="${box + pad * 2}" rx="${radius + pad}" fill="${design.bg}"/><image href="${logo}" x="${x}" y="${y}" width="${box}" height="${box}"${clip} preserveAspectRatio="xMidYMid slice"/>`;
  }
  const plateMark =
    design.frame === "plate"
      ? `<rect x="${cell * 0.4}" y="${cell * 0.4}" width="${width - cell * 0.8}" height="${height - cell * 0.8}" rx="${cell * 1.6}" fill="none" stroke="${design.fg}" stroke-width="${cell * 0.35}"/>`
      : "";
  const caption =
    design.frame === "banner"
      ? `<rect x="0" y="${quiet + plate}" width="${width}" height="${banner}" fill="${design.fg}"/><text x="${width / 2}" y="${quiet + plate + banner * 0.66}" text-anchor="middle" fill="${design.bg}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="${cell * 2.2}" letter-spacing="2">${xml(design.label || "SCAN")}</text>`
      : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img"><rect width="100%" height="100%" fill="${design.bg}"/>${marks.join("")}${eyes.join("")}${badge}${plateMark}${caption}</svg>`;
}
