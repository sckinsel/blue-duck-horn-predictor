import SwiftUI

struct RootView: View {
    @State private var tab: AppTab = ScreenshotDemo.initialTab()

    var body: some View {
        TabView(selection: $tab) {
            PredictView(tab: $tab)
                .tabItem { Label("Predict", systemImage: "ruler") }
                .tag(AppTab.predict)
            HerdView(tab: $tab)
                .tabItem { Label("Herd", systemImage: "tag") }
                .tag(AppTab.herd)
        }
        .tint(FarmTheme.brass)
    }
}
