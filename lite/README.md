# NeuroSurge Lite

Press **F** or tap **Command box** while playing to type one simulated movement.

[Play Lite](index.html) · [Play Full](../) · [Technical guide](technical.html) · [Simple guide](simple.html)

Full and Lite use the same gameplay code for aiming, joint movements, object carrying, the mirror and tutorial. Both identify the same 611 anatomical structures and use the same joint rig. The five Lite packs contain 349,454 triangles. The five standard packs contain 1,048,620. The five anatomy packs, index and rig total 4,205,636 bytes in Lite and 5,995,969 bytes in Full. These totals cover anatomy assets only. On phones, Full and Lite size the game image to the viewport in CSS pixels multiplied by the device pixel ratio. Auto and Low use coarser anatomical meshes. The software renderer draws depth-tested, flat-shaded triangles. Lightweight WebGL uses a smaller outline mask. If the browser identifies its WebGL renderer as software, the game uses its native-resolution Canvas renderer. High adds mesh detail at the same screen resolution. On iPhones, iPads and devices reporting 4 GB of memory or less, the default software renderer draws the same game with simpler lighting and textures. The graphics menu also offers lightweight WebGL.

## Offline play

[Download the Lite game](https://github.com/eliminatenoise/NeuroSurge/releases/download/classic-command-box-20261205/NeuroSurge-Lite.zip) and extract the ZIP. With Node.js 18 or later installed, open the Windows or macOS launcher in the `lite` folder. On Linux, run `sh "Play NeuroSurge Lite on Linux.sh"` from that folder. You can also run `node lite/launch.mjs` from the extracted game's root folder. Choose **Play NeuroSurge Lite** in the browser. The terminal prints the local address and stays open while you play. Press **Ctrl+C** there when you finish.

The [credits](../CREDITS-AND-LICENCES.md) and [original asset terms](../ASSET-ATTRIBUTION-INDEX.md) apply to the lower-detail meshes. The [Movement mirror preview](https://eliminatenoise.github.io/NeuroTranslation/previews/neurosurge/) also has an edition with camera tracking, forecasts and recorded movements.
