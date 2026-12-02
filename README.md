# NeuroSurge

In NeuroSurge, the control for a shoulder is a patch on a virtual brain. Rest the pointer on that patch to move the arm. Switch to the outside view and watch the player and mirror bodies show the same movement from different angles. Full and Lite use the same controls.

Penfield and Boldrey mapped movements evoked by stimulating the surface of the human brain. The Z-Anatomy atlas provides some of the muscle shapes used here. NeuroSurge makes a simplified motor map playable. Its electrical effects show which virtual parts the game activated. [Original motor-mapping study](https://doi.org/10.1093/brain/60.4.389) · [Z-Anatomy source models](https://github.com/LluisV/Z-Anatomy/tree/6c7f9016bd5899ac8edafd31b9900c151df42ed6/Resources/Models/FBX) · [Anatomy sources and credits](ASSET-ATTRIBUTION-INDEX.md)

## Start here

### [Play Classic Full](https://eliminatenoise.github.io/NeuroSurge/scene/example/preview.html)

Open the game in your browser with the standard 3D files.

### [Play Classic Lite](https://eliminatenoise.github.io/NeuroSurge/scene/example/preview.html?edition=lite)

Play the same game with smaller downloads.

### [Learn the controls](#player-guides)

Find the controls for a keyboard, mouse or touchscreen.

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

[Download Lite for offline play](https://github.com/eliminatenoise/NeuroSurge/releases/download/repository-method-guides-20261202/NeuroSurge-Lite.zip)

[Desktop launchers](https://eliminatenoise.github.io/NeuroSurge/START.html)

[Game menu](https://eliminatenoise.github.io/NeuroSurge/)

1. [Download the repository ZIP](https://github.com/eliminatenoise/NeuroSurge/archive/refs/heads/main.zip) and extract it.
2. Open a terminal in the extracted folder. With Node.js 18 or later installed, run `node serve-local.mjs`.
3. Open the printed address in your browser. Select **Play Classic Full** or **Play Classic Lite**. Leave the terminal open while you play.

[Windows, macOS and Linux Lite launchers](lite/README.md) · [Desktop bookmarks for the hosted game](START.html)

## Scope and reuse

The brain signals, muscle responses and movements are simulated. The game uses a simplified map of movement areas. It does not read anyone’s brain or measure muscle force.

Project code is CC0. The BodyParts3D anatomy is CC BY 4.0, Z-Anatomy derivatives are CC BY-SA 4.0 and Three.js is MIT. The [asset attribution index](ASSET-ATTRIBUTION-INDEX.md) lists the original sources and terms. The [previous Full and Lite trial](https://github.com/eliminatenoise/NeuroSurge/tree/786d60f39c3a046dcb9f65eb856113bbca20942c) remains in Git history.

## More ways to play

The classic game starts with the brain map and moves the body. The separate Movement mirror preview can also start with a visible point on your body and use its tracked position as an input. A camera pose tool estimates the positions of visible body landmarks from images. This preview lets you use a tracked point in the game and replay a saved take. [MediaPipe Pose Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker)

[Play Full with camera](https://eliminatenoise.github.io/NeuroTranslation/previews/neurosurge/scene/example/preview.html) · [Play Lite with camera](https://eliminatenoise.github.io/NeuroTranslation/previews/neurosurge/scene/example/preview.html?edition=lite)

[Download Full with camera](https://github.com/eliminatenoise/NeuroTranslation/releases/download/neurosurge-camera-touch-20261202/NeuroSurge-Full.zip) · [Download Lite with camera](https://github.com/eliminatenoise/NeuroTranslation/releases/download/neurosurge-camera-touch-20261202/NeuroSurge-Lite.zip)

Each Movement mirror ZIP includes desktop launchers and the camera tracker for offline play.

[Movement mirror menu](https://eliminatenoise.github.io/NeuroTranslation/previews/neurosurge/)

**[Open the NeuroSurge dashboard](https://eliminatenoise.github.io/NeuroTranslation/projects/?project=neurosurge)**

[Technical index](https://eliminatenoise.github.io/NeuroTranslation/projects/technical.html?project=neurosurge)

[Camera forecast study](https://eliminatenoise.github.io/NeuroTranslation/previews/camera-forecast-study/)

[![Open the NeuroSurge dashboard. The motor strip sits above the player and mirror bodies.](media/game-view.webp)](https://eliminatenoise.github.io/NeuroTranslation/projects/?project=neurosurge)

[Machine-readable resources (JSON)](https://eliminatenoise.github.io/NeuroSurge/agent-resources.json)
