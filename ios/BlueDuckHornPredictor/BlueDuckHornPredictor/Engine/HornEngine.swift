import Foundation

/// Sex on the v6 curve. Cows and bulls do not share a schedule.
enum AnimalSex: String, Codable, CaseIterable, Identifiable {
    case cow
    case bull

    var id: String { rawValue }

    var label: String {
        switch self {
        case .cow: return "Cow"
        case .bull: return "Bull"
        }
    }
}

enum HornLimits {
    /// The website rejects a tape under 5 inches and still projects anything at or above that.
    static let minimumTipToTip = 5.0
}

struct GrowthMilestone: Identifiable, Equatable {
    var id: Double { ageMonths }
    let ageMonths: Double
    let percent: Double
}

enum HornCurves {
    /// Adjusted empirical curve from 703 Arrowhead cows born 2016+ (December 2026),
    /// adjusted for growth after 84 months.
    static let cow: [GrowthMilestone] = [
        GrowthMilestone(ageMonths: 6, percent: 0.194),
        GrowthMilestone(ageMonths: 12, percent: 0.352),
        GrowthMilestone(ageMonths: 18, percent: 0.509),
        GrowthMilestone(ageMonths: 24, percent: 0.621),
        GrowthMilestone(ageMonths: 36, percent: 0.752),
        GrowthMilestone(ageMonths: 48, percent: 0.830),
        GrowthMilestone(ageMonths: 60, percent: 0.879),
        GrowthMilestone(ageMonths: 84, percent: 0.934),
        GrowthMilestone(ageMonths: 120, percent: 0.965),
        GrowthMilestone(ageMonths: 180, percent: 0.995)
    ]

    /// Empirical curve from 100 Arrowhead Club 100/90/80 bulls (November 2026).
    static let bull: [GrowthMilestone] = [
        GrowthMilestone(ageMonths: 6, percent: 0.2310),
        GrowthMilestone(ageMonths: 12, percent: 0.4208),
        GrowthMilestone(ageMonths: 18, percent: 0.6375),
        GrowthMilestone(ageMonths: 24, percent: 0.7634),
        GrowthMilestone(ageMonths: 36, percent: 0.8873),
        GrowthMilestone(ageMonths: 48, percent: 0.9389),
        GrowthMilestone(ageMonths: 60, percent: 0.9597),
        GrowthMilestone(ageMonths: 84, percent: 0.9781),
        GrowthMilestone(ageMonths: 120, percent: 0.9948),
        GrowthMilestone(ageMonths: 180, percent: 0.995)
    ]

    static func milestones(for sex: AnimalSex) -> [GrowthMilestone] {
        switch sex {
        case .cow: return cow
        case .bull: return bull
        }
    }
}

enum HornPredictionError: String, Error, Equatable, LocalizedError {
    case measurementBeforeBirth
    case tipToTipTooSmall
    case invalidTipToTip

    var errorDescription: String? {
        switch self {
        case .measurementBeforeBirth:
            return "Measurement date cannot be before the date of birth."
        case .tipToTipTooSmall:
            return "Tip-to-tip must be at least 5 inches."
        case .invalidTipToTip:
            return "Enter a tip-to-tip measurement in inches."
        }
    }
}

struct MilestoneProjection: Identifiable, Equatable {
    var id: Int { ageMonths }
    let ageMonths: Int
    let ageLabel: String
    let percentOfMature: Double
    let percentLabel: String
    let predictedInches: Double
    let predictedLabel: String
    let growthLeftInches: Double
    let growthLeftLabel: String
    let isCurrentAge: Bool
}

struct CurvePoint: Identifiable, Equatable {
    var id: Double { ageMonths }
    let ageMonths: Double
    let inches: Double
}

struct HornPrediction: Equatable {
    let sex: AnimalSex
    let birth: CivilDate
    let measurementDate: CivilDate
    let ageMonths: Int
    let ageLabel: String
    let tipToTip: Double
    let tipToTipLabel: String
    let percentOfMature: Double
    let percentLabel: String
    let multiplier: Double
    let multiplierLabel: String
    let matureInches: Double
    let matureLabel: String
    let progressFraction: Double
    let progressLabel: String
    let milestones: [MilestoneProjection]
    let subtitle: String
}

/// v6 horn curves and the age, interpolation, and mature-size math from `index.html`.
enum HornEngine {
    static let versionLabel = "v6 (703 cows / 100 bulls, Dec 2026)"

    static let dataNote = "These projections use 703 Arrowhead cows (Dec 2026, adjusted for post-7-year growth) and 100 Arrowhead Club 100/90/80 bulls (Nov 2026). A 12-month cow is about 35% of mature horn; a 12-month bull is about 42%. Individual animals can exceed or fall short of the average."

    /// Ages shown in the milestone table on the website.
    static let milestoneAges = [6, 12, 18, 24, 36, 48, 60, 84, 120, 180]

    static func parseInches(_ text: String) -> Double? {
        var trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return nil }
        if trimmed.contains(","), !trimmed.contains(".") {
            trimmed = trimmed.replacingOccurrences(of: ",", with: ".")
        }
        guard let value = Double(trimmed), value.isFinite else { return nil }
        return value
    }

    static func formatAge(months: Int) -> String {
        let years = months / 12
        let remainder = months % 12
        if years == 0 { return "\(remainder) mo" }
        if remainder == 0 { return "\(years) yr" }
        return "\(years) yr \(remainder) mo"
    }

    /// Piecewise linear percent of mature horn. Below 6 months the 6-month percent is used.
    /// At and beyond 180 months the 15-year percent is used. The fallback `0.99` matches the website.
    static func percentOfMature(sex: AnimalSex, ageMonths: Double) -> Double {
        let milestones = HornCurves.milestones(for: sex)
        if ageMonths <= milestones[0].ageMonths {
            return milestones[0].percent
        }
        if ageMonths >= milestones[milestones.count - 1].ageMonths {
            return milestones[milestones.count - 1].percent
        }
        for index in 0..<(milestones.count - 1) {
            let start = milestones[index]
            let end = milestones[index + 1]
            if ageMonths >= start.ageMonths && ageMonths <= end.ageMonths {
                let t = (ageMonths - start.ageMonths) / (end.ageMonths - start.ageMonths)
                return start.percent + t * (end.percent - start.percent)
            }
        }
        return 0.99
    }

    static func predict(
        sex: AnimalSex,
        birth: CivilDate,
        measurement: CivilDate,
        tipToTip: Double
    ) -> Result<HornPrediction, HornPredictionError> {
        guard tipToTip.isFinite else { return .failure(.invalidTipToTip) }
        guard tipToTip >= HornLimits.minimumTipToTip else { return .failure(.tipToTipTooSmall) }
        guard measurement >= birth else { return .failure(.measurementBeforeBirth) }

        let ageMonths = birth.monthsUntil(measurement)
        let percent = percentOfMature(sex: sex, ageMonths: Double(ageMonths))
        let multiplier = 1 / percent
        let mature = tipToTip * multiplier
        let rows = milestoneAges.map { age in
            milestoneRow(sex: sex, age: age, mature: mature, ageMonths: ageMonths)
        }
        let progress = min(100, percent * 100)
        let ageLabel = formatAge(months: ageMonths)
        let tipLabel = JSNumberFormat.formatInches(tipToTip)

        return .success(HornPrediction(
            sex: sex,
            birth: birth,
            measurementDate: measurement,
            ageMonths: ageMonths,
            ageLabel: ageLabel,
            tipToTip: tipToTip,
            tipToTipLabel: tipLabel,
            percentOfMature: percent,
            percentLabel: JSNumberFormat.toFixed(percent * 100, digits: 1) + "%",
            multiplier: multiplier,
            multiplierLabel: JSNumberFormat.toFixed(multiplier, digits: 3) + "x",
            matureInches: mature,
            matureLabel: JSNumberFormat.toFixed(mature, digits: 1),
            progressFraction: min(1, max(0, percent)),
            progressLabel: JSNumberFormat.toFixed(progress, digits: 1) + "%",
            milestones: rows,
            subtitle: "\(sex.label) · Measured \(tipLabel)\" at \(ageLabel)"
        ))
    }

    static func curvePoints(sex: AnimalSex, matureInches: Double, through lastMonth: Int) -> [CurvePoint] {
        let end = max(180, lastMonth)
        return (0...end).map { month in
            let age = Double(month)
            return CurvePoint(
                ageMonths: age,
                inches: matureInches * percentOfMature(sex: sex, ageMonths: age)
            )
        }
    }

    private static func milestoneRow(sex: AnimalSex, age: Int, mature: Double, ageMonths: Int) -> MilestoneProjection {
        let percent = percentOfMature(sex: sex, ageMonths: Double(age))
        let predicted = mature * percent
        let growthLeft = max(0, mature - predicted)
        let growthLabel = growthLeft < 0.3
            ? "\u{2014}"
            : "+" + JSNumberFormat.toFixed(growthLeft, digits: 1) + "\""
        return MilestoneProjection(
            ageMonths: age,
            ageLabel: formatAge(months: age),
            percentOfMature: percent,
            percentLabel: JSNumberFormat.toFixed(percent * 100, digits: 1) + "%",
            predictedInches: predicted,
            predictedLabel: JSNumberFormat.toFixed(predicted, digits: 1) + "\"",
            growthLeftInches: growthLeft,
            growthLeftLabel: growthLabel,
            isCurrentAge: abs(age - ageMonths) <= 3
        )
    }
}
