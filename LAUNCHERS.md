# Open NeuroSurge

[Play the browser preview](https://eliminatenoise.github.io/NeuroSurge/scene/example/preview.html) or use the [start page and downloads](START.html). The shortcuts below open the hosted game. Replace any older bookmark that points to the former address. [Project source on GitHub](https://github.com/eliminatenoise/NeuroSurge).

For online play, open the game in a browser with JavaScript and an internet connection. Your computer runs the game on its CPU and GPU. Use a standard gamepad, a touchscreen or a keyboard and mouse. Saving a bookmark installs no software, background job or paid service. The bookmark package contains neither game files nor trained models or neural recordings.

| System | File and use |
| --- | --- |
| Windows | Download [NeuroSurge-Windows.url](launchers/NeuroSurge-Windows.url) and double-click the saved file. |
| macOS | Download [NeuroSurge-macOS.webloc](launchers/NeuroSurge-macOS.webloc) and double-click the saved file. |
| Linux | Open [NeuroSurge-Linux.desktop](launchers/NeuroSurge-Linux.desktop) using your desktop's normal launcher handling. |
| All three | Download and extract [NeuroSurge-Launchers.zip](launchers/NeuroSurge-Launchers.zip). Use the file for your system. |

Keep each filename extension. If a bookmark opens as text in the browser, download and extract the ZIP instead. Follow normal OS opening/trust prompts; do not disable system security to open it.

For a Linux application-menu entry, extract the ZIP, open a terminal in that folder and run `sh Install-NeuroSurge-Linux.sh`. The installer writes one per-user entry, opens no browser and prefers the installed Omarchy opener or falls back to xdg-open. An exact older project launcher is backed up and updated. Custom files are preserved. If the installer reports an unrecognized entry, inspect it before deciding whether to remove your own shortcut; it will not replace that file. To uninstall the managed entry, remove `brain2body-neurosurge.desktop` from the location printed by the installer. Downloaded bookmarks can be deleted normally.

The Windows and macOS shortcuts passed file-format checks. Opening them on those systems still needs testing. An earlier Linux shortcut installed and opened successfully. The updated Linux shortcut still needs its own launch test.

These shortcuts open the latest game served at their preview address. The [start page](START.html) lists the game edition. Its signals are simulated and unitless. See [controls and current limits](PREVIEW-NOTES.html) before demonstrating it. For a local copy, download the [repository source ZIP](https://github.com/eliminatenoise/NeuroSurge/archive/refs/heads/main.zip), extract it and open a terminal in the extracted folder containing `serve-local.mjs`. Run `node serve-local.mjs` with Node.js 18 or later and open the HTTP address it prints. Use the repository source ZIP for this route; the launcher ZIP contains bookmarks. That serves files on this computer; opening the HTML directly from disk does not load the modules correctly.
