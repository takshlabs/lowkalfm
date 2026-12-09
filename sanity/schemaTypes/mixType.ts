import { defineArrayMember, defineField, defineType } from "sanity";
import { MixDurationInput } from "@/sanity/components/MixDurationInput";
import { CueTracklistInput } from "@/sanity/components/CueTracklistInput";
import { AudioMasterInput } from "@/sanity/components/AudioMasterInput";
import { getYouTubeVideoUrl } from "@/lib/audio-source";
import { validateAudioMaster } from "@/lib/audio-upload";

export const mixType = defineType({
  name: "mix",
  title: "Mix",
  type: "document",
  groups: [
    { name: "identity", title: "Mix", default: true },
    { name: "playback", title: "Playback" },
    { name: "visuals", title: "Visuals" },
    { name: "placement", title: "Placement" },
    { name: "tracklist", title: "Tracklist" }
  ],
  fields: [
    defineField({ name: "title", title: "Mix title", type: "string", group: "identity", validation: (rule) => rule.required() }),
    defineField({
      name: "slug",
      title: "Public share URL",
      type: "slug",
      group: "identity",
      options: { source: "title", maxLength: 96 },
      description: "Edit this to set the end of the public link: lowkalfm.in/listen/archive/this-value. Keep it stable after sharing. Publish and deploy Lowkal after a change so social previews use the new URL.",
      validation: (rule) => rule.required()
    }),
    defineField({ name: "series", title: "Series or programme label", type: "string", group: "identity", validation: (rule) => rule.required() }),
    defineField({
      name: "format",
      title: "Format",
      type: "string",
      group: "identity",
      options: { list: [
        { title: "FM volume", value: "volume" },
        { title: "Live set", value: "liveSet" },
        { title: "Full session", value: "fullSession" }
      ], layout: "radio" },
      initialValue: "volume",
      validation: (rule) => rule.required()
    }),
    defineField({ name: "artists", title: "Artists", type: "array", group: "identity", of: [defineArrayMember({ type: "reference", to: [{ type: "artist" }] })] }),
    defineField({ name: "artistDisplayName", title: "Artist line override", type: "string", group: "identity", description: "Use this for a B2B or multi-artist credit. Leave it empty to use the linked artist names." }),
    defineField({ name: "releaseDate", title: "Release date", type: "date", group: "identity", description: "All set lists show the newest release first. This date controls the order.", validation: (rule) => rule.required() }),
    defineField({ name: "description", title: "Description", type: "text", rows: 5, group: "identity" }),
    defineField({ name: "genres", title: "Genres", type: "array", group: "identity", of: [defineArrayMember({ type: "string" })], options: { layout: "tags" } }),
    defineField({ name: "artwork", title: "Artwork", type: "image", group: "identity", options: { hotspot: true }, fields: [defineField({ name: "alt", title: "Description", type: "string" })], validation: (rule) => rule.required() }),
    defineField({ name: "thumbnail", title: "Optional thumbnail", type: "image", group: "identity", description: "Use only when a surface needs a separate crop.", options: { hotspot: true }, fields: [defineField({ name: "alt", title: "Description", type: "string" })] }),
    defineField({
      name: "audio",
      title: "Audio",
      type: "object",
      group: "playback",
      description: "Upload the original WAV or FLAC, or extract a WAV from an MP4. Publish the mix to prepare its CDN delivery and waveform.",
      fields: [
        defineField({
          name: "master",
          title: "Audio master",
          type: "file",
          options: { accept: "audio/wav,audio/x-wav,.wav,audio/flac,audio/x-flac,.flac" },
          fields: [
            defineField({ name: "r2Key", type: "string", hidden: true }),
            defineField({ name: "r2Id", type: "string", hidden: true }),
            defineField({ name: "filename", type: "string", hidden: true }),
            defineField({ name: "size", type: "number", hidden: true }),
            defineField({ name: "url", type: "url", hidden: true }),
            defineField({ name: "duration", type: "number", hidden: true })
          ],
          components: { input: AudioMasterInput },
          validation: (rule) => rule.custom(validateAudioMaster),
          description: "Use a FLAC or WAV master if available. For MP4, Studio extracts audio at the source sample rate and channel count. Compressed audio such as AAC is saved as 32-bit float WAV. Quality is limited by the source."
        }),
        defineField({
          name: "startOffset",
          title: "Start playback at (seconds)",
          type: "number",
          initialValue: 0,
          validation: (rule) => rule.min(0),
          description: "Start playback at this point to skip leading silence. Use 0 to play the complete file."
        }),
        defineField({
          name: "deliveryUrl",
          title: "CDN delivery URL",
          type: "url",
          readOnly: true,
          description: "Set automatically after the audio master is copied to the audio CDN."
        }),
        defineField({
          name: "peaksUrl",
          title: "Waveform peak data URL",
          type: "url",
          readOnly: true,
          description: "Set automatically for WAV masters. For FLAC masters, run the audio:peaks command after the CDN copy is complete. Both formats use the same waveform display."
        }),
        defineField({
          name: "sourceAssetId",
          title: "Source asset ID",
          type: "string",
          readOnly: true,
          hidden: true
        }),
        defineField({
          name: "syncedAt",
          title: "Last CDN sync",
          type: "datetime",
          readOnly: true
        })
      ]
    }),
    defineField({
      name: "externalUrl",
      title: "YouTube audio source",
      type: "url",
      group: "playback",
      description: "Use this only for a mix that streams from YouTube. Do not add it to a mix with a Cloudflare audio file.",
      validation: (rule) => rule.uri({ scheme: ["http", "https"], allowRelative: false }).custom((value) => (
        !value || getYouTubeVideoUrl(value) ? true : "Enter a valid YouTube video link."
      ))
    }),
    defineField({
      name: "youtubeVideoUrl",
      title: "YouTube video link",
      type: "url",
      group: "playback",
      description: "Display link for the mini player and Soundroom. If this is the only source on an older published mix, Lowkal uses it as the YouTube playback source. Use YouTube audio source for new mixes.",
      validation: (rule) => rule.uri({ scheme: ["http", "https"], allowRelative: false }).custom((value) => (
        !value || getYouTubeVideoUrl(value) ? true : "Enter a valid YouTube video link."
      ))
    }),
    defineField({
      name: "duration",
      title: "Duration in seconds",
      type: "number",
      group: "playback",
      readOnly: true,
      description: "Taken from the uploaded audio master. You do not enter this value.",
      validation: (rule) => rule.integer().positive(),
      components: { input: MixDurationInput }
    }),
    defineField({
      name: "shaderMoodPrompt",
      title: "Shader mood prompt",
      type: "text",
      rows: 3,
      group: "visuals",
      description: "Describe the setting, time, energy, and color mood. Example: Daytime electronic music in a green garden city with warm yellow light. Leave this empty to use the title and genres.",
      validation: (rule) => rule.max(280).warning("Keep the prompt below 280 characters.")
    }),
    defineField({ name: "published", title: "Published", type: "boolean", group: "placement", initialValue: false }),
    defineField({
      name: "parked",
      title: "Park this mix",
      type: "boolean",
      group: "placement",
      initialValue: false,
      description: "Hide this published mix from all public Lowkal listen surfaces. It stays in the CMS and can be restored at any time."
    }),
    defineField({ name: "featured", title: "Featured mix", type: "boolean", group: "placement", initialValue: false }),
    defineField({
      name: "listenCount",
      title: "Historic unique website plays",
      type: "number",
      group: "placement",
      initialValue: 0,
      validation: (rule) => rule.integer().min(0),
      description: "Use a verified count from before website play records started. Exclude YouTube views and website records already saved by the count service."
    }),
    defineField({ name: "showInPlayer", title: "Available in player", type: "boolean", group: "placement", initialValue: true }),
    defineField({ name: "youtubeViewsMax", title: "YouTube views snapshot", type: "number", group: "placement", hidden: true }),
    defineField({ name: "legacyBaselineMax", title: "Legacy browser count snapshot", type: "number", group: "placement", hidden: true }),
    defineField({ name: "showInSoundroom", title: "Show in Soundroom", type: "boolean", group: "placement", initialValue: true }),
    defineField({ name: "showInArchive", title: "Show in Archive", type: "boolean", group: "placement", initialValue: true }),
    defineField({
      name: "archiveSection",
      title: "Archive section",
      type: "string",
      group: "placement",
      options: { list: [
        { title: "Scene programmes", value: "scene-programmes" },
        { title: "Resident volumes", value: "volumes-residents" },
        { title: "Guest volumes", value: "volumes-guests" }
      ] },
      initialValue: "volumes-guests"
    }),
    defineField({ name: "showOnHome", title: "Show on home", type: "boolean", group: "placement", initialValue: true }),
    defineField({
      name: "tracks",
      title: "Tracklist",
      type: "array",
      group: "tracklist",
      description: "Add tracks in play order. Soundroom shows each track title and artist.",
      components: { input: CueTracklistInput },
      of: [defineArrayMember({
        name: "track",
        title: "Track",
        type: "object",
        fields: [
          defineField({ name: "title", title: "Track title", type: "string", validation: (rule) => rule.required() }),
          defineField({ name: "artist", title: "Track artist", type: "string" })
        ],
        preview: { select: { title: "title", subtitle: "artist" } }
      })]
    })
  ],
  orderings: [
    { title: "Release date, new first", name: "releaseDateDesc", by: [{ field: "releaseDate", direction: "desc" }] },
  ],
  preview: {
    select: { title: "title", series: "series", artist: "artistDisplayName", media: "artwork", published: "published", parked: "parked" },
    prepare: ({ title, series, artist, media, published, parked }) => ({ title, subtitle: `${parked ? "Parked" : published ? "Published" : "Draft"} · ${artist || series}`, media })
  }
});
