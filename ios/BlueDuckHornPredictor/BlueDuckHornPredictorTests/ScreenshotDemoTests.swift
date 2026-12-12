import XCTest
@testable import BlueDuckHornPredictor

final class ScreenshotDemoTests: XCTestCase {
    func testLaunchArgumentIsRequired() {
        XCTAssertFalse(ScreenshotDemo.isEnabled(arguments: ["BlueDuckHornPredictor"]))
        XCTAssertFalse(ScreenshotDemo.isEnabled(arguments: ["-SCREENSHOT_DEMO_OFF"]))
        XCTAssertFalse(ScreenshotDemo.isEnabled(arguments: ["-SCREENSHOT_SCREEN", "herd"]))
        XCTAssertTrue(ScreenshotDemo.isEnabled(arguments: ["BlueDuckHornPredictor", "-SCREENSHOT_DEMO"]))

        XCTAssertEqual(ScreenshotDemo.screen(arguments: ["-SCREENSHOT_SCREEN", "herd"]), .predict)
        XCTAssertEqual(ScreenshotDemo.screen(arguments: ["-SCREENSHOT_DEMO"]), .predict)
        XCTAssertEqual(
            ScreenshotDemo.screen(arguments: ["-SCREENSHOT_DEMO", "-SCREENSHOT_SCREEN", "herd"]),
            .herd
        )
        XCTAssertEqual(
            ScreenshotDemo.screen(arguments: ["-SCREENSHOT_DEMO", "-SCREENSHOT_SCREEN", "Methodology"]),
            .methodology
        )
        XCTAssertEqual(ScreenshotDemo.tipText(arguments: []), "")
        XCTAssertEqual(ScreenshotDemo.tipText(arguments: ["-SCREENSHOT_DEMO"]), "36")
        XCTAssertNil(ScreenshotDemo.scriptedBirth(arguments: []))
        XCTAssertEqual(
            ScreenshotDemo.scriptedBirth(arguments: ["-SCREENSHOT_DEMO"]),
            CivilDate(year: 2025, month: 3, day: 15)
        )
        XCTAssertEqual(
            ScreenshotDemo.scriptedMeasurement(arguments: ["-SCREENSHOT_DEMO"]),
            CivilDate(year: 2026, month: 3, day: 15)
        )
        XCTAssertFalse(ScreenshotDemo.showsMethodology(arguments: ["-SCREENSHOT_DEMO"]))
        XCTAssertTrue(
            ScreenshotDemo.showsMethodology(arguments: ["-SCREENSHOT_DEMO", "-SCREENSHOT_SCREEN", "methodology"])
        )
        XCTAssertEqual(ScreenshotDemo.initialTab(arguments: ["-SCREENSHOT_SCREEN", "herd"]), .predict)
        XCTAssertEqual(
            ScreenshotDemo.initialTab(arguments: ["-SCREENSHOT_DEMO", "-SCREENSHOT_SCREEN", "herd"]),
            .herd
        )
        XCTAssertEqual(ScreenshotDemo.token(arguments: ["-SCREENSHOT_TOKEN", "abc"]), "")
        XCTAssertEqual(
            ScreenshotDemo.token(arguments: ["-SCREENSHOT_DEMO", "-SCREENSHOT_TOKEN", "abc"]),
            "abc"
        )
    }

    @MainActor
    func testSampleHerdStaysOutOfTheHerdFile() throws {
        let url = HerdStore.herdFileURL()
        let existed = FileManager.default.fileExists(atPath: url.path)
        let before = existed ? try Data(contentsOf: url) : nil

        let store = HerdStore(arguments: ["BlueDuckHornPredictor", "-SCREENSHOT_DEMO"])
        let animals = store.animals
        XCTAssertEqual(animals.count, 3)
        XCTAssertEqual(animals.filter { $0.sex == .cow }.count, 2)
        XCTAssertEqual(animals.filter { $0.sex == .bull }.count, 1)
        XCTAssertEqual(animals.filter { $0.measurements.count >= 2 }.count, 1)

        let laura = try XCTUnwrap(animals.first { $0.name == "TT Jaguar Laura" })
        let tape = try XCTUnwrap(laura.latestMeasurement)
        XCTAssertEqual(tape.tipToTip, 36)
        XCTAssertEqual(laura.dateOfBirth.monthsUntil(tape.date), 12)
        guard case .success(let prediction) = laura.prediction(for: tape) else {
            return XCTFail("featured cow should project")
        }
        XCTAssertEqual(prediction.ageMonths, 12)
        XCTAssertEqual(prediction.sex, .cow)

        for animal in animals {
            for measurement in animal.measurements {
                XCTAssertGreaterThanOrEqual(measurement.date, animal.dateOfBirth)
                guard case .success = animal.prediction(for: measurement) else {
                    return XCTFail("\(animal.name) tape should project")
                }
            }
        }

        XCTAssertEqual(FileManager.default.fileExists(atPath: url.path), existed)
        if let before {
            XCTAssertEqual(try Data(contentsOf: url), before)
        } else {
            let clean = HerdStore(arguments: ["BlueDuckHornPredictor"])
            XCTAssertTrue(clean.animals.isEmpty)
        }
    }
}
