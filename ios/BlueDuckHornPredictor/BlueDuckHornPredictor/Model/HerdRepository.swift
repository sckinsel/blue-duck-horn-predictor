import Foundation

struct HornMeasurement: Codable, Identifiable, Equatable {
    var id: UUID
    var date: CivilDate
    var tipToTip: Double
}

struct HerdAnimal: Codable, Identifiable, Equatable {
    var id: UUID
    var name: String
    var sex: AnimalSex
    var dateOfBirth: CivilDate
    var measurements: [HornMeasurement]
    var createdAt: Date
    var updatedAt: Date

    var measurementsByDate: [HornMeasurement] {
        measurements.sorted { lhs, rhs in
            if lhs.date != rhs.date { return lhs.date < rhs.date }
            return lhs.id.uuidString < rhs.id.uuidString
        }
    }

    var latestMeasurement: HornMeasurement? {
        measurementsByDate.last
    }

    func prediction(for measurement: HornMeasurement) -> Result<HornPrediction, HornPredictionError> {
        HornEngine.predict(
            sex: sex,
            birth: dateOfBirth,
            measurement: measurement.date,
            tipToTip: measurement.tipToTip
        )
    }
}

enum HerdRepositoryError: Error, Equatable, LocalizedError {
    case emptyName
    case tipToTipTooSmall
    case invalidTipToTip
    case measurementBeforeBirth
    case animalNotFound
    case measurementNotFound

    var errorDescription: String? {
        switch self {
        case .emptyName:
            return "Enter a name or tag."
        case .tipToTipTooSmall:
            return "Tip-to-tip must be at least 5 inches."
        case .invalidTipToTip:
            return "Enter a tip-to-tip measurement in inches."
        case .measurementBeforeBirth:
            return "Measurement date cannot be before the date of birth."
        case .animalNotFound:
            return "That animal is no longer in the herd."
        case .measurementNotFound:
            return "That measurement is no longer saved."
        }
    }
}

/// On-device herd file. Animals, sex, dates of birth, and every tape stay in one JSON document.
struct HerdRepository: Equatable {
    private(set) var animals: [HerdAnimal]

    init(animals: [HerdAnimal] = []) {
        self.animals = animals
    }

    static func load(from url: URL) -> HerdRepository {
        guard FileManager.default.fileExists(atPath: url.path) else {
            return HerdRepository()
        }
        do {
            let data = try Data(contentsOf: url)
            let animals = try Self.decoder.decode([HerdAnimal].self, from: data)
            return HerdRepository(animals: animals)
        } catch {
            let stamp = Int(Date().timeIntervalSince1970)
            let backup = url.deletingLastPathComponent()
                .appendingPathComponent("herd-unreadable-\(stamp).json")
            try? FileManager.default.moveItem(at: url, to: backup)
            return HerdRepository()
        }
    }

    func save(to url: URL) throws {
        let folder = url.deletingLastPathComponent()
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let data = try Self.encoder.encode(animals)
        try data.write(to: url, options: .atomic)
    }

    @discardableResult
    mutating func addAnimal(
        name: String,
        sex: AnimalSex,
        dateOfBirth: CivilDate,
        measurementDate: CivilDate,
        tipToTip: Double,
        now: Date = Date(),
        id: UUID = UUID(),
        measurementID: UUID = UUID()
    ) throws -> HerdAnimal {
        let cleaned = try Self.normalizedName(name)
        let inches = try Self.validatedTip(tipToTip)
        guard measurementDate >= dateOfBirth else { throw HerdRepositoryError.measurementBeforeBirth }
        let animal = HerdAnimal(
            id: id,
            name: cleaned,
            sex: sex,
            dateOfBirth: dateOfBirth,
            measurements: [HornMeasurement(id: measurementID, date: measurementDate, tipToTip: inches)],
            createdAt: now,
            updatedAt: now
        )
        animals.append(animal)
        return animal
    }

    mutating func updateAnimal(
        id: UUID,
        name: String,
        sex: AnimalSex,
        dateOfBirth: CivilDate,
        now: Date = Date()
    ) throws {
        let cleaned = try Self.normalizedName(name)
        guard let index = animals.firstIndex(where: { $0.id == id }) else {
            throw HerdRepositoryError.animalNotFound
        }
        animals[index].name = cleaned
        animals[index].sex = sex
        animals[index].dateOfBirth = dateOfBirth
        animals[index].updatedAt = now
    }

    mutating func deleteAnimal(id: UUID) throws {
        guard let index = animals.firstIndex(where: { $0.id == id }) else {
            throw HerdRepositoryError.animalNotFound
        }
        animals.remove(at: index)
    }

    /// A second tape on the same calendar day replaces the earlier number and keeps its id.
    @discardableResult
    mutating func addMeasurement(
        animalID: UUID,
        date: CivilDate,
        tipToTip: Double,
        now: Date = Date(),
        measurementID: UUID = UUID()
    ) throws -> UUID {
        let inches = try Self.validatedTip(tipToTip)
        guard let index = animals.firstIndex(where: { $0.id == animalID }) else {
            throw HerdRepositoryError.animalNotFound
        }
        guard date >= animals[index].dateOfBirth else { throw HerdRepositoryError.measurementBeforeBirth }
        if let existing = animals[index].measurements.firstIndex(where: { $0.date == date }) {
            animals[index].measurements[existing].tipToTip = inches
            animals[index].updatedAt = now
            return animals[index].measurements[existing].id
        }
        animals[index].measurements.append(HornMeasurement(id: measurementID, date: date, tipToTip: inches))
        animals[index].updatedAt = now
        return measurementID
    }

    mutating func deleteMeasurement(animalID: UUID, measurementID: UUID, now: Date = Date()) throws {
        guard let index = animals.firstIndex(where: { $0.id == animalID }) else {
            throw HerdRepositoryError.animalNotFound
        }
        guard let measurementIndex = animals[index].measurements.firstIndex(where: { $0.id == measurementID }) else {
            throw HerdRepositoryError.measurementNotFound
        }
        animals[index].measurements.remove(at: measurementIndex)
        animals[index].updatedAt = now
    }

    static func normalizedName(_ raw: String) throws -> String {
        let collapsed = raw.split(whereSeparator: \.isWhitespace).joined(separator: " ")
        guard !collapsed.isEmpty else { throw HerdRepositoryError.emptyName }
        return String(collapsed.prefix(60))
    }

    private static func validatedTip(_ value: Double) throws -> Double {
        guard value.isFinite else { throw HerdRepositoryError.invalidTipToTip }
        guard value >= HornLimits.minimumTipToTip else { throw HerdRepositoryError.tipToTipTooSmall }
        return value
    }

    private static let encoder: JSONEncoder = {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        encoder.dateEncodingStrategy = .secondsSince1970
        return encoder
    }()

    private static let decoder: JSONDecoder = {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .secondsSince1970
        return decoder
    }()
}
