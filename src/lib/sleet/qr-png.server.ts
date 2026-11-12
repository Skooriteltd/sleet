import QRCode from "qrcode";
import type { Design } from "./model";

export async function renderQrPng(text: string, design: Design): Promise<Uint8Array> {
  const buf = await QRCode.toBuffer(text || "sleet", {
    type: "png",
    errorCorrectionLevel: design.ecc,
    margin: design.margin,
    color: { dark: design.fg, light: design.bg },
    width: 1024,
  });
  return new Uint8Array(buf);
}
