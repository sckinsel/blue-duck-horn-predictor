import Foundation
#if !LINUX_PARITY
@testable import BlueDuckHornPredictor
#endif

enum HerdChecks {
    static func run() -> [String] {
        var failures: [String] = []
        let root = FileManager.default.temporaryDirectory
            .appendingPathComponent("horn-herd-\(UUID().uuidString)", isDirectory: true)
        defer { try? FileManager.default.removeItem(at: root) }
        do {
            try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
            let url = root.appendingPathComponent("herd.json")
            if !HerdRepository.load(from: url).animals.isEmpty {
                failures.append("missing file should load empty")
            }

            let birth = CivilDate(year: 2020, month: 3, day: 15)
            let firstTape = CivilDate(year: 2023, month: 3, day: 15)
            let now = Date(timeIntervalSince1970: 1_700_000_000)
            var repository = HerdRepository()
            let animal = try repository.addAnimal(
                name: "  TT   Jaguar Laura  ",
                sex: .cow,
                dateOfBirth: birth,
                measurementDate: firstTape,
                tipToTip: 62.5,
                now: now,
                id: UUID(uuidString: "AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE")!,
                measurementID: UUID(uuidString: "11111111-2222-3333-4444-555555555555")!
            )
            if animal.name != "TT Jaguar Laura" {
                failures.append("name was not collapsed: \(animal.name)")
            }
            if animal.measurementsByDate.count != 1 {
                failures.append("expected one tape")
            }

            let longName = String(repeating: "N", count: 70)
            let capped = try HerdRepository.normalizedName(longName)
            if capped.count != 60 {
                failures.append("name cap \(capped.count)")
            }

            do {
                try repository.addAnimal(
                    name: "   ",
                    sex: .bull,
                    dateOfBirth: birth,
                    measurementDate: firstTape,
                    tipToTip: 40
                )
                failures.append("blank name should throw")
            } catch HerdRepositoryError.emptyName {
            } catch {
                failures.append("blank name threw \(error)")
            }

            do {
                try repository.addMeasurement(animalID: animal.id, date: firstTape, tipToTip: 4.5)
                failures.append("short tape should throw")
            } catch HerdRepositoryError.tipToTipTooSmall {
            } catch {
                failures.append("short tape threw \(error)")
            }

            let beforeBirth = CivilDate(year: 2020, month: 3, day: 14)
            do {
                try repository.addMeasurement(animalID: animal.id, date: beforeBirth, tipToTip: 20)
                failures.append("tape before birth should throw")
            } catch HerdRepositoryError.measurementBeforeBirth {
            } catch {
                failures.append("early tape threw \(error)")
            }

            let second = CivilDate(year: 2024, month: 3, day: 14)
            let secondID = try repository.addMeasurement(
                animalID: animal.id,
                date: second,
                tipToTip: 70,
                now: now.addingTimeInterval(10)
            )
            let replaced = try repository.addMeasurement(
                animalID: animal.id,
                date: firstTape,
                tipToTip: 63,
                measurementID: UUID()
            )
            if replaced != animal.measurements[0].id {
                failures.append("same-day tape should keep its id")
            }
            guard let stored = repository.animals.first(where: { $0.id == animal.id }) else {
                failures.append("animal missing after tapes")
                return failures
            }
            if stored.measurements.count != 2 {
                failures.append("same-day tape inserted a duplicate")
            }
            if stored.measurementsByDate.map(\.tipToTip) != [63, 70] {
                failures.append("tapes not ordered: \(stored.measurementsByDate.map(\.tipToTip))")
            }
            if stored.latestMeasurement?.id != secondID {
                failures.append("latest tape should be the later date")
            }
            if case .success(let prediction) = stored.prediction(for: stored.measurementsByDate[0]) {
                if prediction.ageMonths != 36 {
                    failures.append("saved cow age \(prediction.ageMonths)")
                }
            } else {
                failures.append("saved cow did not predict")
            }

            try repository.updateAnimal(
                id: animal.id,
                name: "Laura",
                sex: .cow,
                dateOfBirth: birth,
                now: now.addingTimeInterval(20)
            )
            if repository.animals.first?.name != "Laura" {
                failures.append("rename failed")
            }
            let snapshot = repository
            do {
                try repository.updateAnimal(id: animal.id, name: " ", sex: .bull, dateOfBirth: birth)
                failures.append("blank rename should throw")
            } catch HerdRepositoryError.emptyName {
            } catch {
                failures.append("blank rename threw \(error)")
            }
            if repository.animals.first?.sex != snapshot.animals.first?.sex {
                failures.append("failed rename changed sex")
            }

            try repository.save(to: url)
            let loaded = HerdRepository.load(from: url)
            guard let roundTrip = loaded.animals.first else {
                failures.append("round trip lost the animal")
                return failures
            }
            if roundTrip.name != "Laura" || roundTrip.sex != .cow || roundTrip.dateOfBirth != birth {
                failures.append("round trip fields drifted")
            }
            if roundTrip.measurements.map(\.tipToTip) != stored.measurements.map(\.tipToTip) {
                failures.append("round trip tapes drifted")
            }
            if abs(roundTrip.createdAt.timeIntervalSince1970 - now.timeIntervalSince1970) > 0.001 {
                failures.append("createdAt drifted")
            }

            try repository.deleteMeasurement(animalID: animal.id, measurementID: secondID)
            if repository.animals.first?.measurements.count != 1 {
                failures.append("delete tape failed")
            }
            try repository.deleteMeasurement(animalID: animal.id, measurementID: replaced)
            if repository.animals.first?.measurements.isEmpty != true {
                failures.append("animal should remain with no tapes")
            }
            do {
                try repository.deleteMeasurement(animalID: animal.id, measurementID: secondID)
                failures.append("missing tape should throw")
            } catch HerdRepositoryError.measurementNotFound {
            } catch {
                failures.append("missing tape threw \(error)")
            }
            try repository.deleteAnimal(id: animal.id)
            if !repository.animals.isEmpty {
                failures.append("delete animal failed")
            }
            do {
                try repository.deleteAnimal(id: animal.id)
                failures.append("missing animal should throw")
            } catch HerdRepositoryError.animalNotFound {
            } catch {
                failures.append("missing animal threw \(error)")
            }

            try Data("{".utf8).write(to: url)
            let recovered = HerdRepository.load(from: url)
            if !recovered.animals.isEmpty {
                failures.append("corrupt file should load empty")
            }
            if FileManager.default.fileExists(atPath: url.path) {
                failures.append("corrupt file should be moved aside")
            }
            let names = try FileManager.default.contentsOfDirectory(atPath: root.path)
            if !names.contains(where: { $0.hasPrefix("herd-unreadable-") }) {
                failures.append("corrupt backup missing: \(names)")
            }
        } catch {
            failures.append("herd checks threw \(error)")
        }
        return failures
    }
}
