import assert from "node:assert/strict";
import test from "node:test";
import { BufferTarget, EncodedAudioPacketSource, EncodedPacket, Mp4OutputFormat, Output } from "mediabunny";
import { convertMp4ToWav } from "../lib/mp4-audio-master.ts";
import { wavInfo } from "../lib/waveform-data.ts";

async function makeMp4(tracks) {
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat(), target });
  const sources = tracks.map(({ codec }) => {
    const source = new EncodedAudioPacketSource(codec);
    output.addAudioTrack(source);
    return source;
  });
  await output.start();
  await Promise.all(sources.map(async (source, index) => {
    const { codec, sampleRate, channels, samples, bytesPerFrame } = tracks[index];
    await source.add(new EncodedPacket(samples, "key", 0, samples.length / bytesPerFrame / sampleRate), {
      decoderConfig: { codec, sampleRate, numberOfChannels: channels }
    });
    source.close();
  }));
  await output.finalize();
  return new File([target.buffer], "mix.mp4", { lastModified: 12000, type: "video/mp4" });
}

test("MP4 conversion keeps the highest-resolution PCM track and its original samples", async (t) => {
  let bytes = new Uint8Array();
  let removed = 0;
  const directory = {
    getFileHandle: async () => ({
      createWritable: async () => new WritableStream({
        write({ position, data }) {
          if (position + data.length > bytes.length) {
            const grown = new Uint8Array(position + data.length);
            grown.set(bytes);
            bytes = grown;
          }
          bytes.set(data, position);
        }
      }),
      getFile: async () => new File([bytes], "temporary.wav")
    }),
    async removeEntry() { removed++; }
  };
  Object.defineProperty(navigator, "storage", { configurable: true, value: { getDirectory: async () => directory } });
  t.after(() => { delete navigator.storage; });

  const samples = Uint8Array.of(1, 7, 4, 2, 89, 29, 3, 74, 91, 4, 8, 132);
  const mp4 = await makeMp4([
    { codec: "pcm-s16", sampleRate: 48000, channels: 1, samples: new Uint8Array(4), bytesPerFrame: 2 },
    { codec: "pcm-s24", sampleRate: 96000, channels: 2, samples, bytesPerFrame: 6 }
  ]);
  const result = await convertMp4ToWav(mp4, new AbortController().signal, () => {});
  try {
    assert.equal(result.file.name, "mix.wav");
    assert.equal(result.file.type, "audio/wav");
    assert.equal(result.file.lastModified, mp4.lastModified);
    const saved = new Uint8Array(await result.file.arrayBuffer());
    const info = wavInfo(saved);
    assert.equal(info.sampleRate, 96000);
    assert.equal(info.channels, 2);
    assert.equal(info.bits, 24);
    assert.deepEqual(saved.slice(info.dataOffset, info.dataOffset + info.dataSize), samples);
  } finally {
    await result.dispose();
  }
  assert.equal(removed, 1);
});
