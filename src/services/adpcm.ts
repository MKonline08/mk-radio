const STEP_TABLE = [
  7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45,
  50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230,
  253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963,
  1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327,
  3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442,
  11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794,
  32767,
];

const INDEX_TABLE = [-1, -1, -1, -1, 2, 4, 6, 8];

/**
 * KiwiSDR streams a continuous IMA ADPCM stream across WebSocket frames, so
 * predictor/index state must persist between calls rather than reset per frame.
 */
export class ImaAdpcmDecoder {
  private predictor = 0;
  private index = 0;

  reset(): void {
    this.predictor = 0;
    this.index = 0;
  }

  decode(data: Uint8Array): Int16Array {
    const out = new Int16Array(data.length * 2);
    let o = 0;

    for (let i = 0; i < data.length; i++) {
      out[o++] = this.decodeNibble(data[i] & 0x0f);
      out[o++] = this.decodeNibble((data[i] >> 4) & 0x0f);
    }

    return out;
  }

  private decodeNibble(nibble: number): number {
    const step = STEP_TABLE[this.index];
    let diff = step >> 3;

    if (nibble & 1) diff += step >> 2;
    if (nibble & 2) diff += step >> 1;
    if (nibble & 4) diff += step;
    if (nibble & 8) diff = -diff;

    this.predictor += diff;
    if (this.predictor > 32767) this.predictor = 32767;
    else if (this.predictor < -32768) this.predictor = -32768;

    this.index += INDEX_TABLE[nibble & 7];
    if (this.index < 0) this.index = 0;
    else if (this.index > 88) this.index = 88;

    return this.predictor;
  }
}
