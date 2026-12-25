# Tests and Android build

## Automated tests

Rule tests use Node.js's built-in test runner:

```sh
node --test tests/*.test.js
```

Coverage includes strategic action stamps, tax/harvest idempotency, legacy save migration, troop reserves and class returns, local/foreign recruitment eligibility and RNG, AI reinforcements and invasion resolution, all three combat counters, growth thresholds, movement/attack limits, and battle food settlement. Browser tests use only a named isolated Playwright context and synthetic game state; they never access the default browser profile or real saves.

## Strategic actions, recruitment, and economy

One officer may complete one strategic action per numbered game month. `done` is the displayed per-turn flag and resets when the month advances; `actionMonth` independently prevents that officer from taking another action in the same month. The five shared action points refresh at month advance. Successful drafting, training, development, hiring, persuasion, movement, deployment, marriage, and child planning spend the acting officer's monthly action and one shared point. Cancelled deployment and invalid/unaffordable actions do not spend either.

At the selected owned castle, 재야등용 lists only unaffiliated officers physically at that castle. 타국등용 lists only foreign officers at directly adjacent castles and excludes faction rulers. The success chance is `clamp(5, 70, 30 + (officer charm - target loyalty) / 2)` percent, tested as `random × 100 < chance`. A successful foreign recruitment costs 500 gold and uses the sender's action; a refusal lowers loyalty by 5 but spends neither gold nor action.

Recruiting a troop class adds soldiers to the castle's separate infantry, cavalry, or archer reserve. The amount is `min(2,000, 1,000 + 10 × min(development, 100), max(0, sum(5,000 + 1,000 × level for officers at this castle) - total castle reserves))`. Deployment accepts integer counts no greater than each reserve, deducts them once, and creates at most one battlefield unit per class. Casualties remain lost; surviving class counts return to the conquered castle on victory or the source castle on defeat/retreat. Invalid, duplicate, or negative reserve changes are rejected. AI reinforcements also use class reserves and retain the legacy per-officer cap of 8,000.

Each owned city pays annual January tax of `40 × development` gold and receives annual June harvest of `50 × development` food. New games collect January tax at start; city/year markers prevent duplicate collections after rendering, save, or load. New player cities start with 6,000 food; other owned cities start with 3,000; neutral cities start empty. Battle provisions still carry up to 20 days at 100 food per 1,000 troops per day, rounded up per class unit. Short rations retain the existing 5% (rounded up, at least one) casualty and 10 morale penalty. Unused food returns to the captured city on victory or the source city on defeat/retreat.

## Combat and growth formulas

The counter cycle is cavalry > infantry > archers > cavalry. Each attack uses the same factors for player and AI: unit damage factor (infantry `1`, cavalry `1.15`, archer `0.85`) multiplied by counter factor (`1.25` for an advantage, `0.8` for a disadvantage, `1` otherwise). This factor multiplies the existing base combat calculation:

```text
force = (200 + attacker troops × 0.22)
        × (0.5 + attacker war / 100)
        × (0.5 + attacker morale / 120)
growth = (1 + attack stat / 100) / (1 + defense stat / 150)
damage = min(defender troops,
             max(1, round(force × terrain × attack mode
                          × unit damage × counter factor
                          × growth × random[0.85, 1.15])))
```

Attack stat is `floor(10 + 0.35 × war + 3 × level)`; defense stat is `floor(10 + 0.18 × war + 0.12 × intelligence + 3 × level)`. Each battle strike awards 15 XP, a kill adds 35 XP, a valid targeted stratagem adds 20 XP, and a victory adds 50 XP once to its commander. XP thresholds are `100 × current level`; each level adds 3 to both displayed stats, with level capped at 50. A battle unit delegates XP to its source officer so cloned class units cannot create duplicate officer awards.

Each month, an eligible enemy city has a 6% chance to invade an adjacent player city. AI power is reserve total multiplied by `1 + average(war + morale) / 200`; capture requires attacker power greater than `1.3 × defender power`. A successful invasion commits half of each attacking class, returns 85% of committed troops to the captured castle, and routes half of the defender reserves to another player castle when available. A failed invasion leaves 70% of attacker reserves and 85% of defender reserves.

## Save migration and Android APK

Legacy saves keep officers, cities, gold, development, food, action stamps, seasonal markers, and unrelated fields. Missing reserves are created once: legacy officer troop counts are classified into their castle reserves, officer troop fields are zeroed, and `troopSchema: 1` prevents duplicate conversion on later loads. Missing food and seasonal markers retain the existing migration rules. No real save is used by automated tests.

The `android` Gradle project uses Android Gradle Plugin 8.7.3, Gradle 8.10.2, and Java 17. Build a debug APK with Android SDK platform 35 and build tools installed:

```sh
gradle --no-daemon -p android clean assembleDebug
```

`bundleOfflineGameAssets` includes `index.html`, `battle-rules.js`, and `game-rules.js` in the APK. The WebView blocks network loads; gameplay, music, and saves run locally. CI provisions Android SDK platform 35/build tools 35.0.0, runs the tests, builds the APK, and uploads it.

## Validation record

Validated 2026-12-25 on `feature/strategic-recruitment-battle-growth`:

- `node --test tests/*.test.js`: 20 passed, 0 failed.
- `node --check tests/browser-smoke.js`: passed.
- `git -c core.whitespace=cr-at-eol diff --check`: passed.
- Browser smoke: start `python3 -m http.server 8765 --bind 127.0.0.1`, open `http://127.0.0.1:8765/index.html` in a named isolated Playwright context, then evaluate `async () => { const source = await (await fetch('/tests/browser-smoke.js')).text(); (0, eval)(source); return window.runSyntheticGameBrowserSmoke(); }`. Both 390×844 and 1365×900 runs passed. The 390-pixel run preserved battlefield horizontal scroll at 870 pixels through an attack; the 1365-pixel run preserved it at 540 pixels. Both reported five distinct original portrait SVGs, local/foreign recruitment, troop counters, castle reserves, deployment, retreat/victory accounting, single-award XP, AI conquest, monthly action/AP checks, a synthetic legacy-save load/save/reload round trip with no troop duplication, and new-game initial garrison/economy checks. The fixture uses only the named isolated context's `sjr` key, which is removed in a `finally` block; storage starts and ends empty, and no default-profile or real save is accessed.
- Monthly command-flow evidence: the same officer trained once in month 1; repeat training and development were rejected without changing morale, development, gold, or AP. Advancing to month 2 reset `done` and shared AP from 4 to 5 while preserving `actionMonth: 1`; training then succeeded and stamped `actionMonth: 2`. The next advance refreshed shared AP from 0 to 5.
- Browser console: zero errors in the isolated browser session.
- APK assembly was not run: Gradle, `android/gradlew`, `sdkmanager`, and `ANDROID_HOME` are absent in this environment. No APK artifact is claimed.
- Browser smoke iterations initially exposed test-harness assumptions about the faction prefix in a target's dialog label, one consumed ration on retreat, and AI garrison leftovers after capped deployment; the assertions were corrected to match the UI and existing ration/deployment rules, and both final viewport runs passed.

No real save was accessed, read, written, migrated, or deleted.
