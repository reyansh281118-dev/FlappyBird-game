# Flappy Bird – HTML5 port of the Android project (FlappyB64bitAndroid 1.5.6)

A port of the game logic in `GameView` (MainActivity.java) to plain HTML5 Canvas / JavaScript, using the
**original sprites, atlas, fonts and sound files** from the Android project. No libraries, no backend, works offline.

## Run
* **Easiest:** double-click `index.html` (works from `file://`; the game then uses the embedded copy of the assets in `js/assets-data.js`).
* **Or serve the folder:** `python3 -m http.server 8000` and open http://localhost:8000 (loads `assets/` directly). Recommended for phones (host it on any static server).
* If you change anything in `assets/`, run `python3 tools/build_assets.py` to regenerate `js/assets-data.js`.

## Controls
Click / tap / **Space** / **Arrow Up** to flap. **Enter** or Space presses Play / OK on menus. **P**, **Esc** or right-click pauses; any tap resumes.
The page never scrolls or zooms while playing.

## Android → JavaScript mapping
| Android | JavaScript |
|---|---|
| `GearslogoActivity` (1 s `gears.png`) | splash in `index.html` / `main.js` |
| `GameView` fields, `applyLayout`, `rescaleWorld`, `resetGame`, `applyTuning`, pipes, `update*`, `checkCollisions`, `gameOver` | `js/game.js` (same method names) |
| `GameView.onDraw` and `draw*` | `js/renderer.js` |
| `onTouchEvent` / `onKeyDown` | `js/input.js` |
| `class Pipe`, `Pipe.Kit` | `js/pipe.js` |
| `extractBitmapsFromAtlas` (exact `(int)(c*1024)` offsets), pipe tint matrix, hue matrix | `js/assets.js` |
| `SoundPool` + `res/raw/*.ogg` | `js/audio.js` (Web Audio) |
| `SettingsActivity.DEFAULT_*`, `SharedPreferences` | `js/constants.js`, `js/settings.js` (localStorage) |
| `SettingsActivity` (+ `SettingsPreviewView`) | `js/ui.js`, `css/settings.css`, `js/preview.js` (same dark UI, tabs, rows, search, Classic feel, saved setups, About; LIVE preview = silent second game engine) |
| Score board Activity | `js/ui.js` `openScores()` (local only) |

Preserved at default settings: 120-fps-normalised physics (gravity 0.10, flap −3.2, pipe speed 1.1 per frame × `scale = height/512`),
frame delta clamped to 1/30 s, bird bob/wing timing, pipe gap (2.2 × bird height), spacing (0.68 × background width), even gap placement,
the four-rectangle pipe collision with 10 % bird hitbox padding, score when the pipe's right edge passes the bird, medals at 10/20/30/40,
count-up score panel with NEW label and sparkle, crash flash, panel slide, restart/transition fades, random bird colour and day/night each round.

## Differences from the Android app (please read)
* **Not ported:** online leaderboard / Firebase, coins, shop, daily challenges, replay recording, weather (rain/storm/lightning and their sounds), golden pipes,
  upside-down / reverse / jetpack / drunk / autopilot modes, motion blur, fixed-step "original motion" and the Classic-feel preset, anti-cheat. The Score button opens a *local* board instead.
* **Settings:** the real SettingsActivity layout is reproduced. Rows for features the web engine does not have are left out: weather/lightning, golden pipes, motion blur, drunk/jetpack/upside-down/reverse, fixed-step timing, replays, online leaderboard + Flight Coins (needs a server), key re-binding, vibration sub-options, activity log.
* **Web additions (js/extras.js):** Display tab (color filter, brightness, contrast, color strength, color shift, scanlines, vignette), HUD tab (score size/opacity, score popups, medal progress, flap counter, round timer, gap guide), Rounds tab (auto restart + delay, practice mode, milestone flash + interval), Wind (strength, gust speed) in Physics, Tools tab (fullscreen, fullscreen on first tap, screenshot, your stats), Autopilot, frame rate limit.
* **More web additions (batch 2):** blur, tint + strength, fog, spotlight + size, flash on score; HUD layout/readouts (best, session best, round number, flap rate, clock, height, bird speed, score position, readout side/color/size, gap-guide and progress-bar styling); round time limit, score goal, safe start, bonus pipes, death slow motion, milestone/popup colors and sound; Feel tab (slow motion, tempo wobble, flap cooldown, hold to flap); sound pitch + per-sound switches; vibration strength / on points; System tab (score in tab title, ask before leaving, keep screen awake, speak score, settings size, reduce motion, reset session).
* **Achievements (js/achievements.js, Settings > Medals and the Score screen):** First 10, Score 25 / 50 / 100, and 10 games in a row without quitting (leaving the page or hiding the tab mid-round breaks the streak). Each unlocks a medal with an in-game toast. Nothing unlocks with cheats, practice mode, autopilot or changed scoring on. Progress is kept in localStorage.
* **Hard mode (Settings > Modes, or All > Start here):** fixed rules (your gameplay settings are ignored and greyed out), pipe gap 0.7x, game speed 1.1x, two pipes = one point, "HARD" label, and a separate high score.
* **Web additions:** the on-screen pause button is on by default (Android: off), and a "Round stats" line (how you died, flaps, time) shows above the Game Over panel; turn it off in Settings > Screen > On screen.
* Browser equivalents: vibration uses `navigator.vibrate` (not the Android haptic patterns); the Rate button opens the project URL in a new tab; sparkle glow is a canvas gradient approximating `BlurMaskFilter`.
* JavaScript uses 64-bit floats where Java uses 32-bit, and `java.util.Random` is replaced by a seedable PRNG, so pipe sequences are not identical to Android for the same seed.
* `assets/sounds/*.mp3` are conversions of the original `.ogg` files, used only by browsers that cannot decode Ogg Vorbis.

## Tested (headless Chromium via Playwright, desktop http, desktop file://, emulated 390×780 touch phone)
startup/splash, home screen, Play button, Get Ready, tap-to-start, bird movement, pipe generation, scoring (reached 4–5 points with an autopilot driving real input),
pipe/ground collision, game over panel, best-score saving, OK restart, sound triggers (29 effects played, none failed to load), touch input, zero console errors / failed requests.
Not tested: real Android/iOS devices, Safari, audible sound quality, pixel-for-pixel comparison with the Android app.

## Skins, environment and statistics (web-port additions)

- **Skins** (Settings > Skins): 15 bird skins. Four are free, eleven are unlocked by medals (see the Medals tab). Tap a skin to watch it in the LIVE card, then "Use skin". "Default" keeps your Bird tab settings. A skin is a preset of the existing bird colour/tint/rainbow/ghost/trail settings.
- **Environment** (Settings > World > Environment): time of day (Settings / Day / Sunset / Night / Cycle - a smooth day, sunset, night loop using the cycle length), weather (Rain, Snow, Storm with lightning, amount and wind), and backdrop colour themes (Desert, Arctic, Forest, Candy, Mono). Weather and time of day apply when a new round starts. Lightning is off with "Reduce motion". The Weather medal needs a score of 10 with weather on.
- **Stats** (Settings > Stats): games, pipes passed, points, average, play time, flaps, personal records (best, best Hard mode, longest round, most pipes/flaps, last-10 average), how rounds ended, and a score-history graph (last 10 / 30 / all, with average line and best marker). Saved in localStorage; practice-mode rounds are not counted. Not tested on real phones; checked in desktop Chromium only.

### Bird species with abilities
Besides the colour skins there are 10 real species with their own sprites (`assets/images/<name>bird-{upflap,midflap,downflap}.png`, drawn by `tools/make_species.py`; run `tools/build_assets.py` afterwards to refresh the file:// copies): Dove, Duck, Owl, Penguin, Eagle, Hummingbird, Parrot, Crow, Toucan, Phoenix. Each has a small ability (e.g. Dove falls slower, Eagle flaps harder, Hummingbird is tiny, Owl shows the gap guide, Penguin slows the pipes). Abilities are ignored in Hard mode. Dove and Duck are free; the rest unlock with medals. A skin takes effect on the next round.

## Menu, screens and UI art (assets/ui)
- **Art**: 80 PNGs drawn by `tools/make_ui.py` (re-run it to rebuild): `assets/ui/buttons/{navigation,gameplay,collection,environment,statistics,settings,achievements}`, `icons`, `indicators`, `panels`. 2x resolution, transparent, one style. Hover, pressed, disabled and selected states are CSS (`css/menu.css`), not separate images.
- **Home** (`js/menu.js`): best score, sound toggle, settings shortcut, Play under the bird, bottom bar with Birds, World, Stats, Medals, Settings.
- **Screens**: Bird Collection (live preview, Previous/Next, Equip/Equipped/Locked, tap the preview to enlarge, rarity and real unlock requirement), World & Environment (live preview; Day, Sunset, Night, Sunrise, Cycle; Clear, Rain, Snow, Storm, Cloudy; Apply), Statistics (cards, history with paging, graphs, records, confirmed reset), Achievements (progress, View details, Claim reward equips the reward bird).
- **Gameplay**: Pause button top-right; pause menu (Resume, Restart, Home); game over keeps the original panel with Restart, Home, Stats buttons.
- Skins, environment, statistics and medals were moved out of Settings. Settings keeps all its other pages and saved values.
- Generated but not placed (the Settings screen already has its own controls, there is no music in the game): reset/save/import/export/search/expand/collapse buttons, Select Bird, Select Environment, Unlock, Continue, Retry, Achievement Details, and the music, haptics, weather, graphics, accessibility, display, performance icons.
- Tested in desktop and phone-size Chromium and from file://. Not tested on real phones.

## Worlds (game modes)
Classic is the default. Press **Worlds** on the home bar (or the "WORLD:" chip under Play) to pick another world, then Play. Each world below locks the gameplay settings to their defaults (like Hard mode), has its own best score, and is recorded in Statistics (history shows the world name, Records shows each world's best). Abilities of bird skins are off in these worlds.
- **Hard** (existing): tighter pipes, 2 pipes = 1 point.
- **Nightmare**: night + storm, small circle of light, fog, tighter gaps, pipes start moving at 4 points.
- **Survival**: a new stage every 5 points (faster pipes, smaller gaps, to stage 12), with a STAGE banner.
- **Time Attack**: 60 seconds and 2 extra lives; the round ends when the timer reaches zero. Medals are not awarded (timed rounds).
- **Reverse Gravity**: gravity flips every 6-10 seconds (first flip after 8 s) with a red flash warning 1.2 s before.
- **Precision**: narrow gaps, slightly heavier bird, "PERFECT" and STREAK counter for passing through the middle of the gap.
- **Boss Challenge**: 4 phases (Gatekeeper, Warden, Titan, Final Form) at 0/10/20/30 points with growing speed, smaller gaps and moving pipes; reach 40 to win.
New art: `assets/ui/buttons/navigation/worlds_button.png` and `assets/ui/buttons/worlds/*` (one tile per world, Select/Selected). The old "World" home button is now called **Sky** (time of day and weather).

### Weather rendering
Rain and snow are two seamless textures (`assets/images/weather_rain.png`, `weather_snow.png`, drawn by `tools/make_weather.py`) scrolled in 1-3 layers (amount slider picks the layer count and strength, wind slants and pushes them). No particles, so the screen is full of rain or snow and stays smooth. Cloudy still uses a few drifting clouds.

## Core game, progression and Android (web-port additions)

**Core**
- `js/music.js`: a short looping tune made with Web Audio (no audio file). Music toggle on the home screen and in Settings > Sound (with a volume slider). It is quieter on menus, paused, and silent when the tab is hidden.
- Help screen ("?" on the home screen): goal, controls, worlds, progression, and install instructions.

**Progression** (`js/progress.js`, saved in `localStorage` key `flappybird.progress.v1`)
- XP and levels: each finished round gives XP (score x3 + pipes + 5; x1.5 in Hard and Worlds). Level N needs 100 + 50(N-1) XP.
- Coins: about 1 per point (x1.5 in Hard/Worlds), level-up bonus 25 x level, medal claims (50/100/200/400 for bronze/silver/gold/platinum), daily challenges (30-80).
- Three daily challenges, the same for everyone on a given date (score in one game, pipes or games, finish a round in a given world). Shown on the Medals screen, claimed with the claim button.
- Spend coins in the Bird Collection to unlock a locked bird early (150/300/600/1200 by medal tier). The achievement still unlocks it for free.
- Nothing is earned with practice mode, autopilot, no-clip, score multiplier, slow time, bonus lives or other assists.

**Android / PWA**
- `manifest.webmanifest`, icons in `assets/icons`, and `sw.js` (offline cache of every file). Needs http(s), not `file://` (the game itself still runs from `file://`).
- Install button in the Help screen when the browser offers it; fullscreen, portrait.
- Back button: closes dialogs, screens and Settings; pauses and resumes during play; leaves the app only from the home screen.
- Share button on game over (system share sheet, or copies to the clipboard).
- Regenerate icons, manifest and service worker with `python3 tools/make_pwa.py` after changing any file.

**Not tested:** only desktop Chromium (including a phone-sized window and offline mode). It has not been run on a real Android phone or installed from Chrome there.

## Audit (latest round)
Checked automatically in desktop Chromium:
- All 166 settings: every one rejects invalid values (NaN, null, objects, huge numbers, wrong types) without throwing or changing type; a changed value survives a reload.
- Every setting has a control (Settings, Environment screen or Worlds screen) and is read by game code.
- Hiding the tab while playing pauses the game and silences the music; stats are saved on hide; no console errors; no broken images; works offline and from `file://`.

**No APK was built.** This environment has no Android SDK and no network access, so an APK could not be built or installed here. The project is a web app; to make an APK, wrap this folder with Capacitor or Bubblewrap (TWA) on a machine with the Android SDK, or install it from Chrome as a PWA.

## More worlds
Four more worlds on the Worlds screen (each with its own best score and button art): **Sunset Cruise** (wide gaps, slow pipes), **Frozen Peaks** (snow, floaty bird, tighter gaps), **Speed Run** (very fast, wide gaps) and **Cloud Float** (low gravity, cloudy sky). They change settings only, like the other fixed-rule worlds. Tested in desktop Chromium: settings applied, rounds ran, best scores saved, no broken images.

## Bot (js/bot.js)
A real bot that plays the game, not a god mode. Turn it on with the robot button on the home screen (or press **B**), or with the Bot button in the pause menu; press Play and watch. The chip next to the button cycles the level (Rookie, Pro, Perfect). Settings > Tools > Bot has the level, "Show bot plan" and "Bot restarts itself".

How it works: each frame it reads what a player sees (bird height and speed, the next pipes, the ground, the current world's gravity and flap strength, moving pipes) and **simulates the game's own physics ahead** (up to 1.7 s). A beam search over "flap / don't flap" keeps only paths that avoid the pipes and ground and stay near the middle of the gaps, then it presses the same flap a player presses. The dotted line on screen is the path it has planned. It handles moving pipes and flipping gravity.
- Rookie: plans every frame like the others, but misjudges its height by a few pixels, sometimes flaps a frame or two late, rarely skips a flap and looks only 1 s ahead.
- Pro: small misjudgements and late flaps, looks 1.5 s ahead.
- Perfect: exact, looks 2.3 s ahead.

Bot rounds never count: no best score, statistics, XP, coins, medals or daily progress. The bot keeps its own best per level (shown on the home chip).

Results (desktop Chromium, 60 fps, up to 90 s per run, one run each): Perfect and Pro survived the whole run in Classic, Precision, Zen, Float and Speed Run; Perfect reached 48 in Survival (died at the hardest stages), 16 in Hard, 52 in Ice, and 12 to 20 in Nightmare and Boss, where pipes swing up and down very fast. Rookie usually dies within 3 to 15 pipes. These are single runs, not averages.

**Gap fix found by the bot:** with the old Hard (0.7) and Precision (0.62) gap sizes, the flap arc left a safe timing window of only 5 px and 1 px, which no player or bot could hit reliably. Hard is now 0.8 and Precision 0.78 (windows of about 22 px and 28 px). They are still the tightest worlds.

Update: Perfect now looks 2.3 s ahead with a wider search, and it thinks less on a slow phone (it measures how long planning takes and narrows the search, so the game never stutters). In 60 s test runs (3 to 4 runs per world) Perfect was alive at the end in Precision (38 points), Survival (48) and Hard (23 on most runs), and scored 4 to 14 in Nightmare, whose fast swinging pipes are the one world it still struggles in. A wider search was tried that also kept "odd" paths, and it did worse, so it was removed.

## The bot learns
After every crash the bot remembers what went wrong and keeps it between sessions (`flappybird.bot.brain.v1`):
- **Per world:** it records whether it hit the top or bottom of a gap or the ground, and leaves a little more room next time in that world. After long clean runs it relaxes again.
- **Practice:** Rookie gets steadier, reacts faster and looks further ahead over its first 40 rounds (Pro improves a little; Perfect is already at its limit). The home chip shows how many rounds it has played at the current level.
- Settings > Tools > Bot > "Forget what the bot learned" clears the memory.

Test (desktop Chromium, one set of 40 Rookie rounds in Classic): average score 2.8 over the first 10 rounds and 8.6 over the last 10. The memory survived a reload. This is one run, not an average.

## Bot update: about 5x better Rookie
Rookie used to decide only every 0.16 s, which is too coarse for the gap timing (the safe flap window is only about 0.1 s), so it died after about 3 pipes. All levels now plan every frame and differ in how exact they are. Fresh Rookie (no practice), average score in 40-second runs: about 3 before, about 14 to 18 now in Classic, Survival and Reverse Gravity (8 runs each). Pro averages about 20 to 22 and Perfect about 24 to 25 in the same 40 seconds (the most that fits), and 14 in Hard (2 pipes per point). In the 40-round learning test the first 10 rounds averaged 15.0 (was 2.8) and the last 10 averaged 19.4 (was 8.6). Learning can now add at most a small safety margin, because a big margin made the gaps too small to fly through.

## Bot update: relaxed gap-keeping
The bot used to try to stay exactly in the middle of every gap, which wastes flaps when pipes swing. It now treats the middle half of a gap as fine and only pays for drifting toward the edges. Perfect, 60-second runs, 4 per world: Boss 15.8 to about 20 to 21, Nightmare 10 to about 12 to 13, Survival and Classic still reach the time limit (48 and 38). Hard varied between 14 and 23 across batches, so no clear change there. A wider search (beam 128, 2.8 s) gave about the same, so it was not kept. Nightmare's fastest pipes may simply be unwinnable.

## Extra effects (js/juice.js)
New game-feel effects drawn on the canvas, no image files: white puffs behind the bird when it flaps, gold sparkles for every point, a feather burst when it crashes, and confetti when you beat your best score. Settings > Screen > Effects > "Extra effects" turns them off; "Reduce motion" turns them off too. Bot rounds show them as well. Tested in desktop Chromium: particles appear on flap and crash, none appear with Reduce motion, no console errors. Not measured: frame rate on a phone.

## Bot update: planning is 3x cheaper
The bot's planner was rewritten to do less work per frame (the allowed height band for every future moment is computed once, no per-step allocations, numeric lookup keys, and the plan line is only built when "Show bot plan" is on). Measured in desktop Chromium, average time per frame at Perfect: 4.9 ms before, 1.5 ms now (Pro 1.4 to 0.9 ms). That matters on phones, where the bot narrows its search when planning is slow. Scores were the same within run-to-run noise (60-second runs, 4 per world: Classic 38, Survival 47, Hard 23, Boss 17.5, Nightmare 12.5). It also now models the moving-pipe speed-ups that happen at score tiers, which did not change the scores.

Honest limit: in Classic, Survival and Hard the Perfect bot already lasts as long as the test runs, so a "4x higher score" cannot be shown there. In Nightmare and Boss, planning farther ahead (4 s) or searching wider did not help, so those worlds are limited by their fast-swinging pipes, not by the bot's foresight.

## Round-up: racing, abilities, daily run, controller, cards
- **Ghost** (js/ghost.js): a see-through bird flies your best round of the current world (Settings > Tools > Racing). Saved per world.
- **Race the bot** (home chip "RACE" or Settings): a bot bird, using the Bot level, flies the same pipes beside you with its own score ("BOT 8  YOU 8"). It does not change your scoring.
- **Daily Run** (Worlds): the same pipe layout for everyone on the same date, with its own best score per day. Also new worlds: **Deep Sea** and **Windy Canyon**.
- **Two new birds**, Spoonbill and Bat (new sprites, unlocked by the Games and Steady medals, or with coins).
- **Bird abilities** (js/ability.js): a button (star, bottom-left), the E or Shift key, or gamepad X. Shrink (smaller hitbox 2.5 s), Hover (low gravity 2 s) or Slow time (world at 60% for 2 s), chosen by the bird (skin id mod 3). One use every 15 s, Classic only.
- **Music per world** (js/music.js): four tunes (classic, fast, calm, dark) chosen by the world, and a calm tune on the home screen. Also fixes a bug where turning music off and on again stayed silent.
- **Gamepad** (js/gamepad.js): A flap/play/restart, X ability, B back, Start pause, Select restart, stick or D-pad scrolls menus. Settings > "gamepad" toggle.
- **Score card** (js/card.js): the share button now shares a score picture (if the phone's share sheet accepts files, otherwise the text), and a new button saves it as a PNG.
- The statistics screen already had score-history graphs (last 30 games, last 10, and all games), so no new graph was added.

Tested in desktop Chromium: daily layout identical on repeat, ghost saved after a round, rival bird scores, all three abilities apply and restore, new worlds and birds load without broken images, controller actions with a mocked pad, card PNG download, no console errors. Not tested: a real gamepad, the share sheet with images, or any of this on a real phone.

Ghost quick toggle: the pause menu has a purple Ghost button. It shows the action it will do ("Ghost off" while the ghost is on, "Ghost on" while it is off) and takes effect straight away. The same switch is in Settings > Tools > Racing.

## Coin shop (js/shop.js, Shop chip on the home screen)
Spend coins on cosmetics only; nothing changes scoring or difficulty.
- **Trails** (behind the bird): Flame 100, Frost 150, Hearts 200, Stardust 300, Rainbow 500.
- **Sparkles** (when you score): Bubblegum 60, Electric 90, Emerald 120, Prism 200.
- **Crash bursts**: Confetti 80, Snowpuff 120, Bubbles 150, Explosion 180.
Buying asks for confirmation and equips the item. Ownership is saved with your progress (`shop:<category>:<id>`), the equipped items in `flappybird.shop.v1` (included in Backup/Restore). Effects follow "Extra effects" and "Reduce motion" like the other effects. Tested in desktop and phone-size Chromium: too-expensive purchases are refused, buying deducts coins and equips, choices survive a reload, trails render, no console errors. Not tested on a real phone.


## Journey, Challenge a friend and Replay clips
- **Journey** (js/story.js, JOURNEY chip on the home screen): 12 levels, each a world plus a goal score (First Flight, Getting Steady, Golden Hour, Head in the Clouds, Cold Snap, Down Deep, Need for Speed, Canyon Gusts, Thread the Needle, Upside Down, Hold On, The Final Boss). Three stars per level (goal, 1.5x, 2x). A star opens the next level. 25 coins for a first clear, 15 per new star. The goal shows on screen; game over says what you earned and offers NEXT LEVEL. Going home ends the level and restores the world you had chosen. Practice and bot rounds never count. Saved in `flappybird.story.v1`.
- **Challenge a friend** (js/challenge.js): the share button and CHALLENGE A FRIEND on the game-over screen send a link like `index.html?ch=18v7lga.23.classic` (pipe seed . score . world). Opening it asks to accept; you then get the exact same pipes in that world, a CHALLENGE chip on the home screen (tap to leave), and a result on game over (beat / tied / N short). First win of a challenge pays 25 coins. No server: it is all in the link, so it needs the game hosted somewhere your friend can open (a link to a `file://` copy only works on your own computer).
- **Replay clips** (js/clips.js): every round is recorded from the canvas (no sound) and SAVE CLIP on the game-over screen opens the share sheet with the video, or downloads it (.webm, or .mp4 on Safari). Only the game is in the video, not the menus. Kept in memory for the page visit. Settings > Screen > Replay clips turns it off (recording uses a little extra battery). Rounds longer than 90 s keep their last part.
Backup/Restore now includes the Journey progress and the challenge wins.

Tested in desktop and phone-size Chromium (390x780 and 360x640): journey levels, locking, stars and coins, NEXT LEVEL, clip recorded (valid .webm, 530 KB for a 5 s round) and downloaded, challenge link round trip with identical pipes across two fresh loads, lose/tie/win messages, bad links rejected, no console errors. Not tested: a real phone, the share sheet with a video file, Safari.

## Level Editor (js/levels.js + screens in js/menu.js; LEVEL EDITOR chip on the home screen)
Design your own course, save it, share it, and challenge friends on it.
- **Custom pipe placement:** every pipe's gap height is set by hand. Tap or drag a pipe on the strip, or use the arrow, UP/DOWN, ADD PIPE, INSERT and REMOVE buttons (3 to 60 pipes). RANDOM, WAVE and CENTER fill the course quickly. Pipes that need a climb the bird probably cannot make are drawn red; FIX STEEP lowers them (a rough physics estimate, not a guarantee).
- **Gap and speed controls:** sliders for gap size (60-180%), pipe speed (60-180%) and distance between pipes (70-160%). The strip previews the real gap size.
- **Save, load and share:** SAVE / SAVE AS NEW keep up to 50 levels on the device (`flappybird.levels.v1`, included in Backup/Restore); the editor remembers your unsaved draft. My Levels lists them with PLAY, EDIT, SHARE and DELETE (tap twice), plus 3 example levels. SHARE sends a link such as `index.html?lv=1.150.120.110.so0gc88cgkoss.Test%20Course%201`; IMPORT accepts a pasted link. Links are validated, so a bad or tampered one is rejected.
- **Custom level challenges:** a level round ends with LEVEL COMPLETE and your time when the last pipe is passed. The share button on that game-over screen adds your result (`&by=`); your friend sees "They finished in 21.3 s / reached 4 of 13 pipes. Can you beat that?", plays the exact same pipes, and gets a verdict (faster, farther, tied, short). First finishers are compared by time, others by pipes passed. TEST PLAY runs a level without saving a result, and EDIT LEVEL on the game-over screen jumps back into the editor.
- **Fairness:** level rounds use fixed rules (pipes do not move; your own gravity, hitbox and similar tweaks are replaced by the defaults; the ghost is off) and never pay coins or XP or change your Classic best, so an easy level cannot be farmed.
Tested in phone-size Chromium: pipes land exactly where the level says, dragging and sliders change only what they should, save/reload/import, a shared link produces identical pipes on a fresh page, challenge verdicts, bad links rejected, no console errors. Not tested on a real phone. Like Challenge links, shared level links need the game hosted at a web address your friend can open.

## Performance: Settings > Screen > Picture quality
The game's main cost is painting the canvas (on a 3x phone screen that is about 2.7 million pixels per frame; JavaScript is under 1% of the time). Picture quality sets how many pixels are drawn: **Balanced** (default, 1.5x), **Fast** (1x), **Good** (2x) or **Sharp** (up to 3x, the old behaviour). Measured in Chromium with the CPU slowed 4x on a 3x screen: Sharp 15 fps, Good 29, Balanced 47, Fast 55. The pause menu's background blur was also removed (blur is expensive on phones). Replay clips cost very little in the same test, but can be turned off in Settings > Screen.

## Replay System 2.0
Deterministic replays with a library, viewer, analysis, highlights and export. See [docs/REPLAY_SYSTEM.md](docs/REPLAY_SYSTEM.md).
The main game now uses a fixed 1/60 s simulation step.


---

# Flappy Bird Ultimate - Extras expansion

The base game above is unchanged. This release adds an offline **Extras** dashboard (main menu button **EXTRAS**) with 19 features,
all running locally: no server, accounts, matchmaking or network sync. Small settings use localStorage; levels, mods, replays, backups
and saves use IndexedDB. See `docs/ARCHITECTURE.md`, `docs/FEATURES.md`, `docs/LIMITATIONS.md`, `docs/INSTALL_AND_ANDROID.md`.

## The 18 required categories (plus Language Center)
Physics Lab, World Generator, Campaign Center, Local Multiplayer, Tournament Center, AI Laboratory, Level Editor, Bird Collection,
Weather Laboratory, Replay Studio, Modding Center, Challenges Center, Achievement Center, Statistics Center, Audio Studio,
Accessibility Center, Save Manager, Developer Tools.
Every feature is one implementation with two entry points: its Extras panel and a compact block (or the same panel) on its normal
game screen. Settings-based ones appear under Settings > Labs.

## Measure the code
`python3 tools/loc_report.py` counts meaningful lines (no blanks, comment-only lines, generated asset data, service worker or docs).
Latest measurement: about 15,800. The 20,000 target was not reached.

## Run all tests
`sh tools/x-tests/run_all.sh` (needs Python Playwright and Chrome). In the browser, Extras > Developer Tools > Tests runs the unit suites.

### Added later: Goals and Coach
Goals (Extras, Progress; also on Journey) lets you set targets for a round, a day or a week. Coach (Extras, Progress; also on Statistics) reads your round history and gives advice plus a Skill Trainer drill plan. Other late additions: Controls Center, Skill Trainer, Profile Center, Hall of Fame, Help Center, Look Studio, Duel Arena, and Campaign chapters 7-9 (44 missions in total).
