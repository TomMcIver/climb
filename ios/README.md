# Climb on iPhone

This folder is a native Xcode project. The ZIP includes the compiled web interface, camera code, app icon, fonts and artwork. Unzip the whole folder before opening the project. You can run the packaged copy without Node or a web server.

## Install on an iPhone 16 Pro

1. On a Mac, open **Climb.xcodeproj** in Xcode with an iOS SDK compatible with your iPhone. The deployment target is iOS 17.
2. In Xcode settings, add your Apple Account. Select the Climb project, then the **Climb** target and **Signing & Capabilities**. Choose your team, leave automatic signing on and replace the example bundle identifier with a unique one. Keep this identifier for future updates.
3. Connect and unlock the iPhone, trust the Mac and select the iPhone as the run destination. If prompted, enable **Developer Mode** in Settings → Privacy & Security, restart and confirm.
4. Press **⌘R**. Allow camera access the first time you scan. If you previously declined, enable Camera for Climb in Settings.
5. Close and reopen Climb after logging a test meal to confirm it persists. The native app uses its own local data. It does not automatically import Safari progress. Deleting the app can remove your records.

Apple documents [signing and running on a device](https://developer.apple.com/documentation/xcode/running-your-app-on-simulated-or-physical-devices) and [enabling Developer Mode](https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device). LiDAR needs a physical supported device. Safari, Home Screen shortcuts and Simulator can use the other measurement methods.

## First meal scan

1. Open **Fuel → Measure a meal** and choose **White rice, cooked**. For the first check, weigh a serving separately and keep the scale reading for comparison.
2. Pick **LiDAR → Scan with LiDAR**. Use a flat, matte plate in good light. Leave three separated flat, empty spots around the food. Aim the rear camera straight down, fit the plate in view and capture.
3. Tap those three bare spots, away from the rim. Tap around one food in order. Use **Undo mark** to correct a tap. Check the volume, grams and calories before choosing **Use volume**.
4. Add another food, choose the correct form and tap **Use same plate**. Blue marks show the previously outlined area. Weigh or measure oil and sauces separately. Overlapping foods, bowls, transparent liquids and very thin layers are poor candidates for depth scans.
5. Tap **Save meal**, expand it in Fuel and check portion sizes. If the estimate looks wrong, use **Weighed** before saving. The ranges are heuristic estimates. A single depth image cannot measure hidden gaps or ingredients.

If you use photos, measure the actual diameter and mark opposite plate edges in each image before marking the food. Replacing one photo clears its marks for the entire meal. For an unlisted food, search its name and choose **Use nutrition label**. Enter the per 100 g values and weigh the portion.

## Body scan

Open **Home → Body → Scan with LiDAR**. Enter standing height for a full scan. Fix the phone upright on a stand with the rear camera at half your height and a plain background beyond you. Turn the volume up. Start with the camera view empty. Follow the countdown and voice instructions for front and side views. Tap the same site in both silhouettes, check both orange lines, review and save. Compare with a tape before relying on a trend. Body measurements are estimates. Only the values you save persist, without the camera stills, depth maps or silhouettes.

## Optional Apple Health

The default project works without a HealthKit entitlement. In **Fuel**, you can import an Apple Health export ZIP or XML. Choose **Use for XP** to apply your weight.

To enable the optional read-only bridge with a signing team that supports [HealthKit](https://developer.apple.com/documentation/healthkit/setting-up-healthkit), uncomment both build settings in **Climb/Health.xcconfig**. Check that HealthKit appears under Signing & Capabilities, then rebuild. If signing is unavailable, comment both settings again and use the export. **Read Apple Health** requests the latest weight, today's steps and active energy, and up to five recent workouts when tapped. It never writes to Health or runs in the background.

## Check the build

From this folder in Terminal, run `sh Checks/verify.sh`. It checks the grid calculations and builds both configurations against the iPhone SDK without signing. It cannot test the physical camera, permissions, speech or measurement accuracy. For a real-device check, try cancelling a scan, denying and restoring camera access, scanning a previously weighed portion and comparing a body measurement with a tape.
