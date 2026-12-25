# Tests and Android build

## Automated game-rule tests

The rule tests use Node.js's built-in test runner and need no package install:

```sh
node --test tests/*.test.js
```

They cover the 12-by-10 board dimensions, troop movement and attack limits, strategic action stamps, seasonal income and duplicate prevention, development-based recruitment, battle provisions and ration shortages, returned food on battle outcomes, and old/new save migration. These helper assertions complement browser interaction testing and do not replace Android WebView testing.

## Strategic action and economy rules

An officer can complete one strategic action in each numbered game month. This includes training, drafting, development, hiring, seeking, persuasion, marriage, child planning, movement, and deployment. A deployment costs one shared action point and marks each deployed officer as having acted; cancelling deployment costs neither food nor actions. The five shared action points still refresh at each month advance. Invalid, unaffordable, cancelled, and unsuccessful actions do not spend action points, officer actions, or gold.

Drafting grants `min(2,000, 1,000 + 10 × min(development, 100), remaining troop capacity)` troops. Each owned city pays annual January tax of `40 × development` gold and receives annual June harvest of `50 × development` food. New games collect their January tax at start. An annual city/year marker prevents duplicate collections when re-rendering, saving, or loading.

New player cities start with 6,000 food; other owned cities start with 3,000. Neutral cities start empty. Deployment carries up to 20 battle days of provisions, at 100 food per 1,000 troops per day (rounded up per deployed unit), deducted immediately from the origin city. A city with no food cannot launch a battle; a partial stock can launch with its full available amount. Each completed battle day consumes one full ration. If the carried stock is less than that day's full ration, all remaining provisions are spent, each surviving deployed unit loses 5% of its current troops (rounded up, at least one), and its morale falls by 10 (minimum 10). The battle continues; it does not automatically retreat. The final battle day is charged on victory, defeat, or retreat if it was not already charged. Unused provisions return to the captured city on victory, or the origin city on defeat/retreat.

Old saves keep their officer, city, gold, development, and other existing fields. Missing food is initialized to 5,000 for owned cities and zero for neutral cities; missing calendar markers are set so the current January/June is treated as already processed, avoiding retroactive or duplicate income. A legacy `done` flag is migrated to the current month action stamp when set. Older saves cleared `done` after strategic actions, so any earlier officer use that was not recorded cannot be reconstructed; those officers remain available for the current month. Existing food, action stamps, and collection markers are preserved.

## Android offline APK

The `android` Gradle project uses Android Gradle Plugin 8.7.3, Gradle 8.10.2, and Java 17. With Android SDK platform 35 and build tools installed, build the debug APK from the repository root with:

```sh
gradle --no-daemon -p android clean assembleDebug
```

`bundleOfflineGameAssets` copies `index.html`, `battle-rules.js`, and `game-rules.js` into the APK's `assets` directory. The Android manifest requests no network permission; the WebView also blocks network loads and rejects requests outside its bundled asset directory. Gameplay, synthesized music, and saves run locally. The GitHub Actions workflow provisions Android SDK platform 35/build tools 35.0.0, runs the rule tests, builds the APK, and uploads it as an artifact.

## Validation record

On 2026-12-25, `node --test tests/*.test.js` passed all 12 tests, including strategic action reuse/reset, January tax and June harvest duplicate prevention, development-linked recruitment, food deployment/consumption/shortage, battle outcome leftovers, and old/new save decoding. The inline game script parsed with Node.js. Android APK assembly was not run; it requires Android SDK platform 35, build tools 35.0.0, and Gradle 8.10.2, which the CI workflow provisions.

An earlier loopback-only browser smoke used disposable browser storage and synthetic game state. It confirmed action reuse blocking, deployment cancellation without spending food/actions, deployment deductions, daily ration consumption, victory left-over return, January tax and June harvest timing, save/load, and redraw duplicate prevention. No real player save was read, cleared, overwritten, migrated, or deleted. Browser smoke testing of the final reviewed revision was not rerun after the browser action was denied; this is a documented limitation. No browser server remains running.
