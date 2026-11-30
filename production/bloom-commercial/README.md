# Bloom launch commercial

The commercial runs for 55 seconds at 1920×1080. The editable cut and audio cue sheet live in `edit.mjs`. Canvas scene drawing and motion are in `timeline.mjs`. `assets.json` records the source of every image and the captured controls for each pillar. All footage and fonts needed for the current render are included.

## Render

Use Node 24 or later, Playwright with Chromium installed, and FFmpeg with either VideoToolbox or libx264. The renderer uses the npm exec cache when Playwright is absent from local dependencies. Set `BLOOM_PLAYWRIGHT_PATH` or `BLOOM_CHROMIUM_PATH` to select an installation explicitly.

```sh
node production/bloom-commercial/render.mjs
node production/bloom-commercial/verify.mjs
```

The renderer benchmarks the composition through FFmpeg before selecting 60 FPS at 30 rendered and encoded frames per second or higher. Use `--benchmark` to run that test alone. Use `--stills /tmp/bloom-stills` to review the beat frames or `--output /path/to/clip.mp4` to render to a different location. For a looping Canvas preview, serve this directory on loopback and open `composition.html?play`. For an individual frame, pass `?t=18.54`.

`sound.mjs` synthesizes the stereo effects directly from the cue sheet. To render the effects by themselves, run `node production/bloom-commercial/sound.mjs /tmp/bloom-sfx.wav`.

## Recapture

The native iPhone shots use the reviewed simulator screenshots listed in the manifest. The app displayed **Focus blocking is off**. The cross-device shot uses the current Expo layouts at desktop and mobile widths. The four pillar sequences are screen captures of the actual controls and their resulting views. The isolated Personal Mode fixture supplies synthetic app data and blocks external requests. The homepage shot uses the local Next.js production build.

From the repository root, export the real app against the fixture endpoint.

```sh
EXPO_NO_DOTENV=1 EXPO_NO_TELEMETRY=1 \
  EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:19649 \
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=bloom-commercial-local-fixture \
  ./node_modules/.bin/expo export --platform web --output-dir /tmp/bloom-commercial-expo
```

In `website/`, run `npm run build` and then `npm run start -- --port 19650`. With that loopback server running, regenerate the footage and its manifest.

```sh
node production/bloom-commercial/capture.mjs \
  --expo /tmp/bloom-commercial-expo --site http://127.0.0.1:19650
```

## Studio cut

The Studio cut uses a faster notification sequence, a brighter Bloom reveal, closer camera moves on the pillar interactions, and a short AI Study Tutor example. The tutor shot was captured through Bloom's real Ask control with a synthetic question and a fixture-generated reply. The video labels the conversation as illustrative.

```sh
node production/bloom-commercial/capture-tutor.mjs /tmp/bloom-commercial-expo
node production/bloom-commercial/render.mjs --studio
node production/bloom-commercial/verify.mjs --studio
```

The Studio render writes `bloom-commercial-studio.mp4`. Add `studio` to the preview query string to see the alternate cut. Use `studio&play` for looping playback.
