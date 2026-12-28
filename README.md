# SOLV CARD — Complete Web Project

A mobile-friendly browser audio console. All audio processing happens locally in the browser.

## Project files

- `index.html` — app page and semantic UI.
- `style.css` — full responsive black/gold styling.
- `script.js` — Web Audio engine, controls, playback, microphone, presets and WAV rendering.
- `solv-card.svg` — app icon.
- `manifest.webmanifest` — installable web app metadata.
- `service-worker.js` — basic offline caching.
- `README.md` — setup and usage notes.

## Publish on GitHub Pages

1. Extract the ZIP.
2. Upload **all contents** of this folder to the root of your GitHub repository (not the ZIP itself).
3. In GitHub, open Settings → Pages.
4. Choose Deploy from a branch, select `main` and `/ (root)`, then Save.
5. Open the Pages URL over HTTPS.
6. Keep all files together in the same folder; do not create an `assets` folder.

## Use

1. Open the site and choose an audio file.
2. Press تشغيل, then adjust the Voice Effects, Environment, Equalizer and FX controls.
3. Use SAVE CURRENT to store a preset in this browser.
4. EXPORT WAV renders the selected file with the supported processing chain.
5. MIC INPUT requests microphone permission. MONITOR routes the microphone through the effect chain; use headphones and keep output low to avoid feedback.

## Important technical notes

- The project uses the Web Audio API; supported codecs depend on the browser.
- Microphone access requires HTTPS (GitHub Pages provides HTTPS) and explicit browser permission.
- On iPhone, save a WhatsApp voice note to the Files app, then choose it in SOLV CARD to process that recording. iOS Safari cannot insert browser effects into WhatsApp calls, WhatsApp playback, or the system microphone route.
- Noise Gate is a dynamics gate, not AI noise removal.
- Voice Effects are creative tone/filter presets, not voice cloning or professional formant conversion.
- Room modes use generated impulse responses and are approximate effects, not measured acoustic spaces.
- Browser audio playback and microphone support vary by device and browser. iOS Safari may suspend audio until a user taps a playback control.
- WAV export can use substantial memory for long audio files. Export shorter files if the browser runs out of memory.
- The service worker caches the app shell; audio files selected by the user are not uploaded or cached by the app.
