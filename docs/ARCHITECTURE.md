# Flappy Bird Ultimate - architecture of the `FB.X` expansion

The base game (`js/*.js`, `js/replay/*.js`) is untouched in behaviour. Everything new lives in `js/x/` under one namespace, `FB.X`,
loaded after the base game and before `js/main.js`. The base game patches `FB.Game.prototype` in layers; FB.X adds **one** more layer
(`x/hooks.js`) and every feature plugs into that layer instead of patching the game again.

## Layers (bottom to top)

| File | Role |
|---|---|
| `x/core.js` | utilities (`X.util`), seeded RNG (`X.rng(seed)`), event bus (`X.Bus`), logger (`X.log`), schema validator (`X.Schema`), feature registry (`X.register`), i18n (`X.t`), test registry (`X.Test`), SVG icons (`X.icon`) |
| `x/storage.js` | `X.Store`: versioned+checksummed JSON documents with mirror recovery and migrations, IndexedDB wrapper (`X.Store.db`), save slots, rolling autosave, manual backups, import/export |
| `x/kit.js` | `X.Kit`: DOM UI kit (buttons, sliders, toggles, tabs, tables, charts, modals, toasts) and the stacked full-screen host (`K.push`) with working Back (button, Esc, Android Back) |
| `x/hooks.js` | `X.Hooks` (the single patch of the game), `X.Session`, `X.Pickups` |
| `x/<feature>.js` + `x/<feature>-ui.js` | one logic module and one UI module per feature (below) |
| `x/integrate.js` | standard events, rewards, Settings "Labs" page, cross-feature glue |
| `x/hub.js` | the **Extras** dashboard (search, categories, favourites, recents, availability) and the mounting of feature panels into the base screens |
| `x/boot.js` | called from `main.js` once the game is up |

## One implementation, two entry points

A feature registers itself once:

```js
FB.X.register({ id:'physics', title:'Physics Lab', cat:'Gameplay', icon:'physics', desc:'...', keywords:[...],
  available: function () { return true; },
  panel: function (host, ctx) { /* the full UI; used by Extras */ },
  homes: [ { screen:'Settings', title:'Physics presets', build:function (host) { /* the SAME data, compact UI */ } } ],
  actions: [ { id:'x', label:'Apply Moon gravity', run:function () {} } ] });
```

`panel()` is the only full UI. `homes[].build()` mounts a compact view of the **same state** inside the screen where the feature belongs
(Bird Collection, World & Environment, Worlds, Statistics, Achievements, Level Editor, Journey, Replays, Settings...). Home screens are
matched by their title text (see `hub.js`). Both views read and write the same `X.Store` document through the feature's logic module, and
refresh when `X.Bus` emits `store:change:<ns>`.

## Data and persistence

* Every feature owns one or more `X.Store` namespaces (`X.Store.define('physics', {def:{...}, version:1})`), never raw `localStorage`.
* Big data (levels, mod packs, backups) goes to `X.Store.db` (IndexedDB, memory fallback). Nothing needs a network or a server.
* Rewards use `X.Rewards.grant({coins, xp, tokens})` (in `integrate.js`), which feeds the base game's `FB.Progress` wallet.

## Feeding the game

* `X.Hooks.contribute(id, function (S, game, session) {...}, prio)` changes the settings object `S` for the main game at the start of every
  round and may store data in `S.x.<id>`. `S` is recorded in replays, so replays of FB.X rounds re-simulate identically as long as
  everything that affects the simulation is (a) in `S` / `S.x` and (b) deterministic.
* `X.Hooks.on('forces' | 'preStep' | 'postStep' | 'flap' | 'score' | 'pipe' | 'drawWorld' | 'drawHud' | 'gameover' | 'reset', fn)`.
  Simulation hooks (`forces`, `preStep`, `postStep`, `pipe`, `flap`) must be pure functions of the game state and `S.x`; use the seeded RNG
  (`X.rng(seed)`) kept in a per-game object (reset in `reset`), never `Math.random()`. Drawing hooks must not change the simulation.
* `X.Hooks.layout(id, fn(game, index, cfg) -> 0..1)` chooses gap heights (`S.x.layout = id`, `S.x.layoutCfg = {...}`).
* `X.Pickups.attach(game, pipe, {dx, dy, kind, value})` puts a coin/star/gem/checkpoint on a pipe; `X.Hooks.on('pickup', fn)`.
* `X.Session.play(kind, cfg, data)` starts a round of a given kind (`'campaign' | 'tournament' | 'mp' | 'studio' | 'challenge' | 'worldgen' |
  'ai' | 'practice'`); `X.Session.cfg` is then visible to the contributors. The session ends when the player goes Home (event `session:end`).
* Fixed-rule modes: `X.Hooks.isFixedRules(S)` is true in Hard / Worlds / custom levels. Casual extras (physics profiles, weather modifiers)
  stay out of those unless the session itself asked for them.

## Standard events (`X.Bus`)

`boot`, `round:start {session}`, `round:end {score, cause, seconds, session, pickups, newBest, flaps}`, `pickup {kind, value, id}`,
`session:start`, `session:end`, `store:change:<ns>`, `store:recovered`, `log`, `tests:done`, `profile:change`, `achv:unlock {id}`, plus
feature events named `<feature>:<what>` (`campaign:mission-complete`, `tournament:finished`, `level:saved`, `mp:match-end`, `ai:round`...).

## Public contracts between features (all calls must be guarded: `if (X.Physics) ...`; load order never matters, wire up on `boot`)

* `X.Physics`: `registerProfile(def)`, `profiles()`, `active()`, `setActive(id)`, `applyTo(S, game)`, `simulate(profile, inputs, steps)`.
* `X.World`: `registerBiome(def)`, `biomes()`, `generate({seed, biome, difficulty, length})`, `setConfig(cfg)`, `config()`.
* `X.Weather`: `registerWeather(def)`, `kinds()`, `config()`, `setConfig(cfg)`, `modifiersFor(game)`.
* `X.Profiles`: `list()`, `active()`, `setActive(id)`, `create(spec)`, `recordMatch(m)`, `avatar(profile, size) -> canvas`.
* `X.AI`: `levels`, `personalities`, `registerPersonality(def)`, `attach(game, {level, personality, seed})`, `detach(game)`, `stats()`, `evaluate(opts) -> Promise`.
* `X.Birds`: `registerBird(def)`, `list()`, `current()`, `ability(game)`, `upgrades()`, `cosmetics()`.
* `X.Achv`: `register(def)`, `unlock(id)`, `list()`, `progress(id)`.
* `X.Rewards`: `grant({coins, xp, tokens, items})`.
* `X.Levels2` (Level Studio): `list()`, `get(id)`, `save(level)`, `playLevel(id)`, `validate(level)`, `exportText(id)`, `importText(text)`.
* `X.Mods`: `register(pack)`, `list()`, `enable(id)`, `disable(id)`, `validate(pack)`.
* `X.Audio2`: `setBus(name, gain)`, `profile(name)`, `caption(text)`.
* `X.A11y`: `settings()`, `set(k, v)`, `announce(text)`, `bindings()`.

## Safety

* No `eval`, no `new Function`, no remote code. Mods are data-only JSON validated by `X.Schema` with size limits.
* All imported JSON passes `X.Schema.clean/check` and `X.util.sanitizeText`; `X.util.merge` ignores `__proto__`/`constructor`.
* No external requests are made by any FB.X module. The game works offline (service worker lists every file; `tools/make_pwa.py`).

## Tests

`X.Test.suite(name, fn)` registers in-browser unit/integration tests; each module registers at least one suite. Browser tests live in
`tools/x-tests/*.py` (headless Chrome through Playwright, desktop and 390x780 touch phone). `tools/loc_report.py` measures meaningful lines.
