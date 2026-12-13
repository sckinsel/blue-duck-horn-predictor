import Foundation

@main
struct LinuxParityMain {
    static func main() {
        do {
            guard CommandLine.arguments.count == 2 else {
                fputs("usage: parity golden.json\n", stderr)
                exit(2)
            }
            let data = try Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))
            let failures = ParityRunner.check(data: data) + EngineExtras.run() + HerdChecks.run() + HiredHandImportChecks.run()
            if failures.isEmpty {
                print("All parity and herd checks passed.")
            } else {
                for failure in failures.prefix(40) {
                    print(failure)
                }
                print("\(failures.count) failure(s)")
                exit(1)
            }
        } catch {
            fputs("\(error)\n", stderr)
            exit(2)
        }
    }
}
