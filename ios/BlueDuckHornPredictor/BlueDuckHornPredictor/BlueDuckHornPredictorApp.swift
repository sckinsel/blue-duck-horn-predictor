import SwiftUI

@main
struct BlueDuckHornPredictorApp: App {
    @State private var store = HerdStore()

    init() {
        FarmTheme.applyChrome()
        ScreenshotDemo.prepareLaunch()
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(store)
                .preferredColorScheme(.light)
        }
    }
}
