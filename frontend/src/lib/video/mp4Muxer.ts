// Pure TypeScript ISO-BMFF (.mp4) muxer for WebCodecs AVCC H.264 video + optional AAC-LC audio.
// Writes exact 90kHz video stts/ctts/elst and sample-rate-exact AAC stts with moov-before-mdat (+faststart).
// Eliminates FFmpeg WASM mux delays, CDN dependency during export, and audio-vs-video frame lag.

export interface Mp4EncodedSample {
  data: Uint8Array;
  isKeyFrame: boolean;
  timestampUs?: number;
}

export interface Mp4AudioInput {
  samples: Uint8Array[];
  sampleRate: number;
  channelCount: number;
  aacConfig?: Uint8Array | null;
  bitrate?: number;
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

function buildAudioSpecificConfig(sampleRate: number, channelCount: number): Uint8Array {
  const rates = [
    96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350,
  ];
  let idx = rates.indexOf(sampleRate);
  if (idx < 0) idx = 4; // Default 44100
  const objType = 2; // AAC-LC
  const ch = Math.max(1, Math.min(7, channelCount));
  const b0 = ((objType & 0x1f) << 3) | ((idx >> 1) & 0x07);
  const b1 = ((idx & 0x01) << 7) | ((ch & 0x0f) << 3);
  return new Uint8Array([b0, b1]);
}

function buildEsdsBox(asc: Uint8Array, avgBitrate: number): Uint8Array {
  const dsiLen = asc.byteLength;
  const decConfigLen = 15 + dsiLen;
  const esDescLen = 3 + 2 + decConfigLen + 3;
  const payload = new Uint8Array(2 + esDescLen);
  let p = 0;

  // ES_Descriptor (tag 0x03)
  payload[p++] = 0x03;
  payload[p++] = esDescLen;
  writeUint16(payload, p, 2); // ES_ID = 2
  p += 2;
  payload[p++] = 0x00; // flags

  // DecoderConfigDescriptor (tag 0x04)
  payload[p++] = 0x04;
  payload[p++] = decConfigLen;
  payload[p++] = 0x40; // MPEG-4 Audio (AAC)
  payload[p++] = 0x15; // AudioStream
  payload[p++] = 0x00; // bufferSizeDB (3 bytes)
  payload[p++] = 0x00;
  payload[p++] = 0x00;
  writeUint32(payload, p, avgBitrate);
  p += 4;
  writeUint32(payload, p, avgBitrate);
  p += 4;

  // DecoderSpecificInfo (tag 0x05)
  payload[p++] = 0x05;
  payload[p++] = dsiLen;
  payload.set(asc, p);
  p += dsiLen;

  // SLConfigDescriptor (tag 0x06)
  payload[p++] = 0x06;
  payload[p++] = 0x01;
  payload[p++] = 0x02;

  return makeFullBox("esds", 0, 0, payload);
}

export function buildAvcMp4Blob(options: {
  samples: Mp4EncodedSample[];
  avcC: Uint8Array;
  width: number;
  height: number;
  fps: number;
  audio?: Mp4AudioInput | null;
}): Blob {
  const { samples, avcC, width, height, fps, audio } = options;
  const safeFps = Math.max(10, Math.min(120, fps || 30));
  const hasAudio = Boolean(audio && audio.samples.length > 0);

  // Build stts run-length entries at exact 90kHz precision so total duration matches N / safeFps with 0ms drift
  const sttsRuns: { count: number; delta: number }[] = [];
  const dtsTicks: number[] = new Array(samples.length);
  let prevTick = 0;
  let totalVideoTicks = 0;
  for (let i = 0; i < samples.length; i++) {
    dtsTicks[i] = prevTick;
    const nextTick = Math.round(((i + 1) * TIMESCALE) / safeFps);
    const delta = Math.max(1, nextTick - prevTick);
    prevTick += delta;
    totalVideoTicks += delta;
    const last = sttsRuns[sttsRuns.length - 1];
    if (last && last.delta === delta) {
      last.count += 1;
    } else {
      sttsRuns.push({ count: 1, delta });
    }
  }

  // Optional ctts + edts/elst if WebCodecs emitted reordered B-frames (PTS !== DTS)
  let ctts: Uint8Array = new Uint8Array(0);
  let videoEdts: Uint8Array = new Uint8Array(0);
  const firstPtsUs = samples[0]?.timestampUs;
  if (typeof firstPtsUs === "number" && samples.length > 1) {
    const rawOffsets = new Int32Array(samples.length);
    let minOffset = 0;
    let hasReorder = false;
    for (let i = 0; i < samples.length; i++) {
      const tUs = samples[i].timestampUs;
      const ptsTick =
        typeof tUs === "number"
          ? Math.round(((tUs - firstPtsUs) * TIMESCALE) / 1_000_000)
          : dtsTicks[i];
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

      // Trim initial shift in edts -> elst so video visually starts at t=0.000s with zero B-frame lag
      if (shift > 0) {
        const elstPayload = new Uint8Array(16);
        writeUint32(elstPayload, 0, 1); // entry_count
        writeUint32(elstPayload, 4, totalVideoTicks); // segment_duration
        writeUint32(elstPayload, 8, shift); // media_time
        writeUint16(elstPayload, 12, 1); // media_rate_integer
        writeUint16(elstPayload, 14, 0); // media_rate_fraction
        const elst = makeFullBox("elst", 0, 0, elstPayload);
        videoEdts = makeBox("edts", elst);
      }
    }
  }

  // Compute audio duration in 90kHz units for mvhd/tkhd if audio exists
  let totalAudioTicks90k = 0;
  let totalAudioSamples = 0;
  let audioMdatSize = 0;
  if (hasAudio && audio) {
    totalAudioSamples = audio.samples.length * 1024;
    totalAudioTicks90k = Math.round((totalAudioSamples * TIMESCALE) / audio.sampleRate);
    for (const s of audio.samples) audioMdatSize += s.byteLength;
  }
  const movieDurationTicks = Math.max(totalVideoTicks, totalAudioTicks90k);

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
  writeUint32(mvhdPayload, 12, movieDurationTicks);
  writeUint32(mvhdPayload, 16, 0x00010000);
  writeUint16(mvhdPayload, 20, 0x0100);
  writeMatrix(mvhdPayload, 32);
  writeUint32(mvhdPayload, 92, hasAudio ? 3 : 2);
  const mvhd = makeFullBox("mvhd", 0, 0, mvhdPayload);

  // Common dinf -> dref
  const urlBox = makeFullBox("url ", 0, 1);
  const drefHead = new Uint8Array(4);
  writeUint32(drefHead, 0, 1);
  const dref = makeFullBox("dref", 0, 0, drefHead, urlBox);
  const dinf = makeBox("dinf", dref);

  // Video Track (trak 1)
  const tkhdPayload = new Uint8Array(80);
  writeUint32(tkhdPayload, 8, 1);
  writeUint32(tkhdPayload, 16, totalVideoTicks);
  writeMatrix(tkhdPayload, 36);
  writeUint32(tkhdPayload, 72, (width << 16) >>> 0);
  writeUint32(tkhdPayload, 76, (height << 16) >>> 0);
  const tkhdVideo = makeFullBox("tkhd", 0, 3, tkhdPayload);

  const mdhdVideoPayload = new Uint8Array(20);
  writeUint32(mdhdVideoPayload, 8, TIMESCALE);
  writeUint32(mdhdVideoPayload, 12, totalVideoTicks);
  writeUint16(mdhdVideoPayload, 16, 0x55c4);
  const mdhdVideo = makeFullBox("mdhd", 0, 0, mdhdVideoPayload);

  const hdlrVideoPayload = new Uint8Array(33);
  writeAscii(hdlrVideoPayload, 4, "vide");
  writeAscii(hdlrVideoPayload, 20, "VideoHandler\0");
  const hdlrVideo = makeFullBox("hdlr", 0, 0, hdlrVideoPayload);

  const vmhd = makeFullBox("vmhd", 0, 1, new Uint8Array(8));

  const avc1Entry = new Uint8Array(78);
  writeUint16(avc1Entry, 6, 1);
  writeUint16(avc1Entry, 24, width);
  writeUint16(avc1Entry, 26, height);
  writeUint32(avc1Entry, 28, 0x00480000);
  writeUint32(avc1Entry, 32, 0x00480000);
  writeUint16(avc1Entry, 40, 1);
  writeUint16(avc1Entry, 74, 0x0018);
  writeUint16(avc1Entry, 76, 0xffff);
  const avcCBox = makeBox("avcC", avcC);
  const avc1Box = makeBox("avc1", avc1Entry, avcCBox);
  const stsdVideoHead = new Uint8Array(4);
  writeUint32(stsdVideoHead, 0, 1);
  const stsdVideo = makeFullBox("stsd", 0, 0, stsdVideoHead, avc1Box);

  const sttsVideoPayload = new Uint8Array(4 + sttsRuns.length * 8);
  writeUint32(sttsVideoPayload, 0, sttsRuns.length);
  for (let i = 0; i < sttsRuns.length; i++) {
    writeUint32(sttsVideoPayload, 4 + i * 8, sttsRuns[i].count);
    writeUint32(sttsVideoPayload, 8 + i * 8, sttsRuns[i].delta);
  }
  const sttsVideo = makeFullBox("stts", 0, 0, sttsVideoPayload);

  const keyIndices: number[] = [];
  for (let i = 0; i < samples.length; i++) {
    if (samples[i].isKeyFrame) keyIndices.push(i + 1);
  }
  const stssPayload = new Uint8Array(4 + keyIndices.length * 4);
  writeUint32(stssPayload, 0, keyIndices.length);
  for (let i = 0; i < keyIndices.length; i++) {
    writeUint32(stssPayload, 4 + i * 4, keyIndices[i]);
  }
  const stssVideo =
    keyIndices.length > 0 ? makeFullBox("stss", 0, 0, stssPayload) : new Uint8Array(0);

  const stscVideoPayload = new Uint8Array(16);
  writeUint32(stscVideoPayload, 0, 1);
  writeUint32(stscVideoPayload, 4, 1);
  writeUint32(stscVideoPayload, 8, samples.length);
  writeUint32(stscVideoPayload, 12, 1);
  const stscVideo = makeFullBox("stsc", 0, 0, stscVideoPayload);

  const stszVideoPayload = new Uint8Array(8 + samples.length * 4);
  writeUint32(stszVideoPayload, 0, 0);
  writeUint32(stszVideoPayload, 4, samples.length);
  let videoMdatSize = 0;
  for (let i = 0; i < samples.length; i++) {
    const len = samples[i].data.byteLength;
    writeUint32(stszVideoPayload, 8 + i * 4, len);
    videoMdatSize += len;
  }
  const stszVideo = makeFullBox("stsz", 0, 0, stszVideoPayload);

  // Audio Track (trak 2) static boxes
  let tkhdAudio: Uint8Array = new Uint8Array(0);
  let mdhdAudio: Uint8Array = new Uint8Array(0);
  let hdlrAudio: Uint8Array = new Uint8Array(0);
  let smhd: Uint8Array = new Uint8Array(0);
  let stsdAudio: Uint8Array = new Uint8Array(0);
  let sttsAudio: Uint8Array = new Uint8Array(0);
  let stscAudio: Uint8Array = new Uint8Array(0);
  let stszAudio: Uint8Array = new Uint8Array(0);

  if (hasAudio && audio) {
    const tkhdAPayload = new Uint8Array(80);
    writeUint32(tkhdAPayload, 8, 2);
    writeUint32(tkhdAPayload, 16, totalAudioTicks90k);
    writeUint16(tkhdAPayload, 32, 0x0100); // volume 1.0
    writeMatrix(tkhdAPayload, 36);
    tkhdAudio = makeFullBox("tkhd", 0, 3, tkhdAPayload);

    const mdhdAPayload = new Uint8Array(20);
    writeUint32(mdhdAPayload, 8, audio.sampleRate);
    writeUint32(mdhdAPayload, 12, totalAudioSamples);
    writeUint16(mdhdAPayload, 16, 0x55c4);
    mdhdAudio = makeFullBox("mdhd", 0, 0, mdhdAPayload);

    const hdlrAPayload = new Uint8Array(33);
    writeAscii(hdlrAPayload, 4, "soun");
    writeAscii(hdlrAPayload, 20, "SoundHandler\0");
    hdlrAudio = makeFullBox("hdlr", 0, 0, hdlrAPayload);

    smhd = makeFullBox("smhd", 0, 0, new Uint8Array(4));

    const mp4aEntry = new Uint8Array(28);
    writeUint16(mp4aEntry, 6, 1); // data_reference_index
    writeUint16(mp4aEntry, 16, audio.channelCount);
    writeUint16(mp4aEntry, 18, 16); // samplesize
    writeUint32(mp4aEntry, 24, (audio.sampleRate << 16) >>> 0);

    const asc =
      audio.aacConfig && audio.aacConfig.byteLength >= 2
        ? audio.aacConfig
        : buildAudioSpecificConfig(audio.sampleRate, audio.channelCount);
    const esds = buildEsdsBox(asc, audio.bitrate ?? 128000);
    const mp4aBox = makeBox("mp4a", mp4aEntry, esds);
    const stsdAHead = new Uint8Array(4);
    writeUint32(stsdAHead, 0, 1);
    stsdAudio = makeFullBox("stsd", 0, 0, stsdAHead, mp4aBox);

    const sttsAPayload = new Uint8Array(12);
    writeUint32(sttsAPayload, 0, 1);
    writeUint32(sttsAPayload, 4, audio.samples.length);
    writeUint32(sttsAPayload, 8, 1024);
    sttsAudio = makeFullBox("stts", 0, 0, sttsAPayload);

    const stscAPayload = new Uint8Array(16);
    writeUint32(stscAPayload, 0, 1);
    writeUint32(stscAPayload, 4, 1);
    writeUint32(stscAPayload, 8, audio.samples.length);
    writeUint32(stscAPayload, 12, 1);
    stscAudio = makeFullBox("stsc", 0, 0, stscAPayload);

    const stszAPayload = new Uint8Array(8 + audio.samples.length * 4);
    writeUint32(stszAPayload, 0, 0);
    writeUint32(stszAPayload, 4, audio.samples.length);
    for (let i = 0; i < audio.samples.length; i++) {
      writeUint32(stszAPayload, 8 + i * 4, audio.samples[i].byteLength);
    }
    stszAudio = makeFullBox("stsz", 0, 0, stszAPayload);
  }

  const makeMoov = (videoChunkOffset: number, audioChunkOffset: number) => {
    const stcoVPayload = new Uint8Array(8);
    writeUint32(stcoVPayload, 0, 1);
    writeUint32(stcoVPayload, 4, videoChunkOffset);
    const stcoVideo = makeFullBox("stco", 0, 0, stcoVPayload);

    const stblVideo = makeBox(
      "stbl",
      stsdVideo,
      sttsVideo,
      ctts,
      stssVideo,
      stscVideo,
      stszVideo,
      stcoVideo
    );
    const minfVideo = makeBox("minf", vmhd, dinf, stblVideo);
    const mdiaVideo = makeBox("mdia", mdhdVideo, hdlrVideo, minfVideo);
    const trakVideo = makeBox("trak", tkhdVideo, videoEdts, mdiaVideo);

    if (!hasAudio) {
      return makeBox("moov", mvhd, trakVideo);
    }

    const stcoAPayload = new Uint8Array(8);
    writeUint32(stcoAPayload, 0, 1);
    writeUint32(stcoAPayload, 4, audioChunkOffset);
    const stcoAudio = makeFullBox("stco", 0, 0, stcoAPayload);

    const stblAudio = makeBox(
      "stbl",
      stsdAudio,
      sttsAudio,
      stscAudio,
      stszAudio,
      stcoAudio
    );
    const minfAudio = makeBox("minf", smhd, dinf, stblAudio);
    const mdiaAudio = makeBox("mdia", mdhdAudio, hdlrAudio, minfAudio);
    const trakAudio = makeBox("trak", tkhdAudio, mdiaAudio);
    return makeBox("moov", mvhd, trakVideo, trakAudio);
  };

  const moovSize = makeMoov(0, 0).byteLength;
  const videoChunkOffset = ftyp.byteLength + moovSize + 8;
  const audioChunkOffset = videoChunkOffset + videoMdatSize;
  const moov = makeMoov(videoChunkOffset, audioChunkOffset);

  // Assemble contiguous +faststart MP4
  const totalMdatPayload = videoMdatSize + audioMdatSize;
  const totalBytes = ftyp.byteLength + moov.byteLength + 8 + totalMdatPayload;
  const out = new Uint8Array(totalBytes);
  let cursor = 0;
  out.set(ftyp, cursor);
  cursor += ftyp.byteLength;
  out.set(moov, cursor);
  cursor += moov.byteLength;

  writeUint32(out, cursor, 8 + totalMdatPayload);
  writeAscii(out, cursor + 4, "mdat");
  cursor += 8;

  for (const s of samples) {
    out.set(s.data, cursor);
    cursor += s.data.byteLength;
  }
  if (hasAudio && audio) {
    for (const aSample of audio.samples) {
      out.set(aSample, cursor);
      cursor += aSample.byteLength;
    }
  }

  return new Blob([out.buffer], { type: "video/mp4" });
}
