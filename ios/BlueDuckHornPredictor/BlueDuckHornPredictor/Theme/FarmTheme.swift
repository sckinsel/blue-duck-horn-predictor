import SwiftUI
import UIKit

enum FarmTheme {
    static let navyUI = UIColor(red: 14.0 / 255.0, green: 31.0 / 255.0, blue: 56.0 / 255.0, alpha: 1)
    static let navyLightUI = UIColor(red: 27.0 / 255.0, green: 53.0 / 255.0, blue: 87.0 / 255.0, alpha: 1)
    static let navyDeepUI = UIColor(red: 11.0 / 255.0, green: 24.0 / 255.0, blue: 44.0 / 255.0, alpha: 1)
    static let brassUI = UIColor(red: 200.0 / 255.0, green: 155.0 / 255.0, blue: 60.0 / 255.0, alpha: 1)
    static let brassBrightUI = UIColor(red: 214.0 / 255.0, green: 170.0 / 255.0, blue: 74.0 / 255.0, alpha: 1)
    static let brassDeepUI = UIColor(red: 185.0 / 255.0, green: 137.0 / 255.0, blue: 44.0 / 255.0, alpha: 1)
    static let brassSoftUI = UIColor(red: 230.0 / 255.0, green: 207.0 / 255.0, blue: 148.0 / 255.0, alpha: 1)
    static let creamUI = UIColor(red: 250.0 / 255.0, green: 245.0 / 255.0, blue: 232.0 / 255.0, alpha: 1)
    static let fieldUI = UIColor(red: 251.0 / 255.0, green: 250.0 / 255.0, blue: 246.0 / 255.0, alpha: 1)
    static let mutedUI = UIColor(red: 107.0 / 255.0, green: 106.0 / 255.0, blue: 102.0 / 255.0, alpha: 1)
    static let lineUI = UIColor(red: 229.0 / 255.0, green: 223.0 / 255.0, blue: 208.0 / 255.0, alpha: 1)
    static let cardFillUI = UIColor(red: 244.0 / 255.0, green: 241.0 / 255.0, blue: 234.0 / 255.0, alpha: 1)

    static let navy = Color(uiColor: navyUI)
    static let navyLight = Color(uiColor: navyLightUI)
    static let navyDeep = Color(uiColor: navyDeepUI)
    static let brass = Color(uiColor: brassUI)
    static let brassBright = Color(uiColor: brassBrightUI)
    static let brassDeep = Color(uiColor: brassDeepUI)
    static let brassSoft = Color(uiColor: brassSoftUI)
    static let cream = Color(uiColor: creamUI)
    static let field = Color(uiColor: fieldUI)
    static let muted = Color(uiColor: mutedUI)
    static let line = Color(uiColor: lineUI)
    static let cardFill = Color(uiColor: cardFillUI)
    static let ink = Color(red: 47.0 / 255.0, green: 58.0 / 255.0, blue: 74.0 / 255.0)
    static let warning = Color(red: 122.0 / 255.0, green: 42.0 / 255.0, blue: 36.0 / 255.0)

    static func applyChrome() {
        let segmented = UISegmentedControl.appearance()
        segmented.selectedSegmentTintColor = navyUI
        segmented.backgroundColor = fieldUI
        segmented.setTitleTextAttributes([.foregroundColor: UIColor.white], for: .selected)
        segmented.setTitleTextAttributes([.foregroundColor: mutedUI], for: .normal)

        let navigation = UINavigationBarAppearance()
        navigation.configureWithOpaqueBackground()
        navigation.backgroundColor = navyUI
        navigation.titleTextAttributes = [
            .foregroundColor: creamUI,
            .font: UIFont.systemFont(ofSize: 17, weight: .semibold)
        ]
        navigation.largeTitleTextAttributes = [
            .foregroundColor: creamUI,
            .font: UIFont.systemFont(ofSize: 34, weight: .bold)
        ]
        let navigationBar = UINavigationBar.appearance()
        navigationBar.tintColor = brassSoftUI
        navigationBar.standardAppearance = navigation
        navigationBar.scrollEdgeAppearance = navigation
        navigationBar.compactAppearance = navigation

        let tab = UITabBarAppearance()
        tab.configureWithOpaqueBackground()
        tab.backgroundColor = navyUI
        let normal = tab.stackedLayoutAppearance.normal
        normal.iconColor = brassSoftUI.withAlphaComponent(0.65)
        normal.titleTextAttributes = [.foregroundColor: brassSoftUI.withAlphaComponent(0.65)]
        let selected = tab.stackedLayoutAppearance.selected
        selected.iconColor = brassUI
        selected.titleTextAttributes = [.foregroundColor: brassUI]
        let tabBar = UITabBar.appearance()
        tabBar.standardAppearance = tab
        tabBar.scrollEdgeAppearance = tab
    }
}

enum FarmLinks {
    static let website = URL(string: "https://www.blueduckfarmtx.com")!
    static let privacy = URL(string: "https://sckinsel.github.io/blue-duck-horn-predictor/privacy.html")!
}

enum AppTab: Hashable {
    case predict
    case herd
}
