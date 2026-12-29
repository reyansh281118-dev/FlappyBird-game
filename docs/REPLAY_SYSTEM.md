# Replay System 2.0

## How it works
The game is deterministic from its start state and its inputs, so a replay stores those (not video, not positions):
start snapshot, settings, screen size, random-generator states, and every outside input tagged with a simulation tick.
Playback runs the real game code again on a private canvas.

* **Fixed step:** the main game now runs in 1/60 s ticks (the timing the original has on a 60 Hz screen).
  Faster screens are drawn between the last two ticks.
* **Snapshots** every 3 s: seeking restores the nearest earlier one and simulates forward.
* **Checksums** every 1 s and at the end: a replay that drifts shows a warning naming the time.
* The replay engine never writes scores, statistics, coins or medals.

Files in `js/replay/`: events (constants), recorder, snapshots, engine, player, camera, serializer, validator,
storage, analytics, highlights, exporter, ui. Styles: `css/replay.css`.

### Changes to existing files
| File | Change |
|---|---|
| modes.js | Reverse Gravity flip times use a recorded random state |
| ability.js | effect split into `FB.Ability.apply` so replays can trigger it |
| levels.js, juice.js, shop.js | also act inside the replay engine; crash particles exposed as `FB.Juice.burst` |
| clips.js | exports the format list; `save` accepts a file name and share text |
| menu.js, menu.css | Replays tile, Watch Replay button, `FB.Menu.register`, smaller home tiles to fit seven |
| main.js, index.html | load and start the replay modules |
| tools/make_ui.py | Replays button art |

## Replay file format (version 2)
`.fbreplay.json` is UTF-8 JSON; `.fbreplay` is the same JSON gzip-compressed. Import detects which.
`crc` is a checksum against damage, not a signature: a skilled person can forge a replay.

| Field | Meaning |
|---|---|
| magic, format, id | `FBREPLAY`, 2, unique id |
| gameVersion, physics, world, features | compatibility: game version, hash of physics constants, world rules version, required features |
| meta | title, score, duration and survival (ticks), date, mode, sky, skin, level, bot/assisted/interrupted/favourite flags |
| setup | screen width, height, insets, all settings, custom level, pipe seed, start snapshot |
| inputs | `[tick, code, ...]`: 0 flap, 1 flap inside the step (autopilot), 2 start, 3 ability, 4 resize, 5 settings, 6 step length |
| events | `{t, k}` with k = pipe, pass, near, score, mile, record, life, power, combo, crash |
| track | bird height (0-1000) 20 times a second, for the altitude graph |
| snaps, hashes | `[tick, state]` and `[tick, checksum]` |
| marks | bookmarks `{t, name}` |
| end, stats | final tick, score and checksum; distances |

**Compatibility:** newer formats and unknown features or worlds are rejected with a message. `FB.Replay.migrations`
holds converters for older formats (none yet: this is the first released format). If the physics constants differ,
the replay stays in the library with its statistics but playback is turned off. **If you change game rules in code,
raise `WORLD_VERSION` (or `PHYSICS_VERSION`) in replay-events.js**; code changes are not detected automatically.

Recordings made with the old SAVE CLIP feature were never stored, so there is nothing to migrate.

## Library
IndexedDB `flappybird.replays`. Defaults: 100 replays and 50 MB; the oldest replay that is neither a favourite nor a
personal best goes first. An unfinished round is saved every 5 s and when the app is hidden, and recovered at the next
start. Without IndexedDB the library lives in memory and says so. The game's Backup button now includes all replays (favourites and bookmarks too), and Restore adds back any that are missing.

## Features in the viewer and library
* **Race this replay** (viewer): a round on the replay's own course (same pipe sequence, laid out for your screen) with the replay's bird as a ghost and its score beside yours. Nothing is saved from a race.
* **Slow-motion crash replay:** off by default; switch on in Replays > Storage. After a crash the viewer opens on the last 2.5 s at 0.25x; Back skips it.
* **Share last 15 s:** Export screen, and a Share button on personal-best cards: a small 480p clip with score, watermark and sound.
* **Replay of the day:** at the top of the library; picks one of your five highest-scoring replays, changing at local midnight.
* **Backup:** `FB.Backup` carries the replays as `replays: [base64 of compact files]` in the backup JSON. Older backup files without it still restore.

## Limits
* Rounds already played before this update have no replay.
* Weather, particles and some effects are decoration: they can look different in playback.
* Video export runs in real time (a 30 s clip takes about 30 s) and needs MediaRecorder with canvas capture. It records game sound effects, not music, and only into the video: nothing plays out loud while it records.
* There is no collectible system in the game, so there are no collectible markers. Power-ups are the bird
  abilities, extra lives and mode stages.
* Sharing is by file. Nothing is uploaded.

## Test results (2026-12-15, headless desktop Chrome)
Run with `sh tools/replay-tests/run_all.sh` (Python Playwright and Google Chrome).

| Suite | Result | Covers |
|---|---|---|
| Determinism | 15/15 | every visible world mode: end state, score, up to 12 random seeks |
| Features | 12/12 | abilities, resize, settings change, pause, extras, hold to flap, custom level |
| Screens | 30/30 | library, search, sort, favourite, rename, delete, player controls, speeds, touch drag, highlights, export, import, bad files, video |
| Robustness | 8/8 | 20 minute round, interrupted round, storage limit, recorder failure, recording off, no IndexedDB |
| Real input | 6/6 | touch taps through the normal game loop, Save Clip, 30/60/90/120 Hz frame rates |
| Race | 6 | same course as the replay, same course on 4 screen sizes, nothing saved, ends at Home |
| Backup, sound, extras | 11 | backup and restore round trip, audio track in exported video, slow-motion crash replay, share clip, replay of the day |

Old features: with the built-in bot (level Perfect, 14 rounds) the original and new builds averaged the same score
(about 58, the time cap being 59), and one flap rises the same 73.1 px. Menu screens opened alike in both.

## Performance
Desktop Chrome, so a phone will be several times slower in absolute terms.
* A game frame took about 0.3-0.4 ms with recording on and off alike.
* Over 10 minutes of play, 1-2 frames out of 36,000 took 8-10 ms with recording on (0 with it off).
* A 20 minute round is about 120 KB stored; verifying all of it took under 0.2 s; a seek a few ms.
* A 40 s replay: about 43 KB as JSON, 8 KB compressed. Copying a 10 minute draft takes about 3 ms.

## Android compatibility report
**Not tested on a real phone or in Android WebView.** Everything above ran in desktop Chrome with phone-sized,
touch-enabled viewports. From reading the APK wrapper and the code:

| Item | Expectation |
|---|---|
| IndexedDB | DOM storage is enabled in the wrapper; should persist |
| Saving files and video | the wrapper turns blob downloads into a native save; should work, please check |
| Sharing | the wrapper shims `navigator.share` for one file; please check |
| Import | the wrapper has a file chooser; please check |
| Video export | depends on the phone's WebView; the screen says so if unsupported |
| Compact files | need Chrome/WebView 80+; otherwise only JSON is offered and compact files cannot be imported |
| Back button | screens use the game's existing back handling |
| Pull to refresh | the APK has it **on**: a downward swipe in a list could reload the app. Turn it off in the APK builder |

Check on the phone: play and watch a round; drag the timeline; rotate; switch apps mid-round and back;
close and reopen the app; export a video; save, share and import a replay file.
