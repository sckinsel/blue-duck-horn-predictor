import Foundation
#if !LINUX_PARITY
@testable import BlueDuckHornPredictor
#endif

/// Date-of-birth parsing for Hired Hand JSON and HTML. Runs under XCTest and on Linux.
enum HiredHandImportChecks {
    static func run() -> [String] {
        checkDates() + checkPayloads() + checkHTML() + checkForm()
    }

    private static func checkDates() -> [String] {
        var failures: [String] = []
        func date(_ raw: String, _ year: Int, _ month: Int, _ day: Int) {
            record(
                HiredHandImport.parseDate(raw),
                CivilDate(year: year, month: month, day: day),
                raw,
                &failures
            )
        }
        date("2021-04-23", 2021, 4, 23)
        date("2021-4-23", 2021, 4, 23)
        date("2021-04-23T12:00:00", 2021, 4, 23)
        date("4/23/2021", 2021, 4, 23)
        date("04/23/2021", 2021, 4, 23)
        date("3/4/2026", 2026, 3, 4)
        date("Apr 23, 2021", 2021, 4, 23)
        date("Apr 23 2021", 2021, 4, 23)
        date("April 23, 2021", 2021, 4, 23)
        date("April 23rd, 2021", 2021, 4, 23)
        date("Sep 2, 2020", 2020, 9, 2)
        date("Sept. 2, 2020", 2020, 9, 2)
        date("September 2, 2020", 2020, 9, 2)
        date("23 Apr 2021", 2021, 4, 23)
        date("Born Apr&nbsp;23,&nbsp;2021", 2021, 4, 23)
        if HiredHandImport.parseDate("13/40/2021") != nil {
            failures.append("month 13 should not parse")
        }
        if HiredHandImport.parseDate("2021-13-01") != nil {
            failures.append("ISO month 13 should not parse")
        }
        if HiredHandImport.parseDate("DOB:") != nil || HiredHandImport.parseDate("not a date") != nil {
            failures.append("blank label should not parse")
        }
        record(
            HiredHandImport.parseDate("1960-01-01"),
            CivilDate(year: 1960, month: 1, day: 1),
            "1960 should still parse even though the picker starts in 1970",
            &failures
        )
        return failures
    }

    private static func checkPayloads() -> [String] {
        var failures: [String] = []
        if let whiskey = decode(
            #"{"name":"  Whiskey Girl  ","dob":"4/23/2021","sex":"cow","latestTtt":"85.5000","latestTttDate":"11/30/2026"}"#,
            &failures
        ) {
            record(whiskey.name, "Whiskey Girl", "payload name", &failures)
            record(whiskey.sex, AnimalSex.cow, "payload sex", &failures)
            record(whiskey.birth, CivilDate(year: 2021, month: 4, day: 23), "US dob", &failures)
            record(whiskey.measurementDate, CivilDate(year: 2026, month: 11, day: 30), "US tape date", &failures)
            record(whiskey.tipToTip, 85.5, "string tape", &failures)
        }

        if let named = decode(#"{"dob":"Apr 23, 2021"}"#, &failures) {
            record(named.birth, CivilDate(year: 2021, month: 4, day: 23), "month-name dob", &failures)
        }

        if let display = decode(#"{"dob":"","dobDisplay":"September 2, 2020","sex":"bull"}"#, &failures) {
            record(display.birth, CivilDate(year: 2020, month: 9, day: 2), "dobDisplay", &failures)
            record(display.sex, AnimalSex.bull, "bull sex", &failures)
        }

        if let iso = decode(#"{"dob":"2018-04-02","latestTtt":42.5,"latestTttDate":"2024-06-01"}"#, &failures) {
            record(iso.birth, CivilDate(year: 2018, month: 4, day: 2), "ISO dob", &failures)
            record(iso.tipToTip, 42.5, "numeric tape", &failures)
        }

        if let missing = decode(#"{"name":"214","sex":"bull","dob":""}"#, &failures) {
            if missing.birth != nil || missing.tipToTip != nil {
                failures.append("empty dob should stay empty")
            }
            record(missing.name, "214", "tag name", &failures)
        }

        if (try? HiredHandImport.animal(from: Data("not an animal page".utf8))) != nil {
            failures.append("garbage should be unreadable")
        }
        return failures
    }

    private static func checkHTML() -> [String] {
        var failures: [String] = []
        let page = """
        <div id="amsweb_pagemodule_AnimalDetail_tRowDOB" class="t-row">
          <span class="fieldLabel">Date of Birth:</span>
          </div><div class="t-col t-col-4 t-col-xs-12">
            4/23/2021
          </div>
        </div>
        <li>DOB: 3/4/2026</li>
        """
        record(HiredHandImport.birth(in: page), CivilDate(year: 2021, month: 4, day: 23), "detail page dob", &failures)
        if let parsed = decode(page, &failures) {
            record(parsed.birth, CivilDate(year: 2021, month: 4, day: 23), "html animal dob", &failures)
        }

        let birthDate = """
        <span class="fieldLabel">Birth Date:</span>
        <div class="t-col t-col-4">April 23, 2021</div>
        <li>DOB: 1/1/2010</li>
        """
        record(HiredHandImport.birth(in: birthDate), CivilDate(year: 2021, month: 4, day: 23), "Birth Date label", &failures)

        let blankField = """
        <span class="fieldLabel">DOB:</span>
        <div class="t-col t-col-4"> </div>
        <li>DOB: 3/4/2026</li>
        """
        if HiredHandImport.birth(in: blankField) != nil {
            failures.append("a blank animal DOB should not use a later calf DOB")
        }

        record(
            HiredHandImport.birth(in: "<li>DOB: 3/4/2026</li>"),
            CivilDate(year: 2026, month: 3, day: 4),
            "listing DOB",
            &failures
        )
        record(
            HiredHandImport.birth(in: "Birth Date: April 23, 2021"),
            CivilDate(year: 2021, month: 4, day: 23),
            "plain Birth Date",
            &failures
        )
        record(
            HiredHandImport.birth(in: "Date of Birth: 2021-04-23"),
            CivilDate(year: 2021, month: 4, day: 23),
            "plain ISO",
            &failures
        )
        record(
            HiredHandImport.birth(in: "DOB: Sept. 2, 2020"),
            CivilDate(year: 2020, month: 9, day: 2),
            "Sept. listing",
            &failures
        )
        return failures
    }

    private static func checkForm() -> [String] {
        var failures: [String] = []
        let link = "https://www.blueduckfarmtx.com/Default.aspx?AnimalID=1&Name=WHISKEY"
        let starting = HiredHandDraft(
            name: "",
            sex: .bull,
            birth: CivilDate(year: 2024, month: 1, day: 1),
            measurementDate: CivilDate(year: 2024, month: 6, day: 1),
            tipText: ""
        )
        guard let animal = decode(
            #"{"name":"Whiskey Girl","dob":"4/23/2021","sex":"cow","latestTtt":85.5,"latestTttDate":"11/30/2026"}"#,
            &failures
        ) else {
            return failures
        }

        let filled = HiredHandImport.applying(animal, link: link, to: starting, replaceMeasurement: true)
        record(filled.name, "Whiskey Girl", "form name", &failures)
        record(filled.sex, AnimalSex.cow, "form sex", &failures)
        record(filled.birth, CivilDate(year: 2021, month: 4, day: 23), "form dob", &failures)
        record(filled.measurementDate, CivilDate(year: 2026, month: 11, day: 30), "form tape date", &failures)
        record(filled.tipText, "85.5", "form tape", &failures)

        var keptStart = starting
        keptStart.name = "Already named"
        keptStart.tipText = "40"
        keptStart.sex = .bull
        let kept = HiredHandImport.applying(animal, link: link, to: keptStart, replaceMeasurement: false)
        record(kept.birth, CivilDate(year: 2021, month: 4, day: 23), "dob while keeping tape", &failures)
        record(kept.tipText, "40", "kept tape", &failures)
        record(kept.sex, AnimalSex.bull, "kept sex", &failures)
        record(kept.measurementDate, starting.measurementDate, "kept tape date", &failures)
        record(kept.name, "Whiskey Girl", "name while keeping tape", &failures)

        let future = HiredHandAnimal(
            name: nil,
            sex: nil,
            birth: CivilDate(year: 2099, month: 1, day: 1),
            measurementDate: nil,
            tipToTip: nil
        )
        let unchanged = HiredHandImport.applying(future, link: link, to: starting, replaceMeasurement: true)
        record(unchanged.birth, starting.birth, "future dob stays off the picker", &failures)
        record(unchanged.name, "WHISKEY", "name from the link", &failures)

        let tooEarly = HiredHandAnimal(
            name: "Old",
            sex: .cow,
            birth: CivilDate(year: 1960, month: 1, day: 1),
            measurementDate: nil,
            tipToTip: nil
        )
        let early = HiredHandImport.applying(tooEarly, link: link, to: starting, replaceMeasurement: true)
        record(early.birth, starting.birth, "pre-1970 dob stays off the picker", &failures)
        return failures
    }

    private static func decode(_ source: String, _ failures: inout [String]) -> HiredHandAnimal? {
        do {
            return try HiredHandImport.animal(from: Data(source.utf8))
        } catch {
            failures.append("could not read \(source.prefix(48)): \(error)")
            return nil
        }
    }

    private static func record<T: Equatable>(_ got: T?, _ expected: T, _ label: String, _ failures: inout [String]) {
        if got != expected {
            failures.append("\(label): got \(String(describing: got)) expected \(expected)")
        }
    }
}
