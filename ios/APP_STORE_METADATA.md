# Horn Predictor — App Store Connect

Copy the fields below into App Store Connect. The Xcode project is already signed for team `XJCQ5A95MQ`.

## Listing

| Field | Value |
| --- | --- |
| Name | Horn Predictor |
| Subtitle | Project Mature Tip-to-Tip |
| Primary category | Utilities |
| Secondary category | Lifestyle |
| Bundle ID | `com.blueduckfarmtx.hornpredictor` |
| SKU | `horn-predictor-ios` |
| Copyright | 2026 Blue Duck Farm |
| Age rating | 4+ |
| Price | Free |
| Support URL | https://sckinsel.github.io/blue-duck-horn-predictor/privacy.html |
| Marketing URL | https://www.blueduckfarmtx.com |
| Privacy Policy URL | https://sckinsel.github.io/blue-duck-horn-predictor/privacy.html |

The privacy page is `privacy.html` at the repository root. It is served as soon as this file is on `main` with GitHub Pages publishing that branch.

### Promotional text

Project mature Texas Longhorn tip-to-tip from one tape, then keep every later measurement on the device.

### Description

Horn Predictor projects mature Texas Longhorn tip-to-tip from a single tape, using the Blue Duck Farm v6 curves.

Enter a date of birth, a measurement date, sex, and tip-to-tip in inches. The app shows the projected mature size, the percent of mature horn already on the animal, and a milestone table from 6 months through 15 years. A chart draws the v6 growth curve with that measurement on it.

The cow curve is the raw median schedule from 703 Arrowhead cows born in 2016 or later (December 2026). The bull curve is the empirical schedule from 100 Arrowhead Club 100, 90, and 80 bulls (November 2026). A 12-month cow is about 37% of mature horn. A 12-month bull is about 42%.

Name the animal when you save it to the herd, and add tapes over time. Each dated measurement keeps its own implied mature size, so you can see whether that animal is tracking the curve as the horns grow. The herd file never leaves the phone or iPad. The projection is calculated on the device. Pasting a Hired Hand link sends that address to the Blue Duck reader to fill in the name and the latest tape, and that lookup is not stored.

Share a prediction card from the system share sheet when you want to send a projection. The card shows the animal's name when one was entered.

These figures are averages. An individual animal can finish above or below the curve. Tape again and compare.

Blue Duck Farm · Horn Predictor · v6 (703 cows / 100 bulls, Dec 2026)

### Keywords

`longhorn,texas,cattle,ranch,cow,bull,heifer,livestock,growth,tape,ttt,tip-to-tip,calf,steer`

### What’s New (1.0.1)

Cow projections now follow the raw median schedule from 703 Arrowhead cows (December 2026). A 12-month cow is about 37% of mature horn.

### What’s New (1.0)

First release. v6 cow and bull curves, on-device herd tapes, growth chart, and a share card.

## Privacy nutrition label

Answer **Data Not Collected**. Tracking is off. There is no account and no analytics SDK.

| Question | Answer |
| --- | --- |
| Do you or your third-party partners collect data from this app? | No |
| Contact info | Not collected |
| Health and fitness | Not collected |
| Financial info | Not collected |
| Location | Not collected |
| Sensitive info | Not collected |
| Contacts | Not collected |
| User content | Not collected |
| Browsing history | Not collected |
| Search history | Not collected |
| Identifiers | Not collected |
| Purchases | Not collected |
| Usage data | Not collected |
| Diagnostics | Not collected |
| Used for tracking | No |
| Linked to the user’s identity | No |

Names, dates, and measurements the rancher types are stored only in the app’s local file. They are not transmitted, so they are not “collected” for the label. A Hired Hand link the rancher pastes is sent only to fill in that animal and is not stored. `PrivacyInfo.xcprivacy` in the app declares no tracking and no collected data types.

Export compliance: the app does not use non-exempt encryption. `ITSAppUsesNonExemptEncryption` is false in Info.plist. Answer **No** when App Store Connect asks.

## Review notes

Horn Predictor is a native ranch calculator, not a web view. Date pickers, the cow/bull control, the tip-to-tip field, Swift Charts, and the milestone table all run on device from the v6 curves. The Herd tab stores animals and repeat tapes in a local JSON file and works in airplane mode. Share renders a card with ImageRenderer and presents the system share sheet. Methodology is an in-app sheet. The only network use is a Hired Hand link the person pastes and loads, plus the farm site and the privacy link, which open Safari.

No login, no demo account, and no purchase. Open Predict, enter a birth date, a measurement date, Cow or Bull, and a tip-to-tip of at least 5 inches.

## Signing, archive, and upload

The project is `ios/BlueDuckHornPredictor/BlueDuckHornPredictor.xcodeproj`.

Already set, for Debug and Release, on the project and on both targets:

- `DEVELOPMENT_TEAM = XJCQ5A95MQ`
- `CODE_SIGN_STYLE = Automatic`
- App `PRODUCT_BUNDLE_IDENTIFIER = com.blueduckfarmtx.hornpredictor`
- Shared scheme `BlueDuckHornPredictor` at `xcshareddata/xcschemes/BlueDuckHornPredictor.xcscheme`
- Deployment target iOS 17.0, iPhone and iPad, portrait on iPhone
- Display name Horn Predictor
- Version 1.0.1 (7). The iOS Release workflow archives `CURRENT_PROJECT_VERSION` from this project unless the workflow input overrides it, so a blank `build_number` uploads build 7. Marketing version is 1.0.1.

Xcode Cloud: point the workflow at that project and the shared scheme `BlueDuckHornPredictor`. Archive uses the Release configuration. Signing is automatic for team `XJCQ5A95MQ`, so the workflow does not need a manual signing override. The App ID `com.blueduckfarmtx.hornpredictor` has to exist on that Apple Developer team before the first upload.

Local upload:

1. Open the project. Confirm Signing & Capabilities shows team `XJCQ5A95MQ` and Automatically manage signing. Those values are already in the project.
2. Scheme `BlueDuckHornPredictor`. Destination Any iOS Device (arm64).
3. Product → Test (`⌘U`) on a simulator. The unit tests check the engine against the website v6 numbers.
4. Product → Archive.
5. Organizer → Distribute App → App Store Connect → Upload.
6. In App Store Connect, paste the listing above, answer Data Not Collected, and answer No to encryption.
7. Add screenshots at the sizes App Store Connect currently requires (typically 6.9-inch and 6.5-inch iPhone, plus 13-inch iPad). The layout is a centered column, so portrait shots of Predict, Herd, an animal with several tapes, and the share card cover the app.

## Curve source

The Swift engine and `BlueDuckHornPredictorTests/golden.json` match the script in `index.html`. Regenerate the vectors with:

```bash
node ios/BlueDuckHornPredictor/Scripts/generate_golden.mjs
```
