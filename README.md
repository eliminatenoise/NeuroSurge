# NeuroSurge

Click a shoulder area on the virtual brain to move the corresponding arm. Switch to the outside view to see the same movement on the body you control and on the mirror body. [Play Classic Full](https://eliminatenoise.github.io/NeuroSurge/scene/example/preview.html) or [Play Classic Lite](https://eliminatenoise.github.io/NeuroSurge/scene/example/preview.html?edition=lite).

During play, press **F** or tap **Command box** to type a movement. Type **Bend my left knee**, then choose **Move** to see it on both virtual bodies.

Penfield and Boldrey mapped the movements that electrical stimulation evoked at the surface of the human brain. NeuroSurge turns a simplified version of a motor map into game controls. Some of the muscle shapes come from Z-Anatomy. The electrical effects show which parts the game has activated. [Original motor-mapping study](https://doi.org/10.1093/brain/60.4.389) · [Z-Anatomy source models](https://github.com/LluisV/Z-Anatomy/tree/6c7f9016bd5899ac8edafd31b9900c151df42ed6/Resources/Models/FBX) · [Anatomy sources and credits](ASSET-ATTRIBUTION-INDEX.md)

## Start here

### [Play Classic Full](https://eliminatenoise.github.io/NeuroSurge/scene/example/preview.html)

Choose Full for the standard desktop anatomy.

### [Play Classic Lite](https://eliminatenoise.github.io/NeuroSurge/scene/example/preview.html?edition=lite)

Choose Lite for a smaller anatomy download. Both editions play in the same examination room with the same movements and controls.

### [Learn the controls](#player-guides)

Use the guide for gamepad, keyboard, mouse and touch controls.

## Player guides

[Simple player guide](PLAYER-GUIDE.md)

[Technical player guide](PLAYER-GUIDE-TECHNICAL.md)

[Credits and licences](CREDITS-AND-LICENCES.md)

## Choose an edition

| Edition | Anatomy download | Controls and movement |
| --- | --- | --- |
| Full | Standard anatomy on a desktop | Shared game |
| Lite | Lower-detail anatomy | Shared game |

Phones use the lighter graphics for either Play link. The five Lite anatomy packs contain 349,454 triangles. The standard desktop packs contain 1,048,620. [How the editions work](lite/technical.html)

## Play a local copy

[Download Lite for offline play](https://github.com/eliminatenoise/NeuroSurge/releases/download/classic-command-box-20261205/NeuroSurge-Lite.zip)

[Desktop launchers](https://eliminatenoise.github.io/NeuroSurge/START.html)

[Game menu](https://eliminatenoise.github.io/NeuroSurge/)

1. [Download the repository ZIP](https://github.com/eliminatenoise/NeuroSurge/archive/refs/heads/main.zip) and extract it.
2. Open a terminal in the extracted folder. With Node.js 18 or later installed, run `node serve-local.mjs`.
3. Open the printed address in your browser. Select **Play Classic Full** or **Play Classic Lite**. Leave the terminal open while you play.

[Windows, macOS and Linux Lite launchers](lite/README.md) · [Desktop bookmarks for the hosted game](START.html)

## Scope and reuse

The game simulates brain signals, muscle responses and movement. Its motor map is simplified. A response on screen gives you no measurement of a player’s neural activity or muscle force.

Project code is CC0. The BodyParts3D anatomy is CC BY 4.0, Z-Anatomy derivatives are CC BY-SA 4.0 and Three.js is MIT. The [asset attribution index](ASSET-ATTRIBUTION-INDEX.md) lists the original sources and terms. The [previous Full and Lite trial](https://github.com/eliminatenoise/NeuroSurge/tree/786d60f39c3a046dcb9f65eb856113bbca20942c) remains in Git history.

## More ways to play

In Classic, you aim at the brain map. In Movement mirror, you can move a point on your own body in front of a camera. The tracker estimates the position of that point in the image. Use it to guide the virtual body or replay a saved take. [MediaPipe Pose Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker)

[Play Full with camera](https://eliminatenoise.github.io/NeuroTranslation/previews/neurosurge/scene/example/preview.html) · [Play Lite with camera](https://eliminatenoise.github.io/NeuroTranslation/previews/neurosurge/scene/example/preview.html?edition=lite)

[Download Full with camera](https://eliminatenoise.github.io/NeuroTranslation/previews/neurosurge/download/full/) · [Download Lite with camera](https://eliminatenoise.github.io/NeuroTranslation/previews/neurosurge/download/lite/)

Download either ZIP while online. Once you extract it, the desktop launcher and camera tracker work offline with Node.js 18 or later installed.

[Movement mirror menu](https://eliminatenoise.github.io/NeuroTranslation/previews/neurosurge/)

**[Open the NeuroSurge dashboard](https://eliminatenoise.github.io/NeuroTranslation/projects/?project=neurosurge)**

[Technical index](https://eliminatenoise.github.io/NeuroTranslation/projects/technical.html?project=neurosurge)

[Camera forecast study](https://eliminatenoise.github.io/NeuroTranslation/previews/camera-forecast-study/)

[![Open the NeuroSurge dashboard. The motor strip sits above the player and mirror bodies.](media/game-view.webp)](https://eliminatenoise.github.io/NeuroTranslation/projects/?project=neurosurge)

[Machine-readable resources (JSON)](https://eliminatenoise.github.io/NeuroSurge/agent-resources.json)
