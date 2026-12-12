import XCTest
@testable import BlueDuckHornPredictor

final class HerdRepositoryTests: XCTestCase {
    func testHerdFileRoundTripAndTapeRules() {
        let failures = HerdChecks.run()
        XCTAssertTrue(failures.isEmpty, failures.joined(separator: "\n"))
    }
}
