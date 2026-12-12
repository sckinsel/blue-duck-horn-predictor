import Foundation
import Observation

/// Observable wrapper around the on-device herd file. The app never sends this file anywhere.
@MainActor
@Observable
final class HerdStore {
    private(set) var animals: [HerdAnimal] = []
    private var repository: HerdRepository
    private let fileURL: URL
    private let persists: Bool

    /// `-SCREENSHOT_DEMO` keeps the sample herd in memory and does not touch `herd.json`.
    init(arguments: [String] = ProcessInfo.processInfo.arguments) {
        if ScreenshotDemo.isEnabled(arguments: arguments) {
            fileURL = FileManager.default.temporaryDirectory
                .appendingPathComponent("horn-screenshot-\(UUID().uuidString).json")
            persists = false
            let seeded = ScreenshotDemo.sampleAnimals()
            repository = HerdRepository(animals: seeded)
            animals = seeded
            return
        }

        let url = Self.herdFileURL()
        fileURL = url
        persists = true
        repository = HerdRepository.load(from: url)
        animals = repository.animals
    }

    nonisolated static func herdFileURL(fileManager: FileManager = .default) -> URL {
        let base = fileManager.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? fileManager.temporaryDirectory
        return base
            .appendingPathComponent("BlueDuckHornPredictor", isDirectory: true)
            .appendingPathComponent("herd.json")
    }

    init(previewAnimals: [HerdAnimal]) {
        fileURL = FileManager.default.temporaryDirectory.appendingPathComponent("horn-preview-\(UUID().uuidString).json")
        persists = false
        repository = HerdRepository(animals: previewAnimals)
        animals = previewAnimals
    }

    static func preview() -> HerdStore {
        let laura = HerdAnimal(
            id: UUID(),
            name: "TT Jaguar Laura",
            sex: .cow,
            dateOfBirth: CivilDate(year: 2021, month: 3, day: 12),
            measurements: [
                HornMeasurement(id: UUID(), date: CivilDate(year: 2022, month: 3, day: 12), tipToTip: 28),
                HornMeasurement(id: UUID(), date: CivilDate(year: 2024, month: 3, day: 12), tipToTip: 62.5)
            ],
            createdAt: Date(),
            updatedAt: Date()
        )
        let bull = HerdAnimal(
            id: UUID(),
            name: "Blue Duck 214",
            sex: .bull,
            dateOfBirth: CivilDate(year: 2023, month: 5, day: 2),
            measurements: [
                HornMeasurement(id: UUID(), date: CivilDate(year: 2024, month: 11, day: 2), tipToTip: 46)
            ],
            createdAt: Date(),
            updatedAt: Date()
        )
        return HerdStore(previewAnimals: [laura, bull])
    }

    @discardableResult
    func addAnimal(
        name: String,
        sex: AnimalSex,
        dateOfBirth: CivilDate,
        measurementDate: CivilDate,
        tipToTip: Double
    ) throws -> HerdAnimal {
        var copy = repository
        let animal = try copy.addAnimal(
            name: name,
            sex: sex,
            dateOfBirth: dateOfBirth,
            measurementDate: measurementDate,
            tipToTip: tipToTip
        )
        try commit(copy)
        return animal
    }

    func updateAnimal(id: UUID, name: String, sex: AnimalSex, dateOfBirth: CivilDate) throws {
        var copy = repository
        try copy.updateAnimal(id: id, name: name, sex: sex, dateOfBirth: dateOfBirth)
        try commit(copy)
    }

    func deleteAnimal(id: UUID) throws {
        var copy = repository
        try copy.deleteAnimal(id: id)
        try commit(copy)
    }

    @discardableResult
    func addMeasurement(animalID: UUID, date: CivilDate, tipToTip: Double) throws -> UUID {
        var copy = repository
        let id = try copy.addMeasurement(animalID: animalID, date: date, tipToTip: tipToTip)
        try commit(copy)
        return id
    }

    func deleteMeasurement(animalID: UUID, measurementID: UUID) throws {
        var copy = repository
        try copy.deleteMeasurement(animalID: animalID, measurementID: measurementID)
        try commit(copy)
    }

    private func commit(_ copy: HerdRepository) throws {
        if persists {
            try copy.save(to: fileURL)
        }
        repository = copy
        animals = copy.animals
    }
}
