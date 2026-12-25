# Tests and Android build

## Automated battle-rule tests

The rule tests use Node.js's built-in test runner and need no package install:

```sh
node --test tests/*.test.js
```

They cover the 12-by-10 board dimensions, infantry and cavalry movement limits, blocked terrain and occupied cells, troop-specific attack ranges, and the one-action-per-turn guard. They test the shared rule helpers, not the complete browser UI or Android WebView.

## Android offline APK

The `android` Gradle project uses Android Gradle Plugin 8.7.3, Gradle 8.10.2, and Java 17. With Android SDK platform 35 and build tools installed, build the debug APK from the repository root with:

```sh
gradle --no-daemon -p android clean assembleDebug
```

`bundleOfflineGameAssets` copies `index.html` and `battle-rules.js` into the APK's `assets` directory. The Android manifest requests no network permission; the WebView also blocks network loads and rejects requests outside its bundled asset directory. Gameplay, synthesized music, and saves run locally. The GitHub Actions workflow provisions Android SDK platform 35/build tools 35.0.0, runs the rule tests, builds the APK, and uploads it as an artifact.

## Validation record

The tests above are automated assertions, not claims of full gameplay coverage. On 2026-12-25, `node --test tests/*.test.js` passed all 4 tests, and parsing the inline game scripts with Node.js succeeded. A sandboxed browser smoke test opened a new game, selected and deselected a general, switched units to cavalry and archers, and deployed to the 12-by-10 battlefield. A temporary in-browser fixture with 7 available generals confirmed the 5-general cap, rejecting a sixth selection while allowing a replacement after deselection. The smoke test confirmed the one-move and one-attack limits and that a new turn resets both limits and allows another attack. All six layout generators returned 120 cells; their (forest, mountain, river) counts were (6,0,0), (0,13,0), (0,0,16), (20,0,0), (0,6,2), and (3,12,0). The browser audio context ran the game score, suspended on mute, and resumed on unmute. The loaded page requested only the local HTML and rule script; no external runtime requests were observed.

APK assembly and a full browser/WebView interaction suite were not run. This environment has no Gradle executable, Gradle wrapper, `sdkmanager`, or Android SDK at the checked standard locations, so there is no APK artifact yet. The workflow provisions the pinned Gradle distribution and Android SDK platform/build tools; its CI build remains to be verified. No deployment or release is performed by this repository workflow.
