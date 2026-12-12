import Foundation
import UIKit

/// App Store screenshot fixture. Nothing here runs unless the process was
/// launched with `-SCREENSHOT_DEMO`. A normal launch keeps the empty herd file.
enum ScreenshotDemo {
    static let launchArgument = "-SCREENSHOT_DEMO"
    static let screenArgument = "-SCREENSHOT_SCREEN"
    static let tokenArgument = "-SCREENSHOT_TOKEN"
    static let readyFileName = "screenshot-ready"

    /// The Predict tab fixture: a 12-month cow taped at 36 inches.
    static let featuredBirth = CivilDate(year: 2025, month: 3, day: 15)
    static let featuredMeasurement = CivilDate(year: 2026, month: 3, day: 15)
    static let featuredTipToTip = 36.0
    static let featuredTipText = "36"

    enum Screen: String {
        case predict
        case herd
        case methodology
    }

    static func isEnabled(arguments: [String] = ProcessInfo.processInfo.arguments) -> Bool {
        arguments.contains(launchArgument)
    }

    static func screen(arguments: [String] = ProcessInfo.processInfo.arguments) -> Screen {
        guard isEnabled(arguments: arguments),
              let raw = value(after: screenArgument, in: arguments),
              let parsed = Screen(rawValue: raw.lowercased()) else {
            return .predict
        }
        return parsed
    }

    static func token(arguments: [String] = ProcessInfo.processInfo.arguments) -> String {
        guard isEnabled(arguments: arguments) else { return "" }
        return value(after: tokenArgument, in: arguments) ?? ""
    }

    static func scriptedBirth(arguments: [String] = ProcessInfo.processInfo.arguments) -> CivilDate? {
        isEnabled(arguments: arguments) ? featuredBirth : nil
    }

    static func scriptedMeasurement(arguments: [String] = ProcessInfo.processInfo.arguments) -> CivilDate? {
        isEnabled(arguments: arguments) ? featuredMeasurement : nil
    }

    static func tipText(arguments: [String] = ProcessInfo.processInfo.arguments) -> String {
        isEnabled(arguments: arguments) ? featuredTipText : ""
    }

    static func showsMethodology(arguments: [String] = ProcessInfo.processInfo.arguments) -> Bool {
        isEnabled(arguments: arguments) && screen(arguments: arguments) == .methodology
    }

    static func initialTab(arguments: [String] = ProcessInfo.processInfo.arguments) -> AppTab {
        guard isEnabled(arguments: arguments) else { return .predict }
        return screen(arguments: arguments) == .herd ? .herd : .predict
    }

    /// In-memory herd for the Herd tab. These animals are never written to `herd.json`.
    static func sampleAnimals(now: Date = Date(timeIntervalSince1970: 1_773_014_400)) -> [HerdAnimal] {
        [
            HerdAnimal(
                id: UUID(uuidString: "A1000001-0000-4000-8000-000000000001")!,
                name: "TT Jaguar Laura",
                sex: .cow,
                dateOfBirth: featuredBirth,
                measurements: [
                    HornMeasurement(
                        id: UUID(uuidString: "B1000001-0000-4000-8000-000000000001")!,
                        date: featuredMeasurement,
                        tipToTip: featuredTipToTip
                    )
                ],
                createdAt: now,
                updatedAt: now
            ),
            HerdAnimal(
                id: UUID(uuidString: "A1000001-0000-4000-8000-000000000002")!,
                name: "Blue Duck Duchess",
                sex: .cow,
                dateOfBirth: CivilDate(year: 2021, month: 4, day: 18),
                measurements: [
                    HornMeasurement(
                        id: UUID(uuidString: "B1000001-0000-4000-8000-000000000002")!,
                        date: CivilDate(year: 2023, month: 4, day: 18),
                        tipToTip: 58.5
                    ),
                    HornMeasurement(
                        id: UUID(uuidString: "B1000001-0000-4000-8000-000000000003")!,
                        date: CivilDate(year: 2025, month: 4, day: 18),
                        tipToTip: 79.25
                    )
                ],
                createdAt: now,
                updatedAt: now
            ),
            HerdAnimal(
                id: UUID(uuidString: "A1000001-0000-4000-8000-000000000003")!,
                name: "Blue Duck 214",
                sex: .bull,
                dateOfBirth: CivilDate(year: 2023, month: 5, day: 2),
                measurements: [
                    HornMeasurement(
                        id: UUID(uuidString: "B1000001-0000-4000-8000-000000000004")!,
                        date: CivilDate(year: 2025, month: 5, day: 2),
                        tipToTip: 68
                    )
                ],
                createdAt: now,
                updatedAt: now
            )
        ]
    }

    /// Clears a previous ready marker and turns off UIKit animation so the shot is stable.
    @MainActor
    static func prepareLaunch() {
        guard isEnabled() else { return }
        UIView.setAnimationsEnabled(false)
        try? FileManager.default.removeItem(at: readyURL())
    }

    @MainActor
    static func markReady() {
        guard isEnabled() else { return }
        let url = readyURL()
        do {
            try FileManager.default.createDirectory(
                at: url.deletingLastPathComponent(),
                withIntermediateDirectories: true
            )
            let marker = token().isEmpty ? screen().rawValue : token()
            try Data((marker + "\n").utf8).write(to: url, options: .atomic)
            print("SCREENSHOT_READY")
        } catch {
            print("SCREENSHOT_READY_FAILED \(error.localizedDescription)")
        }
    }

    static func readyURL(fileManager: FileManager = .default) -> URL {
        fileManager.urls(for: .documentDirectory, in: .userDomainMask)[0]
            .appendingPathComponent(readyFileName)
    }

    private static func value(after flag: String, in arguments: [String]) -> String? {
        guard let index = arguments.firstIndex(of: flag), arguments.indices.contains(index + 1) else {
            return nil
        }
        let value = arguments[index + 1]
        guard !value.hasPrefix("-") else { return nil }
        return value
    }
}
