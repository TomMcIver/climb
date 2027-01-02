# Climb

Climb is a workout game. Log push-ups, lifts, runs, holds, and other training. Every set becomes XP.

XP folds in:
- the move and how hard it is
- reps, time, or minutes
- weight on the bar
- your body weight
- the effort of the work

You train against that one number. Levels, ranks, daily quests, streaks, and stats all come from XP.

## iPhone

The [Xcode project and device instructions](ios/README.md) cover installation, signing, optional read-only HealthKit and checking the camera on an iPhone. The native app bundles the web interface and uses the rear LiDAR camera through ARKit. It runs offline.

Safari and Home Screen installations support photo measurements, weighed portions, tape measurements and Apple Health export imports. Live HealthKit and LiDAR require the native build. Each installation keeps its own local progress. Camera images, depth grids and outlines are discarded after use.

## Fuel and body measurements

- In **Fuel**, choose each food and its preparation. Weigh it for the best result, use a piece or spoon weight where available, or enter a packet label per 100 g in kcal or kJ.
- For a supported food, **LiDAR** uses three bare plate points and your outline to estimate volume. **Use same plate** lets you mark another food without rescanning. **Measured** uses the plate diameter, top area, side height and shape. Only foods with density data can convert volume to weight. Ranges are estimates, and absorbed oil must be logged separately.
- Expand saved meals for portion details. Pick an earlier date to review daily totals. Import Apple Health XML or ZIP files and explicitly choose whether to use the latest weight for XP.
- Open **Body** from Home or Stats to log tape measurements or review a guided front and side scan. LiDAR estimates circumference from two outlines. Compare against a tape and use the same pose over time.

## Run

```bash
npm ci
npm run dev
```

## Test

```bash
npm test
npm run lint
npm run build
npx playwright install webkit
npm run test:iphone
```

The WebKit tests exercise the production iPhone bundle with simulated native replies. A physical device is required for ARKit, camera permission, spoken cues and accuracy checks.

## Build for iPhone

Run `npm run ios:prepare` before opening `ios/Climb.xcodeproj` on a Mac. Re-run it after editing the web app. To transfer a ready-to-open project from another computer, run `npm run ios:package` and copy `ios/build/Climb-iPhone.zip` to the Mac. Both commands regenerate `ios/Climb/Web`. Generated files are ignored by Git.
