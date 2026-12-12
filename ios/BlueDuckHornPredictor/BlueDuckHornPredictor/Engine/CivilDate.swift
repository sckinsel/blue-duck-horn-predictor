import Foundation

/// A calendar day with no time zone. Age math uses these fields the same way the website uses `getFullYear`, `getMonth`, and `getDate`.
struct CivilDate: Codable, Hashable, Comparable {
    var year: Int
    var month: Int
    var day: Int

    init(year: Int, month: Int, day: Int) {
        self.year = year
        self.month = month
        self.day = day
    }

    init(_ date: Date, calendar: Calendar = .current) {
        let parts = calendar.dateComponents([.year, .month, .day], from: date)
        year = parts.year ?? 2000
        month = parts.month ?? 1
        day = parts.day ?? 1
    }

    static func parse(_ iso: String) -> CivilDate? {
        let parts = iso.split(separator: "-")
        guard parts.count == 3,
              let year = Int(parts[0]),
              let month = Int(parts[1]),
              let day = Int(parts[2]),
              (1...12).contains(month),
              (1...31).contains(day) else {
            return nil
        }
        return CivilDate(year: year, month: month, day: day)
    }

    var iso: String {
        String(format: "%04d-%02d-%02d", year, month, day)
    }

    func date(calendar: Calendar = .current) -> Date {
        var parts = DateComponents()
        parts.year = year
        parts.month = month
        parts.day = day
        parts.hour = 12
        return calendar.date(from: parts) ?? Date()
    }

    func displayString(calendar: Calendar = .current) -> String {
        date(calendar: calendar).formatted(Date.FormatStyle().month(.abbreviated).day().year())
    }

    /// Whole months from this day to `other`, matching `monthsBetween` in `index.html`.
    /// The month numbers are 1-based; the website's 0-based months cancel out of the same subtraction.
    /// If the later day-of-month is earlier than the earlier day-of-month, that month is not counted yet.
    func monthsUntil(_ other: CivilDate) -> Int {
        var months = (other.year - year) * 12
        months -= month
        months += other.month
        if other.day < day {
            months -= 1
        }
        return max(0, months)
    }

    static let pickerStart = CivilDate(year: 1970, month: 1, day: 1).date()

    static var pickerEnd: Date {
        Calendar.current.date(bySettingHour: 23, minute: 59, second: 0, of: Date()) ?? Date()
    }

    static func < (lhs: CivilDate, rhs: CivilDate) -> Bool {
        (lhs.year, lhs.month, lhs.day) < (rhs.year, rhs.month, rhs.day)
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.singleValueContainer()
        let raw = try container.decode(String.self)
        guard let date = CivilDate.parse(raw) else {
            throw DecodingError.dataCorruptedError(in: container, debugDescription: "Expected YYYY-MM-DD, got \(raw)")
        }
        self = date
    }

    func encode(to encoder: Encoder) throws {
        var container = encoder.singleValueContainer()
        try container.encode(iso)
    }
}
