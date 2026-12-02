# UniTransit - Testing (Phase 3)

* `run-tests.js` - automated Playwright script (34 tests: 18 black-box, 16 white-box).
* `results.json` - real execution results + approximate code coverage.
* `test-run-log.txt` - console output of the run (34 Pass, 0 Fail).
* `screenshots/` - one labelled screenshot per test (`BB-xx`, `WB-xx`); the bottom banner shows Expected / Actual / Status.
* `extra-ui-evidence/` - extra clean UI screenshots taken during the black-box tests.

## Run again
1. From the project root: `python3 -m http.server 3000`
2. In another terminal: `npm i playwright && npx playwright install chromium`
3. `node testing/run-tests.js`  (use `BASE=http://localhost:PORT` for another port)
