import XCTest
@testable import BlueDuckHornPredictor

/// Exact numerical parity with the v6 script in `index.html`.
/// Regenerate vectors with `node ios/BlueDuckHornPredictor/Scripts/generate_golden.mjs` after a curve edit.
final class PredictionEngineTests: XCTestCase {
    func testExactParityWithWebsite() throws {
        let url = try XCTUnwrap(
            Bundle(for: Self.self).url(forResource: "golden", withExtension: "json"),
            "golden.json is missing from the test bundle"
        )
        let data = try Data(contentsOf: url)
        let failures = ParityRunner.check(data: data) + EngineExtras.run()
        XCTAssertTrue(failures.isEmpty, failures.prefix(40).joined(separator: "\n"))
    }
}
