import { BlobSource, Conversion, Input, MP4, Output, StreamTarget, WavOutputFormat, type AudioCodec } from "mediabunny";
import { wavInfo } from "./waveform-data.ts";

type WavCodec = "pcm-s16" | "pcm-s24" | "pcm-s32" | "pcm-f32";

function wavCodec(codec: AudioCodec): WavCodec {
  if (codec === "pcm-s32" || codec === "pcm-s32be" || codec === "flac") return "pcm-s32";
  if (codec === "pcm-s24" || codec === "pcm-s24be") return "pcm-s24";
  if (["pcm-u8", "pcm-s8", "pcm-s16", "pcm-s16be"].includes(codec)) return "pcm-s16";
  return "pcm-f32";
}

export async function convertMp4ToWav(source: File, signal: AbortSignal, onProgress: (percent: number) => void) {
  signal.throwIfAborted();
  const input = new Input({ source: new BlobSource(source), formats: [MP4] });
  try {
    const tracks = await input.getAudioTracks();
    if (!tracks.length) throw new Error("This MP4 has no audio track.");
    const candidates = await Promise.all(tracks.map(async (track) => {
      const codec = await track.getCodec();
      if (!codec || !await track.canDecode()) return null;
      const sampleRate = await track.getSampleRate();
      const channels = await track.getNumberOfChannels();
      const lossless = codec.startsWith("pcm-") || codec === "flac" || codec === "truehd";
      const bitrate = tracks.length > 1 ? (await track.computePacketStats(64)).averageBitrate : 0;
      return { track, codec: wavCodec(codec), sampleRate, channels, lossless, bitrate };
    }));
    const best = candidates.filter(candidate => candidate !== null).sort((a, b) =>
      Number(b.lossless) - Number(a.lossless) || b.sampleRate - a.sampleRate || b.channels - a.channels || b.bitrate - a.bitrate
    )[0];
    if (!best) throw new Error("This browser cannot read the MP4 audio. Try Chrome or Edge, or upload the original WAV or FLAC.");
    signal.throwIfAborted();
    if (!navigator.storage?.getDirectory) throw new Error("This browser cannot save the converted audio. Try Chrome or Edge.");

    // Write to browser storage in chunks so long mixes do not need a full WAV in memory.
    const directory = await navigator.storage.getDirectory();
    const temporaryName = `lowkal-conversion-${crypto.randomUUID()}.wav`;
    const handle = await directory.getFileHandle(temporaryName, { create: true });
    const dispose = () => directory.removeEntry(temporaryName).catch(() => {});
    let writable: FileSystemWritableFileStream | undefined;
    try {
      writable = await handle.createWritable();
      const output = new Output({ format: new WavOutputFormat(), target: new StreamTarget(writable, { chunked: true }) });
      const conversion = await Conversion.init({
        input,
        output,
        audio: track => track.id === best.track.id ? { codec: best.codec } : { discard: true },
        video: { discard: true },
        tags: {},
        showWarnings: false
      });
      if (!conversion.isValid) throw new Error("This MP4 audio could not be converted to WAV.");
      signal.throwIfAborted();
      const cancel = () => { void conversion.cancel().catch(() => {}); };
      signal.addEventListener("abort", cancel, { once: true });
      try {
        conversion.onProgress = progress => onProgress(Math.min(99, Math.floor(progress * 100)));
        await conversion.execute();
        signal.throwIfAborted();
      } finally {
        signal.removeEventListener("abort", cancel);
      }

      const saved = await handle.getFile();
      const info = wavInfo(new Uint8Array(await saved.slice(0, 65536).arrayBuffer()));
      if (!info?.dataSize || info.dataOffset + info.dataSize > saved.size) throw new Error("The MP4 contains no complete audio samples.");
      if (info.sampleRate < 8000 || info.sampleRate > 384000 || !info.channels || info.channels > 32) {
        throw new Error("Lowkal does not support the sample rate or channel count in this MP4.");
      }
      const file = new File([saved], source.name.replace(/\.mp4$/i, ".wav"), { type: "audio/wav", lastModified: source.lastModified });
      return { file, dispose };
    } catch (error) {
      await writable?.abort().catch(() => {});
      await dispose();
      if (error instanceof DOMException && error.name === "QuotaExceededError") {
        throw new Error("There is not enough browser storage to save the WAV. Free some disk space and try again.");
      }
      if (error instanceof Error && /maximum RIFF size/.test(error.message)) {
        throw new Error("The extracted audio exceeds the 4 GB WAV limit. Upload the original FLAC master instead.");
      }
      throw error;
    }
  } finally {
    input.dispose();
  }
}
