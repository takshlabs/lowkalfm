# Soundroom visuals

Select the flower button next to Settings to see the pattern across the full room. Use the arrows or select a name. Press Escape or select × to return to the player. You can also select a pattern in **Settings → Visuals**.

**Auto** starts with a pattern based on the mix ID. After 68 seconds of visible playback it looks for a sharp rise in the selected frequencies. It starts the next pattern on that rise or after 75 seconds. A change takes two seconds. Select a pattern to keep it across mixes and visits in this browser. Select **Auto** to release it. If browser storage is off, the choice lasts for this visit.

## Patterns

- **Lacquer** shows rotating highlights on record grooves. Each radius samples a frequency band.
- **Strata** stacks ridges. Different bands lift each ridge.
- **Iris** turns two sets of petals in opposite directions.
- **Pollen** moves five layers of grains. Each grain responds to a frequency band.
- **Fold** lights triangular faces separately.
- **Swell** traces the edges between moving cells.
- **Silk** draws seven ribbons. Different bands control their widths.
- **Moiré** moves two overlapping circular prints.
- **Relief** stacks the last 64 spectrum rows in perspective. Bass starts on the left.
- **Echo** draws the latest frequencies near the centre. Older sounds move outwards.
- **Sand** concentrates grains along the nodes of two moving wave patterns.
- **Orbit** bends four strands around an opening. Sound history changes their shape.
- **Liquid** keeps the original noise field.

Each pattern uses the mix colours. One WebGL canvas draws the active pattern. During a change it blends two patterns. If a new shader fails, the room uses Liquid. If WebGL stops, the room shows a static background.

## Optional Sketch Tools workflow

The production player runs on its own. The following commands are for the author of a visual. Use a terminal with Codex and a network connection.

1. Run `sh scripts/sketch-tools.sh check` to inspect the temporary MCP configuration. This checks the local configuration only.
2. Run `sh scripts/sketch-tools.sh login` and complete the Sketch sign-in. Open a separate project at https://tools.sketchdesign.club and approve the connection in Sketch.
3. Run `sh scripts/sketch-tools.sh studio`. Check the scene preview before making changes. For example, map bass to a radial displacement and high frequencies to grain density. Use the Sketch editor to save or export.
4. For a live Soundroom version, implement the approved mapping in `patterns.js`. Use `spectrum(x)` for the current level, `memory(x, age)` for older levels and `hit` for a short accent. Both x and age range from zero to one. Check each result on a phone and a desktop. The site does not load Sketch projects or run external code.

## Controls

- **React to** in **Settings → Visuals** selects all bands, bass, mids or highs. The choice stays in the browser. It changes the visual input only. The waterfall and the sound stay unchanged. The room stores 64 rows of 48 levels in memory. Changing the selection, a large jump in the playhead, a source change or loss of measured data clears the rows.

- **Cue points:** save a time in the active mix, name it, return to it, or remove it. Cues stay in the current browser and are stored by mix.
- **Spectrum waterfall:** a rolling history of 48 measured frequency bands from about 30 Hz to 16 kHz. It runs only while the settings dialog is visible and a direct audio source exposes samples.
- **Playback level:** the existing player's volume control.
- **Intensity:** how strongly measured audio changes the active pattern.
- **Pause visuals:** holds a still frame without pausing the mix.


All patterns work with each playback source. Measured bass modulates the liquid flow, mids change its detail, and highs change highlights. Pointer influence switches off while measured audio controls the shader, and returns when audio is paused or unavailable. The system starts with a still frame when the device requests reduced motion. In this state, manual changes are immediate and Auto does not advance. The waterfall can work while the shader is paused or WebGL is unavailable.

## Audio data

`AudioProvider` remains the only playback authority. `lib/audio-analysis.ts` measures bass (20–250 Hz), mids (250–2,000 Hz), highs (2,000–16,000 Hz), waveform RMS, and 48 logarithmic frequency bands. It sends bounded values to the visible, same-origin Soundroom at up to 30 updates per second. It stops sampling when the tab is hidden. The visual renderer is also limited to about 30 frames per second and caps its pixel dimensions.

The analyser uses the existing audio element. It does not start another player, use a microphone, record audio, or upload audio data. Audio has one output path. The settings page no longer offers EQ controls.

Known CORS-enabled sources are the site origin, the Sanity file CDN, and Lowkal's audio Worker. Other URLs retain normal media playback without being routed into Web Audio. CORS is set before the audio URL is assigned.

## Embedded-player boundary

A YouTube iframe does not expose its decoded audio to the Web Audio API. The patterns use ambient motion and pointer response when measured frequency data is unavailable. The status reads **Ambient motion**, not **Audio reactive**. The waterfall does not simulate an audio signal. Cue points and playback level remain usable.

Source-independent, beat-matched playback for those mixes needs an analysis timeline made from the matching master audio. This release does not generate such timelines or claim that ambient movement is beat-matched. A master for another recording must not be substituted.

## Checks

Run `npm run check`. This runs lint, type checks, the production build, and Node tests.

Browser checks must include direct-audio playback and waterfall movement, YouTube's unavailable state, cue save/rename/seek/remove after a reload and mix change, pause and seek, pointer suppression during measured audio, reduced motion, phone settings bounds, keyboard dialog controls, and WebGL context loss. Verify the production origin: the Sanity project can reject localhost requests even when production CORS works.

## Spectrum waveform

Soundroom and the compact and expanded site players show one detailed waveform on a transparent surface, with no legend. Narrow rounded bars show combined measured band energy, with RMS aggregation and a power display curve that brings out changes in dense mixes. There is no smoothing across displayed intervals. A mint, rose, and lavender gradient shows the shape; the played portion is brighter. A time ruler labels the start and end times, with major divisions and smaller ticks between them. Its spacing adapts to the duration and screen width. The cursor marks the current playback time. The shape remains fixed during playback and respects reduced motion without a separate animation loop.

Version 2 waveform data contains 2,048 measured intervals from the full WAV master. First-order crossovers separate bass and mids at 250 Hz and mids and highs at 2,000 Hz. A 20 Hz high-pass removes DC. The bands show RMS energy on one shared scale; each band is not normalized separately. These filters overlap near their crossover frequencies. The display is a recording overview, not a spectrum analyser.

Drag to preview a time and release to seek once. Keyboard controls retain five-second steps, Shift for 30-second steps, Home, and End. The seek area is at least 44 px high. Source changes cancel the old data request. Legacy peak data stays neutral. Missing, malformed, or unavailable data retains a progress control. YouTube does not show invented frequency data. AudioProvider remains the playback authority.
