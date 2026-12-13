import Foundation
// URLSession is in Foundation on Apple platforms and FoundationNetworking elsewhere.
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

struct HiredHandAnimal: Equatable {
    var name: String?
    var sex: AnimalSex?
    var birth: CivilDate?
    var measurementDate: CivilDate?
    var tipToTip: Double?
}

/// Predict-form values a Hired Hand load can fill.
struct HiredHandDraft: Equatable {
    var name: String
    var sex: AnimalSex
    var birth: CivilDate
    var measurementDate: CivilDate
    var tipText: String
}

enum HiredHandImportError: Error, Equatable, LocalizedError {
    case invalidLink
    case unreadable
    case server(String)

    var errorDescription: String? {
        switch self {
        case .invalidLink:
            return "Paste a Hired Hand animal link."
        case .unreadable:
            return "Could not read that animal page."
        case .server(let message):
            return message
        }
    }
}

/// Reads a public Hired Hand animal page through the Blue Duck reader.
/// The herd file is never uploaded. Only the link the person pastes is sent.
enum HiredHandImport {
    static let readerBase = URL(string: "https://blue-duck-hiredhand-proxy.skinsel.workers.dev")!

    /// `Name` on a Hired Hand link, using the same cleanup as a saved herd name.
    static func name(in link: String) -> String? {
        guard let components = urlComponents(link) else { return nil }
        let raw = components.queryItems?
            .first { $0.name.caseInsensitiveCompare("Name") == .orderedSame }?
            .value?
            .replacingOccurrences(of: "+", with: " ")
        guard let raw else { return nil }
        return try? HerdRepository.normalizedName(raw)
    }

    static func readerURL(for link: String) -> URL? {
        let trimmed = link.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let url = URL(string: trimmed),
              let scheme = url.scheme?.lowercased(),
              scheme == "http" || scheme == "https",
              let host = url.host,
              !host.isEmpty,
              var components = URLComponents(url: readerBase, resolvingAgainstBaseURL: false) else {
            return nil
        }
        components.queryItems = [URLQueryItem(name: "url", value: trimmed)]
        return components.url
    }

    /// Reads the reader JSON, or the animal HTML when that is what came back.
    /// `dob` may be `YYYY-MM-DD`, `M/D/YYYY`, or `MMM d, yyyy`.
    static func animal(from data: Data) throws -> HiredHandAnimal {
        if let object = jsonObject(data) {
            var animal = animal(fromJSON: object)
            if animal.birth == nil, let text = String(data: data, encoding: .utf8) {
                animal.birth = birth(in: text)
            }
            return animal
        }
        if let text = String(data: data, encoding: .utf8), let birth = birth(in: text) {
            return HiredHandAnimal(
                name: nil,
                sex: nil,
                birth: birth,
                measurementDate: nil,
                tipToTip: nil
            )
        }
        throw HiredHandImportError.unreadable
    }

    /// Date of birth from a Hired Hand page or listing.
    /// An animal-detail "Date of Birth" / "Birth Date" / "DOB" field wins over a later `DOB:` line.
    static func birth(in document: String) -> CivilDate? {
        switch birthFollowingFieldLabel(in: document) {
        case .found(let date):
            return date
        case .missing:
            break
        }
        if let date = birthFollowingPlainLabel(in: document) {
            return date
        }
        if let date = birth(forJSONKey: "dob", in: document) {
            return date
        }
        return birth(forJSONKey: "dobDisplay", in: document)
    }

    /// First calendar day in `raw`. Accepts ISO dates, US numeric dates, and month names.
    static func parseDate(_ raw: String) -> CivilDate? {
        let text = plainText(raw)
        guard let regex = dateExpression else { return nil }
        let range = NSRange(text.startIndex..<text.endIndex, in: text)
        for match in regex.matches(in: text, range: range) {
            if let date = civilDate(from: match, in: text) {
                return date
            }
        }
        return nil
    }

    /// Copies the listing onto the Predict form.
    /// The date of birth is filled whenever the listing has one. A tape the person
    /// already entered stays, along with that measurement date and sex.
    static func applying(
        _ animal: HiredHandAnimal,
        link: String,
        to draft: HiredHandDraft,
        replaceMeasurement: Bool
    ) -> HiredHandDraft {
        var next = draft
        if let name = animal.name {
            next.name = name
        } else if normalized(draft.name).isEmpty, let fromLink = name(in: link) {
            next.name = fromLink
        }
        if let birth = animal.birth, isSelectable(birth) {
            next.birth = birth
        }
        guard replaceMeasurement else { return next }
        if let sex = animal.sex {
            next.sex = sex
        }
        if let measured = animal.measurementDate, isSelectable(measured) {
            next.measurementDate = measured
        }
        if let inches = animal.tipToTip {
            next.tipText = JSNumberFormat.formatInches(inches)
        }
        return next
    }

    static func load(link: String, session: URLSession = .shared) async throws -> HiredHandAnimal {
        guard let url = readerURL(for: link) else { throw HiredHandImportError.invalidLink }
        var request = URLRequest(url: url)
        request.timeoutInterval = 20
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: request)
        } catch {
            throw HiredHandImportError.unreadable
        }
        guard let http = response as? HTTPURLResponse else { throw HiredHandImportError.unreadable }
        if !(200..<300).contains(http.statusCode) {
            if let message = serverMessage(in: data) {
                throw HiredHandImportError.server(message)
            }
            throw HiredHandImportError.unreadable
        }
        do {
            return try animal(from: data)
        } catch {
            throw HiredHandImportError.unreadable
        }
    }

    private static func urlComponents(_ link: String) -> URLComponents? {
        let trimmed = link.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let components = URLComponents(string: trimmed),
              let scheme = components.scheme?.lowercased(),
              scheme == "http" || scheme == "https" else {
            return nil
        }
        return components
    }

    private static func serverMessage(in data: Data) -> String? {
        guard let body = try? JSONDecoder().decode(ErrorBody.self, from: data) else { return nil }
        let message = body.error?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        return message.isEmpty ? nil : message
    }

    private static func jsonObject(_ data: Data) -> [String: Any]? {
        (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
    }

    private static func animal(fromJSON object: [String: Any]) -> HiredHandAnimal {
        let name = text(object["name"]).flatMap { try? HerdRepository.normalizedName($0) }
        let sex = text(object["sex"]).flatMap(AnimalSex.init(rawValue:))
        let birth = text(object["dob"]).flatMap(parseDate) ?? text(object["dobDisplay"]).flatMap(parseDate)
        let measured = text(object["latestTttDate"]).flatMap(parseDate)
        return HiredHandAnimal(
            name: name,
            sex: sex,
            birth: birth,
            measurementDate: measured,
            tipToTip: positiveInches(object["latestTtt"])
        )
    }

    private static func text(_ value: Any?) -> String? {
        guard let value, !(value is NSNull) else { return nil }
        return value as? String
    }

    private static func positiveInches(_ value: Any?) -> Double? {
        let number: Double?
        if let value = value as? Double {
            number = value
        } else if let value = value as? Int {
            number = Double(value)
        } else if let value = value as? String {
            number = Double(value.trimmingCharacters(in: .whitespacesAndNewlines))
        } else if let value = value as? NSNumber {
            number = value.doubleValue
        } else {
            number = nil
        }
        guard let number, number.isFinite, number > 0 else { return nil }
        return number
    }

    private static func normalized(_ raw: String) -> String {
        (try? HerdRepository.normalizedName(raw)) ?? ""
    }

    private static func isSelectable(_ day: CivilDate) -> Bool {
        let date = day.date()
        return date >= CivilDate.pickerStart && date <= CivilDate.pickerEnd
    }

    private enum FieldBirth {
        case missing
        case found(CivilDate?)
    }

    /// The animal-detail label. A blank field stays blank so a calf's later `DOB:` is not used.
    private static func birthFollowingFieldLabel(in html: String) -> FieldBirth {
        let pattern = #"fieldLabel[^>]*>\s*(?:Date\s+of\s+Birth|Birth\s+Date|DOB)\s*:?\s*</span>([\s\S]{0,900})"#
        guard let chunk = firstCapture(in: html, pattern: pattern) else { return .missing }
        if let column = firstCapture(in: chunk, pattern: #"<div class=["']t-col[^"']*["']>\s*([\s\S]*?)</div>"#) {
            return .found(parseDate(column))
        }
        let window = String(chunk.prefix(400))
        return .found(parseDate(window))
    }

    private static func birthFollowingPlainLabel(in html: String) -> CivilDate? {
        let pattern = #"(?<!["'A-Za-z0-9])(?:Date\s+of\s+Birth|Birth\s+Date|DOB)\s*:\s*([^<\n]{0,80})"#
        for value in captures(in: html, pattern: pattern) {
            if let date = parseDate(value) {
                return date
            }
        }
        return nil
    }

    private static func birth(forJSONKey key: String, in text: String) -> CivilDate? {
        let pattern = "\"\(key)\"\\s*:\\s*\"([^\"]*)\""
        for value in captures(in: text, pattern: pattern) {
            if let date = parseDate(value) {
                return date
            }
        }
        return nil
    }

    private static func firstCapture(in text: String, pattern: String) -> String? {
        captures(in: text, pattern: pattern).first
    }

    private static func captures(in text: String, pattern: String) -> [String] {
        guard let regex = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive]) else {
            return []
        }
        let range = NSRange(text.startIndex..<text.endIndex, in: text)
        return regex.matches(in: text, range: range).compactMap { match in
            guard match.numberOfRanges > 1 else { return nil }
            let group = match.range(at: 1)
            guard group.location != NSNotFound, let swiftRange = Range(group, in: text) else { return nil }
            return String(text[swiftRange])
        }
    }

    private static let dateExpression: NSRegularExpression? = {
        let pattern = #"(\d{4})-(\d{1,2})-(\d{1,2})|(\d{1,2})/(\d{1,2})/(\d{4})|([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})|(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})"#
        return try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive])
    }()

    private static let monthNumbers: [String: Int] = [
        "jan": 1, "january": 1,
        "feb": 2, "february": 2,
        "mar": 3, "march": 3,
        "apr": 4, "april": 4,
        "may": 5,
        "jun": 6, "june": 6,
        "jul": 7, "july": 7,
        "aug": 8, "august": 8,
        "sep": 9, "sept": 9, "september": 9,
        "oct": 10, "october": 10,
        "nov": 11, "november": 11,
        "dec": 12, "december": 12,
    ]

    private static func civilDate(from match: NSTextCheckingResult, in text: String) -> CivilDate? {
        func part(_ index: Int) -> String? {
            let group = match.range(at: index)
            guard group.location != NSNotFound, let range = Range(group, in: text) else { return nil }
            return String(text[range])
        }
        if let year = part(1), let month = part(2), let day = part(3) {
            return civilDate(year: year, month: month, day: day)
        }
        if let month = part(4), let day = part(5), let year = part(6) {
            return civilDate(year: year, month: month, day: day)
        }
        if let monthName = part(7), let day = part(8), let year = part(9), let month = monthNumber(monthName) {
            return civilDate(year: year, month: month, day: day)
        }
        if let day = part(10), let monthName = part(11), let year = part(12), let month = monthNumber(monthName) {
            return civilDate(year: year, month: month, day: day)
        }
        return nil
    }

    private static func civilDate(year: String, month: String, day: String) -> CivilDate? {
        guard let year = Int(year), let month = Int(month), let day = Int(day) else { return nil }
        return civilDate(year: year, month: month, day: day)
    }

    private static func civilDate(year: String, month: Int, day: String) -> CivilDate? {
        guard let year = Int(year), let day = Int(day) else { return nil }
        return civilDate(year: year, month: month, day: day)
    }

    private static func civilDate(year: Int, month: Int, day: Int) -> CivilDate? {
        guard (1...9999).contains(year), (1...12).contains(month), (1...31).contains(day) else { return nil }
        return CivilDate(year: year, month: month, day: day)
    }

    private static func monthNumber(_ name: String) -> Int? {
        let key = name.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        return monthNumbers[key]
    }

    private static func plainText(_ raw: String) -> String {
        var text = ""
        var inTag = false
        for character in raw {
            if character == "<" {
                inTag = true
                text.append(" ")
                continue
            }
            if character == ">" {
                inTag = false
                continue
            }
            if !inTag {
                text.append(character)
            }
        }
        let entities = [
            ("&nbsp;", " "),
            ("&#160;", " "),
            ("&#xa0;", " "),
            ("&amp;", "&"),
        ]
        for (entity, replacement) in entities {
            text = text.replacingOccurrences(of: entity, with: replacement, options: [.caseInsensitive])
        }
        return text.replacingOccurrences(of: "\u{00a0}", with: " ")
    }

    private struct ErrorBody: Decodable {
        var error: String?
    }
}
