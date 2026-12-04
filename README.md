# Country Wheel

A spin-the-wheel country picker for an Instagram Reel series. It exports a 5-second 1080×1920 MP4 with sound. You chroma-key it over your own footage.

- 199 entries: the 193 UN members, plus Vatican City, Palestine, Taiwan, Kosovo, Hong Kong and Puerto Rico.
- Flags sit on a kraft cardboard wheel with a thin rim and a little globe in the middle. The camera starts on the whole wheel and zooms in on the pointer.
- The wheel lands at 4.0s and cuts to a full-screen world map. Countries still to do are light grey, done ones are dark grey, and the pick is filled in its flag colour while the camera zooms in on it. The flag and name (Comic Sans) sit on top.
- The only sound is the tick of the spin.
- **Land on**: type a country to choose the result, or leave it blank for a random one. **Near miss** makes the wheel only just creep onto it.
- **Mark done** takes a country off future spins. The done list is saved in the browser.
- The background can be magenta key, green key or black.

## Run

```bash
npm install
npm run dev
```

Open http://localhost:5173. Pick a country (or leave it random) and press **Spin** to preview. Press **Export this spin** to download that exact spin as an MP4.

Export uses WebCodecs, so use Chrome or Edge. Audio is AAC when the browser can encode it and Opus otherwise.

## Map

Country shapes come from [Natural Earth](https://www.naturalearthdata.com/) 1:50m (public domain). Natural Earth draws borders by who controls each area; the build script redraws the ones where the UN differs (Crimea with Ukraine, the Golan Heights with Syria, Northern Cyprus with Cyprus, Somaliland with Somalia). `npm run world` rebuilds `src/data/world.json`.

The name uses Comic Sans when the computer has it, and the bundled Comic Neue otherwise.

## Sounds

All sounds are CC0. See [public/sfx/CREDITS.md](public/sfx/CREDITS.md).
