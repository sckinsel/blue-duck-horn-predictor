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

    static func animal(from data: Data) throws -> HiredHandAnimal {
        let payload = try JSONDecoder().decode(Payload.self, from: data)
        let inches = payload.latestTtt.flatMap { value -> Double? in
            value.isFinite && value > 0 ? value : nil
        }
        return HiredHandAnimal(
            name: payload.name.flatMap { try? HerdRepository.normalizedName($0) },
            sex: AnimalSex(rawValue: payload.sex ?? ""),
            birth: payload.dob.flatMap(CivilDate.parse),
            measurementDate: payload.latestTttDate.flatMap(CivilDate.parse),
            tipToTip: inches
        )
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

    private struct Payload: Decodable {
        var name: String?
        var dob: String?
        var sex: String?
        var latestTtt: Double?
        var latestTttDate: String?
    }

    private struct ErrorBody: Decodable {
        var error: String?
    }
}
