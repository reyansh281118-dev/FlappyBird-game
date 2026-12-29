# Install and Android testing

## Run on a computer
1. Unzip the project. Serve the folder: `python3 -m http.server 8000`, open http://localhost:8000/index.html.
2. Opening `index.html` directly also works, but offline install (service worker) needs http(s) or localhost.

## Put it on an Android phone
1. Host the folder on any static HTTPS host, or on your PC and open `http://<PC-IP>:8000` from the phone on the same Wi-Fi.
2. In Chrome: menu > Add to Home screen / Install app. After the first load it works offline.
3. Regenerate the offline file list after changing files: `python3 tools/make_pwa.py`.

## What to check on the phone
- EXTRAS on the home screen opens a scrolling dashboard; Back (button and the system Back) always returns one step.
- Rotate to portrait only; cards and tabs wrap without sideways scrolling.
- Settings > Labs lists the Settings-based features.
- Save Manager > Files: export a save, clear a slot, import it back.
- Local Multiplayer: hot-seat play with hand-over prompts.
- Accessibility Center: colour-vision filters, high contrast, large text, reduced motion.

## Tests
`sh tools/x-tests/run_all.sh` runs 18 scripts in headless Chrome (about 7 minutes). Developer Tools in the app runs the unit suites.
