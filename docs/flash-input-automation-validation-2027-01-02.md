# Flash keyboard input automation validation — 2027-01-02

## Purpose

Remove manual key-holding from controlled visual reference captures of the original Flash game.

## Method

- Located the running `Adobe Flash Player 32` window by its process main-window title.
- Brought the Flash window to the foreground with Win32 `SetForegroundWindow`.
- Injected an X key-down event and held it for four seconds using Win32 `keybd_event`, then injected key-up.
- Ran `scripts/capture_obs_source.mjs` concurrently against the OBS source `Captura de ventana` (50 frames, 120 ms interval, 1280×720).
- Captures are local under ignored `test-results/`; no binary reference images were committed.

## Evidence

Capture directory: `test-results/megaman-default-x-automated-2027-01-02/`.

- 50 PNG frames were produced and logged with SHA-256 hashes.
- Frames 1–18 show the character before the attack.
- Frame 19 shows the firing pose and muzzle effect.
- Frame 20 shows the Mega Buster projectile in flight.
- Frames 21–22 show the projectile/effect reaching the bushes.
- Later frames return to the idle pose.

This confirms that automated X input reached the original Flash game and triggered Mega Man's default attack while OBS captured the result. It also demonstrates that input injection and OBS capture can be coordinated without requiring the user to hold the key manually.

## Reusable approach

Use Win32 `SetForegroundWindow` to focus the Flash process, `keybd_event` (or `SendInput`) for key-down/key-up, and run the OBS capture process concurrently. Always send key-up in a `finally`/cleanup path in a reusable implementation so a failed capture cannot leave a key logically held.
