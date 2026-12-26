/**
 * Pure TypeScript pixel preprocessing for QR recovery.
 * Every function takes and returns RGBA buffers, so it runs the same in the
 * browser, in a worker, and in Node tests. Nothing here touches the DOM.
 */

export type Pixels = { data: Uint8ClampedArray; width: number; height: number };

/** Luminance plane, compositing any transparency over white. */
export function toGray(image: Pixels): Float32Array {
  const { data, width, height } = image;
  const gray = new Float32Array(width * height);
  for (let i = 0, p = 0; p < gray.length; i += 4, p += 1) {
    const a = data[i + 3] / 255;
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    gray[p] = lum * a + 255 * (1 - a);
  }
  return gray;
}

export function grayToPixels(gray: ArrayLike<number>, width: number, height: number): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let p = 0, i = 0; p < width * height; p += 1, i += 4) {
    const v = gray[p];
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = 255;
  }
  return { data, width, height };
}

/** Stretch the 1st–99th luminance percentiles to the full 0–255 range. */
export function contrastStretch(gray: Float32Array): Float32Array {
  const hist = new Uint32Array(256);
  for (let i = 0; i < gray.length; i += 1)
    hist[Math.max(0, Math.min(255, Math.round(gray[i])))] += 1;
  const lowCut = gray.length * 0.01;
  const highCut = gray.length * 0.99;
  let acc = 0;
  let lo = 0;
  let hi = 255;
  for (let v = 0; v < 256; v += 1) {
    acc += hist[v];
    if (acc >= lowCut) {
      lo = v;
      break;
    }
  }
  acc = 0;
  for (let v = 0; v < 256; v += 1) {
    acc += hist[v];
    if (acc >= highCut) {
      hi = v;
      break;
    }
  }
  if (hi - lo < 8) return gray.slice();
  const scale = 255 / (hi - lo);
  const out = new Float32Array(gray.length);
  for (let i = 0; i < gray.length; i += 1) out[i] = (gray[i] - lo) * scale;
  return out;
}

/** Separable box blur with edge clamping. */
export function boxBlur(
  gray: Float32Array,
  width: number,
  height: number,
  radius: number,
): Float32Array {
  if (radius < 1) return gray.slice();
  const tmp = new Float32Array(gray.length);
  const out = new Float32Array(gray.length);
  const norm = 1 / (radius * 2 + 1);
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    let sum = 0;
    for (let k = -radius; k <= radius; k += 1)
      sum += gray[row + Math.max(0, Math.min(width - 1, k))];
    for (let x = 0; x < width; x += 1) {
      tmp[row + x] = sum * norm;
      const add = gray[row + Math.min(width - 1, x + radius + 1)];
      const sub = gray[row + Math.max(0, x - radius)];
      sum += add - sub;
    }
  }
  for (let x = 0; x < width; x += 1) {
    let sum = 0;
    for (let k = -radius; k <= radius; k += 1)
      sum += tmp[Math.max(0, Math.min(height - 1, k)) * width + x];
    for (let y = 0; y < height; y += 1) {
      out[y * width + x] = sum * norm;
      const add = tmp[Math.min(height - 1, y + radius + 1) * width + x];
      const sub = tmp[Math.max(0, y - radius) * width + x];
      sum += add - sub;
    }
  }
  return out;
}

/** Unsharp mask: gray + amount * (gray - blurred). Restores edges softened by focus blur. */
export function unsharp(
  gray: Float32Array,
  width: number,
  height: number,
  amount: number,
  radius = 2,
): Float32Array {
  const blurred = boxBlur(gray, width, height, radius);
  const out = new Float32Array(gray.length);
  for (let i = 0; i < gray.length; i += 1) out[i] = gray[i] + amount * (gray[i] - blurred[i]);
  return out;
}

/** Global Otsu threshold, returned as black/white pixels. */
export function otsu(gray: Float32Array, width: number, height: number): Pixels {
  const hist = new Float64Array(256);
  for (let i = 0; i < gray.length; i += 1)
    hist[Math.max(0, Math.min(255, Math.round(gray[i])))] += 1;
  const total = gray.length;
  let sum = 0;
  for (let v = 0; v < 256; v += 1) sum += v * hist[v];
  let sumB = 0;
  let wB = 0;
  let best = -1;
  let threshold = 127;
  for (let v = 0; v < 256; v += 1) {
    wB += hist[v];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += v * hist[v];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) {
      best = between;
      threshold = v;
    }
  }
  const out = new Float32Array(gray.length);
  for (let i = 0; i < gray.length; i += 1) out[i] = gray[i] > threshold ? 255 : 0;
  return grayToPixels(out, width, height);
}

/**
 * Adaptive mean threshold over an integral image (Bradley-style).
 * A pixel is dark when it is darker than `ratio` of its local window mean,
 * which copes with shadows and uneven lighting.
 */
export function adaptiveThreshold(
  gray: Float32Array,
  width: number,
  height: number,
  windowRatio = 8,
  ratio = 0.88,
): Pixels {
  const stride = width + 1;
  const integral = new Float64Array(stride * (height + 1));
  for (let y = 0; y < height; y += 1) {
    let rowSum = 0;
    for (let x = 0; x < width; x += 1) {
      rowSum += gray[y * width + x];
      integral[(y + 1) * stride + x + 1] = integral[y * stride + x + 1] + rowSum;
    }
  }
  const half = Math.max(4, Math.floor(Math.min(width, height) / windowRatio / 2));
  const out = new Float32Array(gray.length);
  for (let y = 0; y < height; y += 1) {
    const y0 = Math.max(0, y - half);
    const y1 = Math.min(height - 1, y + half);
    for (let x = 0; x < width; x += 1) {
      const x0 = Math.max(0, x - half);
      const x1 = Math.min(width - 1, x + half);
      const count = (x1 - x0 + 1) * (y1 - y0 + 1);
      const sum =
        integral[(y1 + 1) * stride + x1 + 1] -
        integral[y0 * stride + x1 + 1] -
        integral[(y1 + 1) * stride + x0] +
        integral[y0 * stride + x0];
      out[y * width + x] = gray[y * width + x] * count < sum * ratio ? 0 : 255;
    }
  }
  return grayToPixels(out, width, height);
}

/** Area-average resize (good for shrinking noisy or blurred images). */
export function resizePixels(image: Pixels, targetWidth: number, targetHeight: number): Pixels {
  const { data, width, height } = image;
  const dw = Math.max(1, Math.round(targetWidth));
  const dh = Math.max(1, Math.round(targetHeight));
  if (dw === width && dh === height) return { data: new Uint8ClampedArray(data), width, height };
  const out = new Uint8ClampedArray(dw * dh * 4);
  const sx = width / dw;
  const sy = height / dh;
  if (sx >= 1 && sy >= 1) {
    for (let y = 0; y < dh; y += 1) {
      const y0 = Math.floor(y * sy);
      const y1 = Math.max(y0 + 1, Math.min(height, Math.floor((y + 1) * sy)));
      for (let x = 0; x < dw; x += 1) {
        const x0 = Math.floor(x * sx);
        const x1 = Math.max(x0 + 1, Math.min(width, Math.floor((x + 1) * sx)));
        let r = 0;
        let g = 0;
        let b = 0;
        let a = 0;
        let n = 0;
        for (let yy = y0; yy < y1; yy += 1) {
          for (let xx = x0; xx < x1; xx += 1) {
            const i = (yy * width + xx) * 4;
            r += data[i];
            g += data[i + 1];
            b += data[i + 2];
            a += data[i + 3];
            n += 1;
          }
        }
        const o = (y * dw + x) * 4;
        out[o] = r / n;
        out[o + 1] = g / n;
        out[o + 2] = b / n;
        out[o + 3] = a / n;
      }
    }
    return { data: out, width: dw, height: dh };
  }
  // Bilinear for enlarging small codes.
  for (let y = 0; y < dh; y += 1) {
    const fy = Math.min(height - 1, Math.max(0, (y + 0.5) * sy - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(height - 1, y0 + 1);
    const wy = fy - y0;
    for (let x = 0; x < dw; x += 1) {
      const fx = Math.min(width - 1, Math.max(0, (x + 0.5) * sx - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(width - 1, x0 + 1);
      const wx = fx - x0;
      const o = (y * dw + x) * 4;
      for (let c = 0; c < 4; c += 1) {
        const p00 = data[(y0 * width + x0) * 4 + c];
        const p10 = data[(y0 * width + x1) * 4 + c];
        const p01 = data[(y1 * width + x0) * 4 + c];
        const p11 = data[(y1 * width + x1) * 4 + c];
        out[o + c] = (p00 * (1 - wx) + p10 * wx) * (1 - wy) + (p01 * (1 - wx) + p11 * wx) * wy;
      }
    }
  }
  return { data: out, width: dw, height: dh };
}

export function scaleToEdge(image: Pixels, maxEdge: number): Pixels {
  const edge = Math.max(image.width, image.height);
  if (edge <= maxEdge) return image;
  const s = maxEdge / edge;
  return resizePixels(image, image.width * s, image.height * s);
}

export function cropPixels(image: Pixels, x: number, y: number, w: number, h: number): Pixels {
  const x0 = Math.max(0, Math.min(image.width - 1, Math.round(x)));
  const y0 = Math.max(0, Math.min(image.height - 1, Math.round(y)));
  const cw = Math.max(1, Math.min(image.width - x0, Math.round(w)));
  const ch = Math.max(1, Math.min(image.height - y0, Math.round(h)));
  const out = new Uint8ClampedArray(cw * ch * 4);
  for (let row = 0; row < ch; row += 1) {
    const src = ((y0 + row) * image.width + x0) * 4;
    out.set(image.data.subarray(src, src + cw * 4), row * cw * 4);
  }
  return { data: out, width: cw, height: ch };
}
