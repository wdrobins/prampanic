# M1 First Walk physical-device checklist

**Status:** unperformed. Browser emulation and Playwright evidence do not substitute for this checklist.

Use a supported Android or iPhone with the installed/PWA build and record device/browser/build revision plus pass, fail, or notes for each item.

- [ ] Portrait 390×844-ish layout: title, canvas HUD, mute, pause, and result actions are visible, readable, and reachable with either thumb.
- [ ] Thumb drag: left-side horizontal drag steers; releasing it switches to smooth/slow movement.
- [ ] Multi-touch isolation: a second touch cannot cross-trigger steering, shush, or pram peek.
- [ ] Right-zone shush and pram peek each register once and do not trigger one another.
- [ ] Pointer interruption: incoming call/app switch, browser chrome movement, and pointer cancellation do not leave motion stuck.
- [ ] Double-tap and pinch: game-surface gestures do not cause accidental selection/zoom; normal browser accessibility zoom remains available outside game-owned gestures.
- [ ] Mute lifecycle: Start unlocks audio where supported; mute/unmute works after unlock and persists correctly after refresh.
- [ ] Speaker feedback: placeholder/recorded cues are appropriate and no unexpected looping remains after pause, result, retry, or title.
- [ ] Haptics: supported devices give optional non-blocking feedback; unsupported devices remain playable without errors.
- [ ] Performance: title and First Walk feel responsive at a sustained 60 fps target with no visible input lag or clipping.
- [ ] Portrait layouts: retest 360×640 and 412×915 equivalents, including rotation away and back to portrait.
- [ ] Installation/cache refresh: install PWA, load offline if applicable, then update/refresh to confirm the current shell and assets replace the old cached revision.

Do not mark the M1 candidate as physically verified until a human completes this list on real hardware.
