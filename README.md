# NeuroSurge

[Play Full](https://eliminatenoise.github.io/NeuroTranslation/previews/neurosurge/scene/example/preview.html)　·　[Play Lite](https://eliminatenoise.github.io/NeuroTranslation/previews/neurosurge/scene/example/preview.html?edition=lite)

NeuroSurge is a free browser game that shows which part of the brain moves which part of the body. In most games you press a button and a character moves. Here you click an area of a model brain and the matching body part moves.

Anatomy books often put the brain’s movement map and the muscles on separate pages. The game joins them: you can follow a simulated signal from brain to muscle to movement.

You start in first person, looking over the backs of your hands toward a mirror body. Click the shoulder area on the brain above the mirror. Watch the arm move on your body and on its reflection. Press **E**, or tap **View**, to see the movement from outside.

Full and Lite share the same controls. Lite loads lighter anatomy. Both Play links use lighter graphics on phones.

[Simple player guide](https://eliminatenoise.github.io/NeuroTranslation/previews/neurosurge/PLAYER-GUIDE.html) · [Technical player guide](https://eliminatenoise.github.io/NeuroTranslation/previews/neurosurge/PLAYER-GUIDE-TECHNICAL.html)

Penfield and Boldrey mapped the movements that electrical stimulation evoked at the surface of the human brain. NeuroSurge turns a simplified version of a motor map into game controls. Some of the muscle shapes come from Z-Anatomy. The electrical effects show which parts the game has activated. [Original motor-mapping study](https://doi.org/10.1093/brain/60.4.389) · [Z-Anatomy source models](https://github.com/LluisV/Z-Anatomy/tree/6c7f9016bd5899ac8edafd31b9900c151df42ed6/Resources/Models/FBX) · [Anatomy sources and credits](ASSET-ATTRIBUTION-INDEX.md)

## Play offline

Download [Full](https://eliminatenoise.github.io/NeuroTranslation/previews/neurosurge/download/full/) or [Lite](https://eliminatenoise.github.io/NeuroTranslation/previews/neurosurge/download/lite/) and extract the whole ZIP. With Node.js 18 or later installed, use the launcher for your operating system. The game opens in your browser.

## Movement controls

Press **F** or tap **Command box**, type **Bend my left knee**, then choose **Move**. To use a camera, press **C** or choose **Follow movement**, then **Start camera**. The tracker estimates a point on your body from the video. You can use the point to guide the virtual body or replay a saved take. [Tracking method](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker)

## Scope and reuse

The game simulates brain signals, muscle responses and movement. Its motor map is simplified. A response on screen gives you no measurement of a player’s neural activity or muscle force.

Project code is CC0. The BodyParts3D anatomy is CC BY 4.0, Z-Anatomy derivatives are CC BY-SA 4.0 and Three.js is MIT. The [asset attribution index](ASSET-ATTRIBUTION-INDEX.md) lists the original sources and terms. The [previous Full and Lite trial](https://github.com/eliminatenoise/NeuroSurge/tree/786d60f39c3a046dcb9f65eb856113bbca20942c) remains in Git history.

## Classic edition

This repository also preserves the earlier Classic game. [Play Classic Full](https://eliminatenoise.github.io/NeuroSurge/scene/example/preview.html) · [Play Classic Lite](https://eliminatenoise.github.io/NeuroSurge/scene/example/preview.html?edition=lite) · [Classic player guide](PLAYER-GUIDE.md) · [Classic technical guide](PLAYER-GUIDE-TECHNICAL.md)

To run Classic locally, [download the repository ZIP](https://github.com/eliminatenoise/NeuroSurge/archive/refs/heads/main.zip), extract it and run `node serve-local.mjs` from that folder. Open the printed address and use the Classic links. Leave the terminal open during play. [Other Classic launchers](START.html)

[![Play NeuroSurge from the first-person view. Two forearms frame the mirror body and the motor strip.](media/game-view.webp)](https://eliminatenoise.github.io/NeuroTranslation/previews/neurosurge/scene/example/preview.html)

[Project dashboard](https://eliminatenoise.github.io/NeuroTranslation/projects/?project=neurosurge) · [Camera forecast study](https://eliminatenoise.github.io/NeuroTranslation/previews/camera-forecast-study/) · [Machine-readable resources (JSON)](https://eliminatenoise.github.io/NeuroSurge/agent-resources.json)
