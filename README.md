# Jarvis for the web

By [SUKO KUO](https://github.com/kuosuko)

![A gold hologram: a ball of light with rings of data circling it](preview.png)

The J.A.R.V.I.S. hologram from the Mac app, rebuilt in WebGL 2 so it runs in a browser and in Electron on Windows, macOS and Linux. It has no libraries: under 1,000 lines of plain JavaScript, shaders included.

## Look at it

Open `jarvis-orb.html` with a double click. Everything is in that one file. Keys 1 to 8 switch between his states.

## Run it on the desktop

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
npm install
npm start
```

He waits, small and faint, at the top of the screen. **Ctrl+Alt+J** calls him. Press it again when you have finished speaking, and he thinks and answers. Quit from the icon in the notification area.

He never takes a click or the keyboard, so you can work through him.

## Give him a brain

There is no AI in here, and no speech recognition. He reacts to how loud you are, then gives a fixed answer. Put your own assistant into `think()` in `src/overlay.js`:

```js
async function think() {
  const text = await askYourModel();
  return { state: "answered", text };   // or "yes", "no", "failed"
}
```

## Use him in your own page

```js
import { JarvisOrb } from "./src/orb.js";

const orb = new JarvisOrb(document.querySelector("canvas"), { diameter: 172 });
orb.awake = true;           // called: he opens. false: he folds into a small globe after six seconds
orb.state = "listening";    // idle, listening, thinking, answered, yes, no, failed
orb.level = 0.6;            // loudness of whoever is speaking, 0 to 1. Set it every frame
```

Browsers do not load modules from a folder, so serve yours with any web server, or run `npm run build` to put the demo into one file again.

## What is where

| File | What it does |
| --- | --- |
| `src/geometry.js` | Writes the 4,287 strokes of light, the same ones every time |
| `src/motion.js` | How he opens, folds, speeds up and comes to rest |
| `src/shaders.js` | Places, lights and colours each stroke |
| `src/orb.js` | Draws him, and slows down when nothing happens |
| `src/face.js`, `src/pill.js` | The face that spins while he thinks, and the word under the orb |
| `main.js`, `src/overlay.js` | The see-through Electron window |

`npm test` checks the shape and the motion.

## What differs from the Mac app

The word under the orb sits on tinted glass. Apple's Liquid Glass, which bends what is behind it, exists only on Apple systems, and a see-through Electron window cannot blur the desktop.

## Origin

SUKO KUO first made the orb on 25 December 2026 as a native Mac app in Swift and Metal. This web version followed on 31 December 2026.

The source of the Mac app is not public. These are the SHA-256 fingerprints of its drawing code as it was on 31 December 2026, so the original files can be checked against them later:

| File | SHA-256 |
| --- | --- |
| `Hologram.metal` | `55617b9ac2719af3f0a6d7a4b747c62a8088b4786d360f4c556aff91ec8cc7d1` |
| `Hologram.swift` | `165f4cb4fd6f5208d26168cc25bcf6c0ccc59186fb1e2c78e199ad0137f4c20a` |
| `HologramGeometry.swift` | `18c6f19867ace5d427864a406b5ae840d35f48a4165c7a0fe3b61916f89efc5a` |
| `OrbLook.swift` | `dbaedb3213d17229b7d725f949a6cd5468e38f283a9ffe61bcf20f178fa22615` |

## License

Copyright (c) 2026 SUKO KUO. **No agents until 30 June 2027, then plain MIT.**

- People may use, change, share and sell it, as long as the copyright line and the license stay with it.
- Until 30 June 2027, the code may not be given to any AI system: no coding agents, no chat assistants, no training, and no having an AI recreate it from the code, a picture or a video. The only exception is explicit written permission from the author. Connecting your own assistant to the running orb is fine.
- From 1 July 2027, that condition ends by itself and only the MIT License is left.

The full text is in [LICENSE](LICENSE). It is a variant of the idea behind [MITNC](https://github.com/the-shop/mitnc), for every AI system instead of one company's, and with an end date. Until that date it is "source available", not open source in the strict sense. Electron comes with its own license.

This is a fan-made design inspired by J.A.R.V.I.S. from the Iron Man films. It is not connected to or approved by Marvel or Disney.
