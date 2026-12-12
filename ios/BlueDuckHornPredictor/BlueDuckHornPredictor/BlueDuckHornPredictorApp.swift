import SwiftUI

@main
struct BlueDuckHornPredictorApp: App {
    @State private var store = HerdStore()

    init() {
        FarmTheme.applyChrome()
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(store)
        }
    }
}
