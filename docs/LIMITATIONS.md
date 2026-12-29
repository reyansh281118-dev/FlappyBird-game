# Known limitations (honest report)

- **Code size target missed.** The brief asks for 20,000 meaningful lines. `tools/loc_report.py` measures about 15,800 (4,200 short). No padding was added to close the gap.
- **Simultaneous multiplayer is two players only.** The Duel Arena shares one screen (left/right halves or keys). Local Multiplayer for 3-4 players is hot-seat.
- **Weather** reuses the base rain and snow textures; no new particle art.
- **Hindi** translation covers about 190 phrases; other text falls back to English. Layout is tested with a +35% pseudo-language.
- **Abilities and Extras rules** do not apply in fixed-rule modes (Hard mode, Worlds, custom levels), by design.
- **Statistics history** starts when this version is first used and keeps the latest 400 rounds. Lifetime totals stay in the base game.
- **Browser limits.** Browsers may clear site data when storage is low; Save Manager > Health can request persistent storage. Real-device Android testing was not possible in this environment; tests used headless desktop Chrome with a phone-sized viewport.
- **Mods** are data only (biomes, weather, physics, levels, strings) and are sanitised and size-limited. They cannot run code.
