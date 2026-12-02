# NeuroSurge player guide · Technical

The motor strip doubles as an input device. Selecting a mapped area triggers a simulated joint action. The player and mirror display the resulting movement. Manual limb controls and the selectable map operate on the same virtual body, so the two views can show the effect of either input.

[Play Full](https://eliminatenoise.github.io/NeuroSurge/scene/example/preview.html) · [Play Lite](https://eliminatenoise.github.io/NeuroSurge/scene/example/preview.html?edition=lite) · [Simple](PLAYER-GUIDE.md)

## Inspect the anatomy

In both renderers, reflected light changes across the body, mirror and brain during play. With the pointer free, its screen position sets a local surface highlight. A touch leaves the highlight briefly visible after release. The lighting changes neither the camera position nor the simulated joint angles. Pause and the device’s reduced-motion setting stop the automatic light. The examination light is a rendering effect. The separate electrical overlay shows unitless simulated activity. Neither measures tissue activity. In browsers with custom text highlights, hovering or pressing marks the individual letter in a game label, control or credit. The original link or control still receives the action.

[Download the offline Lite game](https://github.com/eliminatenoise/NeuroSurge/releases/download/repository-method-guides-20261202/NeuroSurge-Lite.zip). Extract the whole ZIP, then open the launcher for your system from its `lite` folder with Node.js 18 or later installed. Choose **Play NeuroSurge Lite** at the local address. The same inspection controls work there.

## Input and movement

- Start and **Resume** use a free pointer. Drag on empty space to turn the view. **Capture mouse** in the Escape menu enables browser pointer lock, so each mouse movement turns the view. Escape releases it. If the browser declines capture, drag on empty space to keep playing.

- With a free pointer, the pointer picks a motor area. An area the pointer rests on for a tenth of a second triggers its movement, and a click repeats it. A pointer that only crosses an area triggers nothing. The central aiming mark picks instead while the mouse is captured, while the view is dragged, while Space holds or carries something, and after an arrow key until the pointer next moves. Left and Right Arrow step across motor areas. Up and Down Arrow turn the view 3 degrees per press, as a drag does, so in the eye view they also raise or lower the selected limb; a held key steps about three times a second. A scrolling information card keeps Up and Down while it has the focus or was the last thing clicked (the browser scrolls it); a click on the picture gives them back. Space acts at the aim: after an arrow key, at the central mark even with the pointer resting on the picture.
- During play, 1 selects the left arm, 2 the left leg, 3 the right leg and 4 the right arm. W, A, S and D move that limb. In the eye view, a small deliberate pitch change commands shoulder or hip movement within the current joint limits. The aiming cue stays 25% from the top of the screen. The actual wrist or ankle can move away from the cue when the camera moves or the joint reaches its limit.
- Space grips or carries the targeted object. The touch arrow buttons feed the same movement axes as the keyboard. The on-screen Grip button uses the same object selection and grasp rules as Space. Each held control releases when its finger lifts or the browser cancels the contact. Drag an object to turn it or a limb to move its joint. Shift selects the item behind the default target; with nothing behind, Shift changes nothing. While Space grips nothing, or during a limb turn, the pointer still aims and clicks. While Space carries something, a click acts at the pointer, the tip beside the resting pointer names what it presses, and a click never acts on a motor area that a carried mirror body hides. While Space grips, the left hand's finger and thumb movements do not start, and the tip and the information card say that the hand grips instead of naming the movement.
- E switches modes. The eye view rotates about a fixed position. The outside view orbits a fixed point at a constant distance. Each mode has a fixed field of view for the current window size. The camera does not follow the simulated body.
- R changes the information shown. M toggles the detailed electrical map. The normal view has a separate, lower-opacity electrical effect on the cortex and motor strip, with an off switch in Escape settings.
- Press Escape and open **View tutorial** to review its steps or resume or restart the sequence. Markers identify game regions or joints in view.
- In step 4, a vertical look in the eye view starts the measurement. The tutorial advances if the simulated wrist or ankle moves at least 2.5 cm relative to its shoulder or hip within 0.35 seconds of game time. The reference is its position just before the look. Drag on empty space or move the captured pointer. Press **E** to return from the outside view.

When the scene is out of view, the recovery hint offers drag, Left/Right Arrow aiming (and the opposite Up or Down Arrow when the view went mostly up or down) and Escape → Reset brain view. With the brain out of view, the reset restores the initial look. Tutorial and information panels take pointer input, and the Brain ring marks a valid Space pickup.

Extra sharing parameters leave the selected edition intact. The address error panel opens the default game address through **Start the game**. Camera drag suppresses motor-area activation by the aiming mark. With the information visible, the ring in the limb drag step appears when a press at its centre can select the chosen limb. The view recovery message is available at every information level.

In Full and Lite, a finger drag on empty canvas uses the same yaw and pitch controls as a mouse drag. Lift to stop turning. A short tap on a coloured motor area activates on release. Touch cancellation produces no motor activation. A keyboard is still needed for key commands.

## Shared engine and assets

Full and Lite use the same gameplay code for aiming, joint movements, object carrying, the mirror and tutorial. Both identify the same 611 anatomical structures and use the same joint rig. The five Lite packs contain 349,454 triangles. The five standard packs contain 1,048,620. The five anatomy packs, index and rig total 4,205,636 bytes in Lite and 5,995,969 bytes in Full. These totals cover anatomy assets only. On iPhones, iPads and devices reporting 4 GB of memory or less, the default software renderer draws the same game with simpler lighting and textures. The graphics menu also offers lightweight WebGL. [Technical details and launchers](lite/README.md)

The separate Movement mirror preview forecasts the position of an image-tracked point 120 ms ahead in the browser. [Open Movement mirror Lite](https://eliminatenoise.github.io/NeuroTranslation/previews/neurosurge/scene/example/preview.html?edition=lite)

Joint and muscle behaviour approximates the displayed anatomy. The electrical activity is illustrative and unitless. It comes from the simulation and is not a recorded brain signal. [Credits and licences](CREDITS-AND-LICENCES.md).
