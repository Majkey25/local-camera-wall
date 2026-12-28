# Changelog

## 1.2.6

- Pause camera reads while the local video service catches up. This reduces queued video in memory and avoids reconnecting after short stalls.

## 1.2.5

- Retry a temporary startup failure if you returned to the dashboard while the camera list was loading. Keep a successful first response if the next refresh fails temporarily.

## 1.2.4

* Protect edits and removals when another tab has changed a camera, including a password change. Keep the draft visible until you reload or cancel. Password fields clear after submission.
* Keep the layout saved in another tab when you rename, add or remove a camera.

## 1.2.3

* Keep saved layouts through startup and storage failures. Warn when settings cannot be saved or restored.
* Refresh changed feeds and labels across tabs without interrupting healthy streams during a temporary camera list failure.
* Stop retrying removed cameras and expired sessions. Show how to restart when the video service stops.

## 1.2.2

* Double-click `start.cmd` to open the dashboard, even when it is already running. Startup failures keep the error visible.

## 1.2.1

* Fixed camera feeds getting stuck on **Connecting…** or freezing after playback starts. Each affected feed now reconnects automatically, with longer waits during repeated failures.

## 1.2.0

* Drag a camera by its title bar or video to move it. The live tile follows the pointer until you drop it.
* Resize a camera continuously by dragging its bottom corner. Each tile keeps its video aspect ratio, and saved layouts and encrypted backups retain custom sizes.
* Improved camera controls, playback status indicators, and light and dark themes.

## 1.1.0

* Added encrypted backup and restore for camera accounts, passwords, and display preferences.
* Added system, light, and dark themes, plus English and Czech language preferences.
* Fixed the size slider while dragging and made all three tile sizes distinct in narrow windows.
* Added Windows build, test, and startup checks and a Windows x64 release ZIP with a SHA-256 checksum.

## 1.0.0

* Added local RTSP playback, a draggable and resizable camera wall, and saved layouts.
* Added local browser pairing and Windows DPAPI protection for saved camera passwords.
