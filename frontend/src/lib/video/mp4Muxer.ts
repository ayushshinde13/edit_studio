// Pure TypeScript ISO-BMFF (.mp4) muxer for WebCodecs AVCC H.264 streams.
// Writes exact 90kHz stts frame durations and moov-before-mdat (+faststart),
// preventing FFmpeg's raw -f h264 25fps assumption that caused slow-motion playback.

export interface Mp4EncodedSample {
  data: Uint8Array;
  isKeyFrame: boolean;
  timestampUs?: number;
}

const TIMESCALE = 90000;

function writeUint32(arr: Uint8Array, offset: number, val: number): void {
  const v = val >>> 0;
  arr[offset] = (v >>> 24) & 0xff;
  arr[offset + 1] = (v >>> 16) & 0xff;
  arr[offset + 2] = (v >>> 8) & 0xff;
  arr[offset + 3] = v & 0xff;
}

function writeUint16(arr: Uint8Array, offset: number, val: number): void {
  const v = val & 0xffff;
  arr[offset] = (v >>> 8) & 0xff;
  arr[offset + 1] = v & 0xff;
}

function writeAscii(arr: Uint8Array, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    arr[offset + i] = str.charCodeAt(i) & 0xff;
  }
}

function makeBox(type: string, ...parts: Uint8Array[]): Uint8Array {
  let payloadLen = 0;
  for (const p of parts) payloadLen += p.byteLength;
  const out = new Uint8Array(8 + payloadLen);
  writeUint32(out, 0, out.byteLength);
  writeAscii(out, 4, type);
  let cursor = 8;
  for (const p of parts) {
    out.set(p, cursor);
    cursor += p.byteLength;
  }
  return out;
}

function makeFullBox(
  type: string,
  version: number,
  flags: number,
  ...parts: Uint8Array[]
): Uint8Array {
  const header = new Uint8Array(4);
  header[0] = version & 0xff;
  header[1] = (flags >>> 16) & 0xff;
  header[2] = (flags >>> 8) & 0xff;
  header[3] = flags & 0xff;
  return makeBox(type, header, ...parts);
}

function writeMatrix(buf: Uint8Array, offset: number): void {
  writeUint32(buf, offset, 0x00010000);
  writeUint32(buf, offset + 16, 0x00010000);
  writeUint32(buf, offset + 32, 0x40000000);
}

export function buildAvcMp4Blob(options: {
  samples: Mp4EncodedSample[];
  avcC: Uint8Array;
  width: number;
  height: number;
  fps: number;
}): Blob {
  const { samples, avcC, width, height, fps } = options;
  const safeFps = Math.max(10, Math.min(120, fps || 30));

  // Build stts run-length entries at exact 90kHz precision so total duration matches N / safeFps with 0ms drift
  const sttsRuns: { count: number; delta: number }[] = [];
  const dtsTicks: number[] = new Array(samples.length);
  let prevTick = 0;
  let totalTicks = 0;
  for (let i = 0; i < samples.length; i++) {
    dtsTicks[i] = prevTick;
    const nextTick = Math.round(((i + 1) * TIMESCALE) / safeFps);
    const delta = Math.max(1, nextTick - prevTick);
    prevTick += delta;
    totalTicks += delta;
    const last = sttsRuns[sttsRuns.length - 1];
    if (last && last.delta === delta) {
      last.count += 1;
    } else {
      sttsRuns.push({ count: 1, delta });
    }
  }

  // Optional ctts (Composition Time-to-Sample) if WebCodecs emitted reordered B-frames (PTS !== DTS)
  let ctts: Uint8Array = new Uint8Array(0);
  const firstPtsUs = samples[0]?.timestampUs;
  if (typeof firstPtsUs === "number" && samples.length > 1) {
    const rawOffsets = new Int32Array(samples.length);
    let minOffset = 0;
    let hasReorder = false;
    for (let i = 0; i < samples.length; i++) {
      const tUs = samples[i].timestampUs;
      const ptsTick = typeof tUs === "number" ? Math.round(((tUs - firstPtsUs) * TIMESCALE) / 1_000_000) : dtsTicks[i];
      const diff = ptsTick - dtsTicks[i];
      rawOffsets[i] = diff;
      if (Math.abs(diff) > 2) hasReorder = true;
      if (diff < minOffset) minOffset = diff;
    }
    if (hasReorder) {
      const shift = -minOffset;
      const cttsRuns: { count: number; offset: number }[] = [];
      for (let i = 0; i < rawOffsets.length; i++) {
        const val = Math.max(0, rawOffsets[i] + shift);
        const last = cttsRuns[cttsRuns.length - 1];
        if (last && last.offset === val) {
          last.count += 1;
        } else {
          cttsRuns.push({ count: 1, offset: val });
        }
      }
      const cttsPayload = new Uint8Array(4 + cttsRuns.length * 8);
      writeUint32(cttsPayload, 0, cttsRuns.length);
      for (let i = 0; i < cttsRuns.length; i++) {
        writeUint32(cttsPayload, 4 + i * 8, cttsRuns[i].count);
        writeUint32(cttsPayload, 8 + i * 8, cttsRuns[i].offset);
      }
      ctts = makeFullBox("ctts", 0, 0, cttsPayload);
    }
  }

  // ftyp box (32 bytes)
  const ftypPayload = new Uint8Array(24);
  writeAscii(ftypPayload, 0, "isom");
  writeUint32(ftypPayload, 4, 0x00000200);
  writeAscii(ftypPayload, 8, "isom");
  writeAscii(ftypPayload, 12, "iso2");
  writeAscii(ftypPayload, 16, "avc1");
  writeAscii(ftypPayload, 20, "mp41");
  const ftyp = makeBox("ftyp", ftypPayload);

  // mvhd (96-byte payload)
  const mvhdPayload = new Uint8Array(96);
  writeUint32(mvhdPayload, 8, TIMESCALE);
  writeUint32(mvhdPayload, 12, totalTicks);
  writeUint32(mvhdPayload, 16, 0x00010000);
  writeUint16(mvhdPayload, 20, 0x0100);
  writeMatrix(mvhdPayload, 32);
  writeUint32(mvhdPayload, 92, 2);
  const mvhd = makeFullBox("mvhd", 0, 0, mvhdPayload);

  // tkhd (80-byte payload, flags = 3 [track enabled + in movie])
  const tkhdPayload = new Uint8Array(80);
  writeUint32(tkhdPayload, 8, 1);
  writeUint32(tkhdPayload, 16, totalTicks);
  writeMatrix(tkhdPayload, 36);
  writeUint32(tkhdPayload, 72, (width << 16) >>> 0);
  writeUint32(tkhdPayload, 76, (height << 16) >>> 0);
  const tkhd = makeFullBox("tkhd", 0, 3, tkhdPayload);

  // mdhd (20-byte payload)
  const mdhdPayload = new Uint8Array(20);
  writeUint32(mdhdPayload, 8, TIMESCALE);
  writeUint32(mdhdPayload, 12, totalTicks);
  writeUint16(mdhdPayload, 16, 0x55c4); // "und"
  const mdhd = makeFullBox("mdhd", 0, 0, mdhdPayload);

  // hdlr ("vide")
  const hdlrPayload = new Uint8Array(33);
  writeAscii(hdlrPayload, 4, "vide");
  writeAscii(hdlrPayload, 20, "VideoHandler\0");
  const hdlr = makeFullBox("hdlr", 0, 0, hdlrPayload);

  // vmhd (flags = 1)
  const vmhd = makeFullBox("vmhd", 0, 1, new Uint8Array(8));

  // dinf -> dref
  const urlBox = makeFullBox("url ", 0, 1);
  const drefHead = new Uint8Array(4);
  writeUint32(drefHead, 0, 1);
  const dref = makeFullBox("dref", 0, 0, drefHead, urlBox);
  const dinf = makeBox("dinf", dref);

  // stsd -> avc1 -> avcC
  const avc1Entry = new Uint8Array(78);
  writeUint16(avc1Entry, 6, 1); // data_reference_index
  writeUint16(avc1Entry, 24, width);
  writeUint16(avc1Entry, 26, height);
  writeUint32(avc1Entry, 28, 0x00480000); // 72 dpi
  writeUint32(avc1Entry, 32, 0x00480000);
  writeUint16(avc1Entry, 40, 1); // frame_count
  writeUint16(avc1Entry, 74, 0x0018); // depth = 24
  writeUint16(avc1Entry, 76, 0xffff); // pre_defined = -1
  const avcCBox = makeBox("avcC", avcC);
  const avc1Box = makeBox("avc1", avc1Entry, avcCBox);
  const stsdHead = new Uint8Array(4);
  writeUint32(stsdHead, 0, 1);
  const stsd = makeFullBox("stsd", 0, 0, stsdHead, avc1Box);

  // stts
  const sttsPayload = new Uint8Array(4 + sttsRuns.length * 8);
  writeUint32(sttsPayload, 0, sttsRuns.length);
  for (let i = 0; i < sttsRuns.length; i++) {
    writeUint32(sttsPayload, 4 + i * 8, sttsRuns[i].count);
    writeUint32(sttsPayload, 8 + i * 8, sttsRuns[i].delta);
  }
  const stts = makeFullBox("stts", 0, 0, sttsPayload);

  // stss (keyframes)
  const keyIndices: number[] = [];
  for (let i = 0; i < samples.length; i++) {
    if (samples[i].isKeyFrame) keyIndices.push(i + 1);
  }
  const stssPayload = new Uint8Array(4 + keyIndices.length * 4);
  writeUint32(stssPayload, 0, keyIndices.length);
  for (let i = 0; i < keyIndices.length; i++) {
    writeUint32(stssPayload, 4 + i * 4, keyIndices[i]);
  }
  const stss =
    keyIndices.length > 0 ? makeFullBox("stss", 0, 0, stssPayload) : new Uint8Array(0);

  // stsc (all samples in 1 contiguous chunk)
  const stscPayload = new Uint8Array(16);
  writeUint32(stscPayload, 0, 1);
  writeUint32(stscPayload, 4, 1);
  writeUint32(stscPayload, 8, samples.length);
  writeUint32(stscPayload, 12, 1);
  const stsc = makeFullBox("stsc", 0, 0, stscPayload);

  // stsz
  const stszPayload = new Uint8Array(8 + samples.length * 4);
  writeUint32(stszPayload, 0, 0);
  writeUint32(stszPayload, 4, samples.length);
  let mdatDataSize = 0;
  for (let i = 0; i < samples.length; i++) {
    const len = samples[i].data.byteLength;
    writeUint32(stszPayload, 8 + i * 4, len);
    mdatDataSize += len;
  }
  const stsz = makeFullBox("stsz", 0, 0, stszPayload);

  // Build stco builder given absolute mdat payload start offset
  const makeMoov = (chunkOffset: number) => {
    const stcoPayload = new Uint8Array(8);
    writeUint32(stcoPayload, 0, 1);
    writeUint32(stcoPayload, 4, chunkOffset);
    const stco = makeFullBox("stco", 0, 0, stcoPayload);

    const stbl = makeBox("stbl", stsd, stts, ctts, stss, stsc, stsz, stco);
    const minf = makeBox("minf", vmhd, dinf, stbl);
    const mdia = makeBox("mdia", mdhd, hdlr, minf);
    const trak = makeBox("trak", tkhd, mdia);
    return makeBox("moov", mvhd, trak);
  };

  // Measure moov size with placeholder offset, then emit final moov with exact mdat payload offset
  const moovSize = makeMoov(0).byteLength;
  const mdatPayloadOffset = ftyp.byteLength + moovSize + 8;
  const moov = makeMoov(mdatPayloadOffset);

  // Assemble single contiguous +faststart MP4 file
  const totalBytes = ftyp.byteLength + moov.byteLength + 8 + mdatDataSize;
  const out = new Uint8Array(totalBytes);
  let cursor = 0;
  out.set(ftyp, cursor);
  cursor += ftyp.byteLength;
  out.set(moov, cursor);
  cursor += moov.byteLength;

  // mdat header
  writeUint32(out, cursor, 8 + mdatDataSize);
  writeAscii(out, cursor + 4, "mdat");
  cursor += 8;

  for (const s of samples) {
    out.set(s.data, cursor);
    cursor += s.data.byteLength;
  }

  return new Blob([out.buffer], { type: "video/mp4" });
}
