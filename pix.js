(() => {
  "use strict";

  // Remove acentos e caracteres inválidos para padrão EMV BR Code
  function sanitizeEmvText(text, maxLength) {
    return String(text || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9 .\-]/g, "")
      .trim()
      .toUpperCase()
      .slice(0, maxLength);
  }

  function tlv(id, value) {
    const str = String(value);
    const len = String(str.length).padStart(2, "0");
    return `${id}${len}${str}`;
  }

  function crc16Ccitt(payload) {
    let crc = 0xffff;
    for (let i = 0; i < payload.length; i += 1) {
      crc ^= payload.charCodeAt(i) << 8;
      for (let bit = 0; bit < 8; bit += 1) {
        crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
      }
    }
    return crc.toString(16).toUpperCase().padStart(4, "0");
  }

  function generatePixPayload({ key, merchantName, merchantCity, amount, txid }) {
    const cleanKey = String(key || "").trim();
    const cleanName = sanitizeEmvText(merchantName || "RECEBEDOR", 25) || "RECEBEDOR";
    const cleanCity = sanitizeEmvText(merchantCity || "BRASIL", 15) || "BRASIL";
    const cleanTxid =
      String(txid || "***")
        .replace(/[^a-zA-Z0-9]/g, "")
        .slice(0, 25) || "***";

    const merchantAccountInfo = tlv("00", "br.gov.bcb.pix") + tlv("01", cleanKey);
    const additionalData = tlv("05", cleanTxid);

    let payload = "";
    payload += tlv("00", "01");
    payload += tlv("26", merchantAccountInfo);
    payload += tlv("52", "0000");
    payload += tlv("53", "986");

    const numericAmount = Number(amount);
    if (Number.isFinite(numericAmount) && numericAmount > 0) {
      payload += tlv("54", numericAmount.toFixed(2));
    }

    payload += tlv("58", "BR");
    payload += tlv("59", cleanName);
    payload += tlv("60", cleanCity);
    payload += tlv("62", additionalData);
    payload += "6304";

    return payload + crc16Ccitt(payload);
  }

  // =========================================================================
  // Gerador QR Code ISO/IEC 18004 (Modo Byte, Nível M, Versões 1 a 12)
  // =========================================================================
  const QR_VERSIONS_M = [
    null,
    { size: 21, maxBytes: 14, blocks: [[1, 16, 10]], align: [] },
    { size: 25, maxBytes: 26, blocks: [[1, 28, 16]], align: [6, 18] },
    { size: 29, maxBytes: 42, blocks: [[1, 44, 26]], align: [6, 22] },
    { size: 33, maxBytes: 62, blocks: [[2, 32, 18]], align: [6, 26] },
    { size: 37, maxBytes: 84, blocks: [[2, 43, 24]], align: [6, 30] },
    { size: 41, maxBytes: 106, blocks: [[4, 27, 16]], align: [6, 34] },
    { size: 45, maxBytes: 122, blocks: [[4, 31, 18]], align: [6, 22, 38] },
    { size: 49, maxBytes: 152, blocks: [[2, 38, 22], [2, 39, 22]], align: [6, 24, 42] },
    { size: 53, maxBytes: 180, blocks: [[3, 36, 22], [2, 37, 22]], align: [6, 26, 46] },
    { size: 57, maxBytes: 213, blocks: [[4, 43, 26], [1, 44, 26]], align: [6, 28, 50] },
    { size: 61, maxBytes: 251, blocks: [[1, 50, 30], [4, 51, 30]], align: [6, 30, 54] },
    { size: 65, maxBytes: 287, blocks: [[6, 36, 22], [2, 37, 22]], align: [6, 32, 58] }
  ];

  // Tabelas GF(256) com polinômio 0x11D
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (() => {
    let val = 1;
    for (let i = 0; i < 255; i += 1) {
      GF_EXP[i] = val;
      GF_LOG[val] = i;
      val <<= 1;
      if (val & 0x100) val ^= 0x11d;
    }
    for (let i = 255; i < 512; i += 1) {
      GF_EXP[i] = GF_EXP[i - 255];
    }
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(ecCount) {
    let poly = [1];
    for (let i = 0; i < ecCount; i += 1) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j += 1) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsRemainder(data, ecCount) {
    const gen = rsGeneratorPoly(ecCount);
    const res = new Uint8Array(ecCount);
    for (let i = 0; i < data.length; i += 1) {
      const factor = data[i] ^ res[0];
      res.copyWithin(0, 1);
      res[ecCount - 1] = 0;
      for (let j = 0; j < ecCount; j += 1) {
        res[j] ^= gfMul(gen[j + 1], factor);
      }
    }
    return Array.from(res);
  }

  function encodeDataBytes(bytes, version) {
    const spec = QR_VERSIONS_M[version];
    const totalDataCodewords = spec.blocks.reduce((sum, [count, dataCw]) => sum + count * dataCw, 0);
    const totalBits = totalDataCodewords * 8;

    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i -= 1) {
        bits.push((val >>> i) & 1);
      }
    };

    // Modo Byte (0100)
    pushBits(0b0100, 4);
    pushBits(bytes.length, version <= 9 ? 8 : 16);
    for (let i = 0; i < bytes.length; i += 1) {
      pushBits(bytes[i], 8);
    }

    // Terminador
    const terminatorLen = Math.min(4, totalBits - bits.length);
    pushBits(0, terminatorLen);

    // Alinha ao múltiplo de 8
    while (bits.length % 8 !== 0) {
      bits.push(0);
    }

    // Bytes de preenchimento alternados (0xEC, 0x11)
    const padBytes = [0xec, 0x11];
    let padIdx = 0;
    while (bits.length < totalBits) {
      pushBits(padBytes[padIdx % 2], 8);
      padIdx += 1;
    }

    const codewords = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let b = 0; b < 8; b += 1) {
        byte = (byte << 1) | bits[i + b];
      }
      codewords.push(byte);
    }

    // Divide em blocos e calcula EC
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (const [count, dataCw, ecCw] of spec.blocks) {
      for (let b = 0; b < count; b += 1) {
        const slice = codewords.slice(offset, offset + dataCw);
        offset += dataCw;
        dataBlocks.push(slice);
        ecBlocks.push(rsRemainder(slice, ecCw));
      }
    }

    const interleaved = [];
    const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
    for (let i = 0; i < maxDataLen; i += 1) {
      for (const blk of dataBlocks) {
        if (i < blk.length) interleaved.push(blk[i]);
      }
    }

    const maxEcLen = Math.max(...ecBlocks.map((b) => b.length));
    for (let i = 0; i < maxEcLen; i += 1) {
      for (const blk of ecBlocks) {
        if (i < blk.length) interleaved.push(blk[i]);
      }
    }

    return interleaved;
  }

  function bchFormatInfo(mask) {
    // EC Level M = 00
    const data = mask & 0x7;
    let rem = data << 10;
    for (let i = 4; i >= 0; i -= 1) {
      if (rem & (1 << (i + 10))) {
        rem ^= 0x537 << i;
      }
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  function bchVersionInfo(version) {
    let rem = version << 12;
    for (let i = 5; i >= 0; i -= 1) {
      if (rem & (1 << (i + 12))) {
        rem ^= 0x1f25 << i;
      }
    }
    return (version << 12) | rem;
  }

  function applyMaskCondition(mask, y, x) {
    switch (mask) {
      case 0: return (y + x) % 2 === 0;
      case 1: return y % 2 === 0;
      case 2: return x % 3 === 0;
      case 3: return (y + x) % 3 === 0;
      case 4: return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0;
      case 5: return ((y * x) % 2) + ((y * x) % 3) === 0;
      case 6: return (((y * x) % 2) + ((y * x) % 3)) % 2 === 0;
      case 7: return (((y + x) % 2) + ((y * x) % 3)) % 2 === 0;
      default: return false;
    }
  }

  function penaltyScore(grid) {
    const n = grid.length;
    let score = 0;

    // Regra 1: linhas e colunas consecutivas
    for (let y = 0; y < n; y += 1) {
      let rowRun = 1;
      let colRun = 1;
      for (let x = 1; x < n; x += 1) {
        if (grid[y][x] === grid[y][x - 1]) {
          rowRun += 1;
          if (rowRun === 5) score += 3;
          else if (rowRun > 5) score += 1;
        } else {
          rowRun = 1;
        }

        if (grid[x][y] === grid[x - 1][y]) {
          colRun += 1;
          if (colRun === 5) score += 3;
          else if (colRun > 5) score += 1;
        } else {
          colRun = 1;
        }
      }
    }

    // Regra 2: blocos 2x2
    for (let y = 0; y < n - 1; y += 1) {
      for (let x = 0; x < n - 1; x += 1) {
        const v = grid[y][x];
        if (v === grid[y][x + 1] && v === grid[y + 1][x] && v === grid[y + 1][x + 1]) {
          score += 3;
        }
      }
    }

    // Regra 4: proporção escuro/claro
    let dark = 0;
    for (let y = 0; y < n; y += 1) {
      for (let x = 0; x < n; x += 1) {
        if (grid[y][x]) dark += 1;
      }
    }
    const percent = (dark * 100) / (n * n);
    score += Math.floor(Math.abs(percent - 50) / 5) * 10;

    return score;
  }

  function buildQrMatrix(text) {
    const utf8 = new TextEncoder().encode(text);
    let version = 1;
    while (version < QR_VERSIONS_M.length && utf8.length > QR_VERSIONS_M[version].maxBytes) {
      version += 1;
    }
    if (version >= QR_VERSIONS_M.length) {
      throw new Error("Texto excede a capacidade máxima do QR Code.");
    }

    const spec = QR_VERSIONS_M[version];
    const size = spec.size;
    const isFunction = Array.from({ length: size }, () => new Uint8Array(size));
    const baseGrid = Array.from({ length: size }, () => new Uint8Array(size));

    const setFunc = (y, x, val) => {
      if (y >= 0 && y < size && x >= 0 && x < size) {
        baseGrid[y][x] = val ? 1 : 0;
        isFunction[y][x] = 1;
      }
    };

    const drawFinder = (cy, cx) => {
      for (let dy = -4; dy <= 4; dy += 1) {
        for (let dx = -4; dx <= 4; dx += 1) {
          const y = cy + dy;
          const x = cx + dx;
          if (y < 0 || y >= size || x < 0 || x >= size) continue;
          const dist = Math.max(Math.abs(dy), Math.abs(dx));
          setFunc(y, x, dist !== 2 && dist !== 4 ? 1 : 0);
        }
      }
    };

    drawFinder(3, 3);
    drawFinder(3, size - 4);
    drawFinder(size - 4, 3);

    // Timing patterns
    for (let i = 8; i < size - 8; i += 1) {
      setFunc(6, i, i % 2 === 0 ? 1 : 0);
      setFunc(i, 6, i % 2 === 0 ? 1 : 0);
    }

    // Alignment patterns
    const alignCoords = spec.align;
    for (const cy of alignCoords) {
      for (const cx of alignCoords) {
        const overlapsFinder =
          (cy === 6 && cx === 6) ||
          (cy === 6 && cx === size - 7) ||
          (cy === size - 7 && cx === 6);
        if (overlapsFinder) continue;

        for (let dy = -2; dy <= 2; dy += 1) {
          for (let dx = -2; dx <= 2; dx += 1) {
            const dist = Math.max(Math.abs(dy), Math.abs(dx));
            setFunc(cy + dy, cx + dx, dist !== 1 ? 1 : 0);
          }
        }
      }
    }

    // Dark module + reserva de format info
    setFunc(size - 8, 8, 1);
    for (let i = 0; i < 9; i += 1) {
      if (!isFunction[8][i]) setFunc(8, i, 0);
      if (!isFunction[i][8]) setFunc(i, 8, 0);
    }
    for (let i = 0; i < 8; i += 1) {
      if (!isFunction[8][size - 1 - i]) setFunc(8, size - 1 - i, 0);
      if (!isFunction[size - 1 - i][8]) setFunc(size - 1 - i, 8, 0);
    }

    // Version info (>= 7)
    if (version >= 7) {
      const vBits = bchVersionInfo(version);
      for (let i = 0; i < 18; i += 1) {
        const bit = (vBits >>> i) & 1;
        const a = size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        setFunc(b, a, bit);
        setFunc(a, b, bit);
      }
    }

    // Coloca bits de dados
    const codewords = encodeDataBytes(utf8, version);
    const allBits = [];
    for (const cw of codewords) {
      for (let b = 7; b >= 0; b -= 1) {
        allBits.push((cw >>> b) & 1);
      }
    }

    let bitIdx = 0;
    let upward = true;
    for (let rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
      if (rightCol === 6) rightCol -= 1;
      for (let step = 0; step < size; step += 1) {
        const y = upward ? size - 1 - step : step;
        for (let offset = 0; offset < 2; offset += 1) {
          const x = rightCol - offset;
          if (!isFunction[y][x]) {
            baseGrid[y][x] = bitIdx < allBits.length ? allBits[bitIdx] : 0;
            bitIdx += 1;
          }
        }
      }
      upward = !upward;
    }

    // Testa as 8 máscaras e escolhe a melhor
    let bestGrid = null;
    let bestScore = Infinity;

    for (let mask = 0; mask < 8; mask += 1) {
      const candidate = baseGrid.map((row) => new Uint8Array(row));
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          if (!isFunction[y][x] && applyMaskCondition(mask, y, x)) {
            candidate[y][x] ^= 1;
          }
        }
      }

      const fmt = bchFormatInfo(mask);
      for (let i = 0; i <= 5; i += 1) {
        const bit = (fmt >>> (14 - i)) & 1;
        candidate[8][i] = bit;
      }
      candidate[8][7] = (fmt >>> 8) & 1;
      candidate[8][8] = (fmt >>> 7) & 1;
      candidate[7][8] = (fmt >>> 6) & 1;
      for (let i = 0; i <= 5; i += 1) {
        candidate[5 - i][8] = (fmt >>> (5 - i)) & 1;
      }

      for (let i = 0; i < 7; i += 1) {
        candidate[size - 1 - i][8] = (fmt >>> (14 - i)) & 1;
      }
      for (let i = 0; i < 8; i += 1) {
        candidate[8][size - 8 + i] = (fmt >>> (7 - i)) & 1;
      }

      const score = penaltyScore(candidate);
      if (score < bestScore) {
        bestScore = score;
        bestGrid = candidate;
      }
    }

    return bestGrid;
  }

  function renderQrSvg(text) {
    const matrix = buildQrMatrix(text);
    const size = matrix.length;
    const quiet = 4;
    const total = size + quiet * 2;
    let paths = "";

    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        if (matrix[y][x]) {
          paths += `<rect x="${x + quiet}" y="${y + quiet}" width="1" height="1"/>`;
        }
      }
    }

    return `
      <svg viewBox="0 0 ${total} ${total}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges" role="img" aria-label="QR Code Pix">
        <rect width="${total}" height="${total}" fill="#ffffff"/>
        <g fill="#050507">${paths}</g>
      </svg>
    `;
  }

  window.NEXUS_PIX = {
    generatePixPayload,
    renderQrSvg
  };
})();
