# NeuroSurge player guide · Technical

The motor strip doubles as an input device. Selecting a mapped area triggers a simulated joint action. The player and mirror display the resulting movement. Manual limb controls and the selectable map operate on the same virtual body, so the two views can show the effect of either input.

[Play Full](https://eliminatenoise.github.io/NeuroSurge/scene/example/preview.html) · [Play Lite](https://eliminatenoise.github.io/NeuroSurge/scene/example/preview.html?edition=lite) · [Simple](PLAYER-GUIDE.md)

## Type a movement

During play, **F** or the touch **Command box** button pauses the simulation and focuses text entry. Try **Bend my left knee** or **Lift my left small toes** and select **Move**. Classic matches one unambiguous joint action to a name in its motor map. The player and mirror share the resulting pose. Unrecognized text leaves the dialog open with an example. **Cancel** or **Escape** returns to play without queuing the text.

## Gamepad controls

Space starts the grasp on key-down. A short first tap keeps the hold until the next single press is released. Holding the first press ends the grasp on release. A double tap turns each limb once from its current side. Holding the second press for 250 ms starts continuous turns at half speed. Release freezes the current angles. Touch uses separate Grip and Turn buttons. Grip works while held. Turn starts one turn on press and switches to the same half-speed motion after 250 ms.

Classic reads standard-mapped controllers through the browser Gamepad API. It ignores the inner 20% of each stick’s range and scales the remaining travel. The left stick moves the selected limb or carried object. The right stick turns the view. D-pad left and right select a motor area; up and down change the viewing angle. A activates the aimed area, Y switches views, X changes the information display, either bumper selects a limb. The right trigger controls grip. Keyboard Space, touch Grip and the trigger can each hold the same grasp. A grasp that involved the trigger releases when its last owner lifts. A short keyboard-only Space tap keeps its normal tap-to-hold action. Menu or B pauses and resumes. After connecting or returning to the game, centre the sticks and release all buttons and the trigger. If the browser has not detected the controller, press and release a button and return it to neutral.

A right-stick press (R3) drives the same turn phases as the touch Turn button: one turn on press, the half-speed motion once it has been held for 250 ms, and a stop on release or when play stops. In menu mode the D-pad moves keyboard focus through the overlay card's focusable controls (the same list Tab cycles); left and right step a focused select or range input instead. A clicks the focused control, except the Resume or Start button, where A, Menu and B keep resuming play. After any controller input the pause page lists controller buttons; a key press or pointer press restores the keyboard or touch list.

## Move the selected limb

The first-person cursor controls the currently selected limb through the shoulder or hip. Its vertical input moves the joint toward its anatomical limit over an 18° look change in either direction. Horizontal cursor motion steers the limb sideways. W and S move the extremity along its reach. A and D add lateral movement. Opposing keys cancel on their shared axis. During a manual limb command the renderer places the projected wrist or ankle 25% from the top using a vertical image offset. Camera position, focal length and horizontal framing stay independent of that offset. E switches to outside inspection. The Escape menu can restore drag-only look.

A click on a named muscle carries the picked tissue ID through activation. A click on your own limb selects it. Mirror and cortical clicks preserve the existing selection. A represented action takes 180 ms to reach peak contraction and 180 ms to return passively. The return adds no opposing muscle command. A tissue with no represented joint action can be shown locally. Holding Space grasps the hands and toes and can carry the brain or whole mirror body. Cursor motion and WASD position a carried object, and dragging rotates it about its own centre.

## Inspect the anatomy

In both renderers, reflected light changes across the body, mirror and brain during play. With the pointer free, its screen position sets a local surface highlight. A touch leaves the highlight briefly visible after release. The lighting changes neither the camera position nor the simulated joint angles. Pause and the device’s reduced-motion setting stop the automatic light. The examination light is a rendering effect. During ordinary play the active brain region and its corresponding tissue light up together. Their brightness represents unitless simulated activity. In browsers with custom text highlights, hovering or pressing marks the individual letter in a game label, control or credit. The original link or control still receives the action.

[Download the offline Lite game](https://github.com/eliminatenoise/NeuroSurge/releases/download/classic-command-box-20261205/NeuroSurge-Lite.zip). Extract the whole ZIP, then open the launcher for your system from its `lite` folder with Node.js 18 or later installed. Choose **Play NeuroSurge Lite** at the local address. The same inspection controls work there.

## Touch tutorial

On touch, the limb-name buttons select the limb. A vertical slide on empty space in eye view must move its wrist or ankle at least 2.5 cm relative to the joint. The arrow lesson requires movement along both axes. Drag an exposed limb through at least 12 degrees. The touch square marks a point that can select the indicated limb. If it is hidden, use **View** to change the angle.

Hold **Grip**, carry the brain at least 0.2 game metres with the arrows or turn the held brain through at least 0.12 radians, then release. Drag the brain to turn it in the next lesson. Switch **View** for at least one second of game time, then switch back. **Info** cycles the information display. Tap **Skip step** on the card to pass only that step. From the pause menu, choose **View tutorial**, then tap **Skip step**.

## Input and movement

- Start and **Resume** use a free pointer. Move the free pointer to turn the view. Drag on an empty part of the screen when playing by touch. **Capture mouse** in the Escape menu enables browser pointer lock, so each mouse movement turns the view. Escape releases it. If the browser declines capture, use the free pointer to keep playing.

- With a free pointer, the pointer picks a motor area. Click the named area to start its brief contraction. Each new click starts another contraction. The central aiming mark picks instead while the mouse is captured, while the view is dragged, while Space holds or carries something, and after an arrow key until the pointer next moves. Left and Right Arrow step across motor areas. Up and Down Arrow turn the view 3 degrees per press, as a drag does, so in the eye view they also raise or lower the selected limb; a held key steps about three times a second. A scrolling information card keeps Up and Down while it has the focus or was the last thing clicked (the browser scrolls it); a click on the picture gives them back. Space acts at the aim: after an arrow key, at the central mark even with the pointer resting on the picture.
- During play, 1 selects the left arm, 2 the left leg, 3 the right leg and 4 the right arm. W, A, S and D move that limb. In the eye view, a small deliberate pitch change commands shoulder or hip movement within the current joint limits. The aiming cue stays 25% from the top of the screen. The actual wrist or ankle can move away from the cue when the camera moves or the joint reaches its limit.
- Space grips or carries the targeted object. Out and In control reach. Left and Right control the sideways swing. Hold Grip to take the target and release it to let go. Each held control releases when its finger lifts or the browser cancels the contact. Drag an object to turn it or a limb to move its joint. Shift selects the item behind the default target; with nothing behind, Shift changes nothing. While Space grips nothing, or during a limb turn, the pointer still aims and clicks. While Space carries something, a click acts at the pointer, the tip beside the resting pointer names what it presses, and a click never acts on a motor area that a carried mirror body hides. While Space grips, the left hand's finger and thumb movements do not start, and the tip and the information card say that the hand grips instead of naming the movement.
- E switches modes. The eye view rotates about a fixed position. The outside view orbits a fixed point at a constant distance. Each mode has a fixed field of view for the current window size. The camera does not follow the simulated body.
- R changes the information shown. Activating a motor area or muscle highlights its mapped brain region and muscle. The visible connection illustrates the simulated movement mapping.
- Press Escape and open **View tutorial** to review its steps or resume or restart the sequence. Markers identify game regions or joints in view. The first two touch lessons each require a separate tap and release on a brain area that can move a body part. A drag or cancelled touch leaves the lesson in place.
- In step 4, a vertical look in the eye view starts the measurement. The tutorial advances if the simulated wrist or ankle moves at least 2.5 cm relative to its shoulder or hip within 0.35 seconds of game time. The reference is its position just before the look. Drag on empty space or move the captured pointer. Press **E** to return from the outside view.

When the scene is out of view, the recovery hint offers drag, Left/Right Arrow aiming (and the opposite Up or Down Arrow when the view went mostly up or down) and Escape → Reset brain view. With the brain out of view, the reset restores the initial look. Tutorial and information panels take pointer input, and the Brain ring marks a valid Space pickup.

Extra sharing parameters leave the selected edition intact. The address error panel opens the default game address through **Start the game**. Camera drag suppresses motor-area activation by the aiming mark. With the information visible, the ring in the limb drag step appears when a press at its centre can select the chosen limb. The view recovery message is available at every information level.

In Full and Lite, a finger drag on empty canvas uses the same yaw and pitch controls as a mouse drag. Lift to stop turning. A short tap on a coloured motor area activates on release. Touch cancellation produces no motor activation. A keyboard is still needed for key commands.

## Shared engine and assets

Full and Lite draw the same examination room in WebGL and Canvas. The room mesh supplies the background. Object selection and collision use the game’s existing geometry.

Full and Lite use the same gameplay code for aiming, joint movements, object carrying, the mirror and tutorial. Both identify the same 611 anatomical structures and use the same joint rig. The five Lite packs contain 349,454 triangles. The five standard packs contain 1,048,620. The five anatomy packs, index and rig total 4,205,636 bytes in Lite and 5,995,969 bytes in Full. These totals cover anatomy assets only. On phones, Full and Lite size the game image to the viewport in CSS pixels multiplied by the device pixel ratio. Auto and Low use coarser anatomical meshes. The software renderer draws depth-tested, flat-shaded triangles. Lightweight WebGL uses a smaller outline mask. If the browser identifies its WebGL renderer as software, the game uses its native-resolution Canvas renderer. High adds mesh detail at the same screen resolution. On iPhones, iPads and devices reporting 4 GB of memory or less, the default software renderer draws the same game with simpler lighting and textures. The graphics menu also offers lightweight WebGL. [Technical details and launchers](lite/README.md)

The separate Movement mirror preview forecasts the position of an image-tracked point 120 ms ahead in the browser. [Open Movement mirror Lite](https://eliminatenoise.github.io/NeuroTranslation/previews/neurosurge/scene/example/preview.html?edition=lite)

Joint and muscle behaviour approximates the displayed anatomy. The electrical activity is illustrative and unitless. It comes from the simulation and is not a recorded brain signal. [Credits and licences](CREDITS-AND-LICENCES.md).
