# Country Wheel

A spin-the-wheel country picker for an Instagram Reel series. It exports a 6-second 1080×1920 MP4 with sound. You chroma-key it over your own footage.

- 199 entries: the 193 UN members, plus Vatican City, Palestine, Taiwan, Kosovo, Hong Kong and Puerto Rico.
- Flags sit on solid red, blue, yellow and green slices. The camera starts on the whole wheel and zooms in on the pointer.
- The wheel lands at about 4.5s. The winning flag then pops out with a sunburst and confetti, and a regional instrument plays.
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

## Sounds

All sounds are CC0. See [public/sfx/CREDITS.md](public/sfx/CREDITS.md).
