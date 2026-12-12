import Foundation
#if !LINUX_PARITY
@testable import BlueDuckHornPredictor
#endif

/// Compares the Swift engine to vectors produced by executing the script in `index.html`.
enum ParityRunner {
    static func check(data: Data) -> [String] {
        let golden: GoldenFile
        do {
            golden = try JSONDecoder().decode(GoldenFile.self, from: data)
        } catch {
            return ["golden.json decode: \(error)"]
        }

        var failures: [String] = []
        if ieeeBits(1) != golden.oneBits {
            failures.append("Double bit layout mismatch: \(ieeeBits(1))")
        }

        compareAnchors(golden.anchors.cow, HornCurves.cow, sex: "cow", failures: &failures)
        compareAnchors(golden.anchors.bull, HornCurves.bull, sex: "bull", failures: &failures)

        if golden.percentCases.count < 400 {
            failures.append("percent case count looks short: \(golden.percentCases.count)")
        }
        for item in golden.percentCases {
            guard let sex = AnimalSex(rawValue: item.sex) else {
                failures.append("unknown sex \(item.sex)")
                continue
            }
            let got = ieeeBits(HornEngine.percentOfMature(sex: sex, ageMonths: item.age))
            if got != item.bits.lowercased() {
                failures.append("percent \(item.sex) age \(item.age): got \(got) expected \(item.bits)")
            }
        }

        if golden.ageCases.count < 100 {
            failures.append("age case count looks short: \(golden.ageCases.count)")
        }
        for item in golden.ageCases {
            guard let birth = CivilDate.parse(item.birth), let measurement = CivilDate.parse(item.measurement) else {
                failures.append("bad age dates \(item.birth) \(item.measurement)")
                continue
            }
            let months = birth.monthsUntil(measurement)
            if months != item.months {
                failures.append("months \(item.birth) -> \(item.measurement): got \(months) expected \(item.months)")
            }
        }

        for item in golden.formatCases {
            let label = HornEngine.formatAge(months: item.months)
            if label != item.label {
                failures.append("formatAge \(item.months): got \(label) expected \(item.label)")
            }
        }

        for item in golden.toFixedCases {
            guard let value = doubleFromBits(item.bits) else {
                failures.append("bad toFixed bits \(item.bits)")
                continue
            }
            let text = JSNumberFormat.toFixed(value, digits: item.digits)
            if text != item.text {
                failures.append("toFixed \(item.bits) digits \(item.digits): got \(text) expected \(item.text)")
            }
        }

        if golden.predictions.isEmpty {
            failures.append("no prediction cases")
        }
        for item in golden.predictions {
            checkPrediction(item, failures: &failures)
        }
        for item in golden.errors {
            checkError(item, failures: &failures)
        }
        return failures
    }

    private static func compareAnchors(_ anchors: [GoldenFile.Anchor], _ milestones: [GrowthMilestone], sex: String, failures: inout [String]) {
        guard anchors.count == milestones.count else {
            failures.append("\(sex) anchor count \(milestones.count) expected \(anchors.count)")
            return
        }
        for (anchor, milestone) in zip(anchors, milestones) {
            if milestone.ageMonths != anchor.age {
                failures.append("\(sex) anchor age \(milestone.ageMonths) expected \(anchor.age)")
            }
            let got = ieeeBits(milestone.percent)
            if got != anchor.bits.lowercased() {
                failures.append("\(sex) anchor \(anchor.age) bits \(got) expected \(anchor.bits)")
            }
        }
    }

    private static func checkPrediction(_ item: PredictionCase, failures: inout [String]) {
        let title = "\(item.sex) \(item.birth) \(item.measurement) \(item.ttt)"
        guard let sex = AnimalSex(rawValue: item.sex),
              let birth = CivilDate.parse(item.birth),
              let measurement = CivilDate.parse(item.measurement),
              let parsed = Double(item.ttt),
              let exact = doubleFromBits(item.tttBits) else {
            failures.append("bad prediction input \(title)")
            return
        }
        if ieeeBits(parsed) != item.tttBits.lowercased() {
            failures.append("\(title) parsed ttt bits \(ieeeBits(parsed)) expected \(item.tttBits)")
        }
        let months = birth.monthsUntil(measurement)
        if months != item.ageMonths {
            failures.append("\(title) age \(months) expected \(item.ageMonths)")
        }
        guard case .success(let prediction) = HornEngine.predict(
            sex: sex,
            birth: birth,
            measurement: measurement,
            tipToTip: exact
        ) else {
            failures.append("\(title) did not predict")
            return
        }
        expect(ieeeBits(prediction.percentOfMature), item.percentBits, "\(title) percent", &failures)
        expect(ieeeBits(prediction.multiplier), item.multiplierBits, "\(title) multiplier", &failures)
        expect(ieeeBits(prediction.matureInches), item.matureBits, "\(title) mature", &failures)
        expect(prediction.matureLabel, item.matureLabel, "\(title) mature label", &failures)
        expect(prediction.percentLabel, item.percentLabel, "\(title) percent label", &failures)
        expect(prediction.multiplierLabel, item.multiplierLabel, "\(title) multiplier label", &failures)
        expect(prediction.progressLabel, item.progressLabel, "\(title) progress label", &failures)
        expect(prediction.ageLabel, item.ageLabel, "\(title) age label", &failures)
        guard prediction.milestones.count == item.rows.count else {
            failures.append("\(title) row count \(prediction.milestones.count)")
            return
        }
        for (row, expected) in zip(prediction.milestones, item.rows) {
            let rowTitle = "\(title) @ \(expected.ageMonths)"
            if row.ageMonths != expected.ageMonths {
                failures.append("\(rowTitle) age \(row.ageMonths)")
            }
            expect(row.ageLabel, expected.ageLabel, "\(rowTitle) age label", &failures)
            expect(ieeeBits(row.percentOfMature), expected.percentBits, "\(rowTitle) percent bits", &failures)
            expect(row.percentLabel, expected.percentLabel, "\(rowTitle) percent label", &failures)
            expect(ieeeBits(row.predictedInches), expected.predictedBits, "\(rowTitle) predicted bits", &failures)
            expect(row.predictedLabel, expected.predictedLabel, "\(rowTitle) predicted label", &failures)
            expect(ieeeBits(row.growthLeftInches), expected.growthLeftBits, "\(rowTitle) growth bits", &failures)
            expect(row.growthLeftLabel, expected.growthLeftLabel, "\(rowTitle) growth label", &failures)
            if row.isCurrentAge != expected.current {
                failures.append("\(rowTitle) current \(row.isCurrentAge) expected \(expected.current)")
            }
        }
    }

    private static func checkError(_ item: ErrorCase, failures: inout [String]) {
        guard let sex = AnimalSex(rawValue: item.sex),
              let birth = CivilDate.parse(item.birth),
              let measurement = CivilDate.parse(item.measurement),
              let tip = Double(item.ttt) else {
            failures.append("bad error input \(item.ttt)")
            return
        }
        switch HornEngine.predict(sex: sex, birth: birth, measurement: measurement, tipToTip: tip) {
        case .failure(let error):
            if error.rawValue != item.error {
                failures.append("error \(item.birth) \(item.ttt): got \(error.rawValue) expected \(item.error)")
            }
        case .success:
            failures.append("expected \(item.error) for \(item.ttt)")
        }
    }

    private static func expect(_ got: String, _ expected: String, _ label: String, _ failures: inout [String]) {
        if got.lowercased() != expected.lowercased() {
            failures.append("\(label): got \(got) expected \(expected)")
        }
    }
}

enum EngineExtras {
    static func run() -> [String] {
        var failures: [String] = []
        let birth = CivilDate(year: 2020, month: 1, day: 1)
        let measurement = CivilDate(year: 2022, month: 1, day: 1)
        if case .success = HornEngine.predict(sex: .cow, birth: birth, measurement: measurement, tipToTip: .nan) {
            failures.append("NaN should be rejected")
        }
        if case .success = HornEngine.predict(sex: .cow, birth: birth, measurement: measurement, tipToTip: .infinity) {
            failures.append("infinity should be rejected")
        }
        if HornEngine.parseInches("42,5") != 42.5 {
            failures.append("comma inches")
        }
        if HornEngine.parseInches("  18.25 ") != 18.25 {
            failures.append("trimmed inches")
        }
        if HornEngine.parseInches("") != nil || HornEngine.parseInches("abc") != nil {
            failures.append("invalid inches parsed")
        }
        guard case .success(let minimum) = HornEngine.predict(sex: .bull, birth: birth, measurement: measurement, tipToTip: 5) else {
            failures.append("5 inches should predict")
            return failures
        }
        if minimum.tipToTip != 5 {
            failures.append("minimum tape was changed")
        }
        let young = HornEngine.percentOfMature(sex: .cow, ageMonths: 0)
        let six = HornEngine.percentOfMature(sex: .cow, ageMonths: 6)
        if young != six {
            failures.append("under 6 months should use the 6-month percent")
        }
        let old = HornEngine.percentOfMature(sex: .bull, ageMonths: 400)
        let fifteen = HornEngine.percentOfMature(sex: .bull, ageMonths: 180)
        if old != fifteen {
            failures.append("over 180 months should use the 15-year percent")
        }
        return failures
    }
}

private struct GoldenFile: Decodable {
    struct Anchor: Decodable {
        let age: Double
        let bits: String
    }

    struct Anchors: Decodable {
        let cow: [Anchor]
        let bull: [Anchor]
    }

    struct PercentCase: Decodable {
        let sex: String
        let age: Double
        let bits: String
    }

    struct AgeCase: Decodable {
        let birth: String
        let measurement: String
        let months: Int
    }

    struct FormatCase: Decodable {
        let months: Int
        let label: String
    }

    struct ToFixedCase: Decodable {
        let bits: String
        let digits: Int
        let text: String
    }

    struct Row: Decodable {
        let ageMonths: Int
        let ageLabel: String
        let percentBits: String
        let percentLabel: String
        let predictedBits: String
        let predictedLabel: String
        let growthLeftBits: String
        let growthLeftLabel: String
        let current: Bool
    }

    let oneBits: String
    let anchors: Anchors
    let percentCases: [PercentCase]
    let ageCases: [AgeCase]
    let formatCases: [FormatCase]
    let toFixedCases: [ToFixedCase]
    let predictions: [PredictionCase]
    let errors: [ErrorCase]
}

private struct PredictionCase: Decodable {
    let sex: String
    let birth: String
    let measurement: String
    let ttt: String
    let tttBits: String
    let ageMonths: Int
    let ageLabel: String
    let percentBits: String
    let multiplierBits: String
    let matureBits: String
    let matureLabel: String
    let percentLabel: String
    let multiplierLabel: String
    let progressLabel: String
    let rows: [GoldenFile.Row]
}

private struct ErrorCase: Decodable {
    let sex: String
    let birth: String
    let measurement: String
    let ttt: String
    let error: String
}

private func ieeeBits(_ value: Double) -> String {
    String(format: "%016llx", value.bitPattern)
}

private func doubleFromBits(_ hex: String) -> Double? {
    guard let bits = UInt64(hex, radix: 16) else { return nil }
    return Double(bitPattern: bits)
}
