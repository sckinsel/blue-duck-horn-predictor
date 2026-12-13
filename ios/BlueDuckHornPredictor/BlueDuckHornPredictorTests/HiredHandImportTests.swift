import XCTest
@testable import BlueDuckHornPredictor

final class HiredHandImportTests: XCTestCase {
    func testNameFromLinkQuery() {
        XCTAssertEqual(
            HiredHandImport.name(in: "https://www.blueduckfarmtx.com/Default.aspx?AnimalID=7ed1f1d1-0c93-4095-9519-f621d1ff7504&Name=WHISKEY"),
            "WHISKEY"
        )
        XCTAssertEqual(
            HiredHandImport.name(in: "https://www.blueduckfarmtx.com/Default.aspx?AnimalID=1&Name=TT%20Jaguar%20Laura"),
            "TT Jaguar Laura"
        )
        XCTAssertEqual(
            HiredHandImport.name(in: "https://www.blueduckfarmtx.com/Default.aspx?AnimalID=1&Name=Blue+Duck+214"),
            "Blue Duck 214"
        )
        XCTAssertNil(
            HiredHandImport.name(in: "https://www.blueduckfarmtx.com/Default.aspx?AnimalID=7ed1f1d1-0c93-4095-9519-f621d1ff7504")
        )
        XCTAssertNil(HiredHandImport.name(in: "not a url"))
        let long = String(repeating: "A", count: 80)
        XCTAssertEqual(
            HiredHandImport.name(in: "https://www.blueduckfarmtx.com/Default.aspx?AnimalID=1&Name=\(long)")?.count,
            60
        )
    }

    func testReaderURLPointsAtTheBlueDuckReader() throws {
        let url = try XCTUnwrap(
            HiredHandImport.readerURL(for: "https://www.blueduckfarmtx.com/Default.aspx?AnimalID=1&Name=WHISKEY")
        )
        XCTAssertEqual(url.scheme, "https")
        XCTAssertEqual(url.host, "blue-duck-hiredhand-proxy.skinsel.workers.dev")
        let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems
        XCTAssertEqual(items?.first?.name, "url")
        XCTAssertEqual(
            items?.first?.value,
            "https://www.blueduckfarmtx.com/Default.aspx?AnimalID=1&Name=WHISKEY"
        )
        XCTAssertNil(HiredHandImport.readerURL(for: "ftp://example.com/a"))
        XCTAssertNil(HiredHandImport.readerURL(for: "not a link"))
    }

    func testDecodesAnimalPayload() throws {
        let json = """
        {"name":"  Whiskey Girl  ","dob":"2018-04-02","sex":"cow","latestTtt":42.5,"latestTttDate":"2024-06-01"}
        """.data(using: .utf8)!
        let animal = try HiredHandImport.animal(from: json)
        XCTAssertEqual(animal.name, "Whiskey Girl")
        XCTAssertEqual(animal.sex, .cow)
        XCTAssertEqual(animal.birth, CivilDate(year: 2018, month: 4, day: 2))
        XCTAssertEqual(animal.measurementDate, CivilDate(year: 2024, month: 6, day: 1))
        XCTAssertEqual(animal.tipToTip, 42.5)
    }

    func testDecodesBullAndMissingTape() throws {
        let bull = try HiredHandImport.animal(from: Data(#"{"name":"214","sex":"bull"}"#.utf8))
        XCTAssertEqual(bull.name, "214")
        XCTAssertEqual(bull.sex, .bull)
        XCTAssertNil(bull.tipToTip)

        let empty = try HiredHandImport.animal(from: Data(
            #"{"name":"","dob":"","sex":"","latestTtt":null,"latestTttDate":""}"#.utf8
        ))
        XCTAssertNil(empty.name)
        XCTAssertNil(empty.sex)
        XCTAssertNil(empty.birth)
        XCTAssertNil(empty.measurementDate)
        XCTAssertNil(empty.tipToTip)
    }

    func testDateOfBirthParsingAndFormFill() {
        let failures = HiredHandImportChecks.run()
        XCTAssertTrue(failures.isEmpty, failures.joined(separator: "\n"))
    }

    func testShareCardMaturityHeadingIsExact() {
        XCTAssertEqual(
            ShareCardCopy.maturityHeading,
            "Blue Duck Farm Horn Prediction at Maturity:"
        )
    }
}
