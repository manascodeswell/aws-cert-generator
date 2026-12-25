/*
 * Pure-JS ISO/IEC 18004 QR Code Generator (Zero Dependencies)
 * Supports Byte mode (UTF-8), Error Correction Level L, Versions 1–4 (up to 78 bytes).
 * Produces genuinely scannable QR matrices for offline/browser certificate verification.
 */
(function (global) {
  'use strict';

  // GF(256) with primitive polynomial 0x11d (285)
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGeneratorPoly(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsComputeRemainder(data, ecCount) {
    const gen = rsGeneratorPoly(ecCount);
    const res = new Uint8Array(ecCount);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ res[0];
      res.copyWithin(0, 1);
      res[ecCount - 1] = 0;
      if (factor !== 0) {
        for (let j = 0; j < ecCount; j++) {
          res[j] ^= gfMul(gen[j + 1], factor);
        }
      }
    }
    return res;
  }

  // Version specs for EC Level L (single EC block for all versions 1–4)
  const VERSIONS = [
    null,
    { version: 1, size: 21, dataCW: 19, ecCW: 7, maxBytes: 17, align: [] },
    { version: 2, size: 25, dataCW: 34, ecCW: 10, maxBytes: 32, align: [6, 18] },
    { version: 3, size: 29, dataCW: 55, ecCW: 15, maxBytes: 53, align: [6, 22] },
    { version: 4, size: 33, dataCW: 80, ecCW: 20, maxBytes: 78, align: [6, 26] },
    { version: 5, size: 37, dataCW: 108, ecCW: 26, maxBytes: 106, align: [6, 30] },
  ];

  function toUtf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return Array.from(new TextEncoder().encode(str));
    }
    const bytes = [];
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      if (c < 0x80) bytes.push(c);
      else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      else bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
    return bytes;
  }

  function buildDataCodewords(bytes, spec) {
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };

    // Byte mode (0100) + 8-bit character count (versions 1–9)
    pushBits(0b0100, 4);
    pushBits(bytes.length, 8);
    for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);

    // Terminator (up to 4 zeros)
    const totalDataBits = spec.dataCW * 8;
    const term = Math.min(4, totalDataBits - bits.length);
    pushBits(0, term);

    // Pad to byte boundary
    while (bits.length % 8 !== 0) bits.push(0);

    // Convert to bytes
    const cw = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      cw.push(b);
    }

    // Pad codewords alternating 0xEC, 0x11
    let padToggle = 0;
    while (cw.length < spec.dataCW) {
      cw.push(padToggle === 0 ? 0xec : 0x11);
      padToggle ^= 1;
    }
    return Uint8Array.from(cw);
  }

  function computeFormatBits(ecLevelBits, mask) {
    const data = (ecLevelBits << 3) | mask;
    let rem = data << 10;
    for (let i = 14; i >= 10; i--) {
      if ((rem >> i) & 1) rem ^= 0x537 << (i - 10);
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  function createEmptyMatrix(size) {
    const modules = Array.from({ length: size }, () => new Uint8Array(size));
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));
    return { modules, isFunc, size };
  }

  function setFunc(m, r, c, dark) {
    m.modules[r][c] = dark ? 1 : 0;
    m.isFunc[r][c] = 1;
  }

  function drawFinder(m, top, left) {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || c < 0 || r >= m.size || c >= m.size) continue;
        const inBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        setFunc(m, r, c, inOuter && (inBorder || inCenter));
      }
    }
  }

  function drawAlignment(m, cr, cc) {
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
        setFunc(m, cr + dr, cc + dc, dark);
      }
    }
  }

  function drawFunctionPatterns(m, spec) {
    const s = m.size;
    drawFinder(m, 0, 0);
    drawFinder(m, 0, s - 7);
    drawFinder(m, s - 7, 0);

    // Timing patterns
    for (let i = 8; i < s - 8; i++) {
      const dark = i % 2 === 0;
      setFunc(m, 6, i, dark);
      setFunc(m, i, 6, dark);
    }

    // Alignment patterns
    for (let i = 0; i < spec.align.length; i++) {
      for (let j = 0; j < spec.align.length; j++) {
        const r = spec.align[i];
        const c = spec.align[j];
        if (m.isFunc[r][c]) continue;
        drawAlignment(m, r, c);
      }
    }

    // Reserve format info cells
    for (let i = 0; i <= 8; i++) {
      if (i !== 6) {
        m.isFunc[8][i] = 1;
        m.isFunc[i][8] = 1;
      }
    }
    for (let i = 0; i < 8; i++) {
      m.isFunc[8][s - 1 - i] = 1;
      m.isFunc[s - 1 - i][8] = 1;
    }
    // Dark module
    setFunc(m, s - 8, 8, true);
  }

  function drawFormatInfo(m, mask) {
    // EC Level L = 0b01
    const bits = computeFormatBits(0b01, mask);
    const s = m.size;

    const copy1 = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
    ];
    for (let i = 0; i < 15; i++) {
      const dark = (bits >> (14 - i)) & 1;
      const [r, c] = copy1[i];
      m.modules[r][c] = dark;
    }

    // Copy 2: bottom-left (bits 14..8) and top-right (bits 7..0)
    for (let i = 0; i < 7; i++) {
      m.modules[s - 1 - i][8] = (bits >> (14 - i)) & 1;
    }
    for (let i = 0; i < 8; i++) {
      m.modules[8][s - 8 + i] = (bits >> (7 - i)) & 1;
    }
    m.modules[s - 8][8] = 1;
  }

  function maskFn(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return false;
    }
  }

  function placeData(m, allCW) {
    const s = m.size;
    let bitIdx = 0;
    const totalBits = allCW.length * 8;
    let col = s - 1;
    let up = true;

    while (col > 0) {
      if (col === 6) col--;
      for (let i = 0; i < s; i++) {
        const r = up ? s - 1 - i : i;
        for (let dc = 0; dc < 2; dc++) {
          const c = col - dc;
          if (m.isFunc[r][c]) continue;
          let dark = 0;
          if (bitIdx < totalBits) {
            dark = (allCW[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          m.modules[r][c] = dark;
        }
      }
      col -= 2;
      up = !up;
    }
  }

  function cloneMatrix(src) {
    return {
      size: src.size,
      isFunc: src.isFunc,
      modules: src.modules.map((row) => new Uint8Array(row)),
    };
  }

  function scorePenalty(modules) {
    const s = modules.length;
    let penalty = 0;

    // Rule 1: runs of 5+ same color in rows and columns
    for (let r = 0; r < s; r++) {
      let run = 1;
      for (let c = 1; c < s; c++) {
        if (modules[r][c] === modules[r][c - 1]) run++;
        else {
          if (run >= 5) penalty += run - 2;
          run = 1;
        }
      }
      if (run >= 5) penalty += run - 2;
    }
    for (let c = 0; c < s; c++) {
      let run = 1;
      for (let r = 1; r < s; r++) {
        if (modules[r][c] === modules[r - 1][c]) run++;
        else {
          if (run >= 5) penalty += run - 2;
          run = 1;
        }
      }
      if (run >= 5) penalty += run - 2;
    }

    // Rule 2: 2x2 blocks
    for (let r = 0; r < s - 1; r++) {
      for (let c = 0; c < s - 1; c++) {
        const v = modules[r][c];
        if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) {
          penalty += 3;
        }
      }
    }

    // Rule 3: finder-like patterns
    const p1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
    const p2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
    for (let r = 0; r < s; r++) {
      for (let c = 0; c <= s - 11; c++) {
        let m1 = true, m2 = true, m3 = true, m4 = true;
        for (let k = 0; k < 11; k++) {
          if (modules[r][c + k] !== p1[k]) m1 = false;
          if (modules[r][c + k] !== p2[k]) m2 = false;
          if (modules[c + k][r] !== p1[k]) m3 = false;
          if (modules[c + k][r] !== p2[k]) m4 = false;
        }
        if (m1 || m2) penalty += 40;
        if (m3 || m4) penalty += 40;
      }
    }

    // Rule 4: dark ratio balance
    let darkCount = 0;
    for (let r = 0; r < s; r++) {
      for (let c = 0; c < s; c++) darkCount += modules[r][c];
    }
    const pct = (darkCount * 100) / (s * s);
    penalty += Math.floor(Math.abs(pct - 50) / 5) * 10;

    return penalty;
  }

  function generateQRMatrix(text) {
    const bytes = toUtf8Bytes(text);
    const spec = VERSIONS.slice(1).find((v) => bytes.length <= v.maxBytes);
    if (!spec) {
      throw new Error(`QR payload too long (${bytes.length} bytes; max 106 bytes).`);
    }

    const dataCW = buildDataCodewords(bytes, spec);
    const ecCW = rsComputeRemainder(dataCW, spec.ecCW);
    const allCW = new Uint8Array(dataCW.length + ecCW.length);
    allCW.set(dataCW, 0);
    allCW.set(ecCW, dataCW.length);

    const base = createEmptyMatrix(spec.size);
    drawFunctionPatterns(base, spec);
    placeData(base, allCW);

    let bestModules = null;
    let bestScore = Infinity;

    for (let mask = 0; mask < 8; mask++) {
      const candidate = cloneMatrix(base);
      for (let r = 0; r < spec.size; r++) {
        for (let c = 0; c < spec.size; c++) {
          if (!candidate.isFunc[r][c] && maskFn(mask, r, c)) {
            candidate.modules[r][c] ^= 1;
          }
        }
      }
      drawFormatInfo(candidate, mask);
      const score = scorePenalty(candidate.modules);
      if (score < bestScore) {
        bestScore = score;
        bestModules = candidate.modules;
      }
    }

    return bestModules;
  }

  function drawQRToCanvas(ctx, text, x, y, sizePx, options = {}) {
    const fg = options.fg || '#0F172A';
    const bg = options.bg || '#FFFFFF';
    const quiet = options.quietModules != null ? options.quietModules : 2;
    const matrix = generateQRMatrix(text);
    const count = matrix.length;
    const total = count + quiet * 2;
    const cell = sizePx / total;

    ctx.save();
    ctx.fillStyle = bg;
    if (options.radius) {
      roundRectPath(ctx, x, y, sizePx, sizePx, options.radius);
      ctx.fill();
    } else {
      ctx.fillRect(x, y, sizePx, sizePx);
    }

    ctx.fillStyle = fg;
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (matrix[r][c]) {
          // Slight +0.35px overlap avoids hairline anti-aliasing gaps
          const px = x + (c + quiet) * cell;
          const py = y + (r + quiet) * cell;
          ctx.fillRect(px, py, cell + 0.35, cell + 0.35);
        }
      }
    }
    ctx.restore();
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  global.AWSQR = { generateQRMatrix, drawQRToCanvas };
})(window);
