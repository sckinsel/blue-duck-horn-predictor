import SwiftUI

struct MethodologyView: View {
    @Environment(\.dismiss) private var dismiss

    private var version: String {
        let short = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.0"
        let build = Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "1"
        return "\(short) (\(build))"
    }

    var body: some View {
        NavigationStack {
            ZStack {
                FarmBackground()
                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        VStack(spacing: 10) {
                            Image("LogoCream")
                                .resizable()
                                .scaledToFit()
                                .frame(maxWidth: 180)
                                .frame(maxWidth: .infinity)
                            Text("Horn Predictor")
                                .font(.system(.title, design: .serif).weight(.bold))
                                .foregroundStyle(Color.white)
                                .frame(maxWidth: .infinity)
                            Text(HornEngine.versionLabel)
                                .font(.subheadline)
                                .foregroundStyle(FarmTheme.brassSoft)
                                .frame(maxWidth: .infinity)
                        }

                        card("The v6 curves") {
                            Text("Cow projections use the adjusted empirical curve from 703 Arrowhead cows born in 2016 or later, compiled in December 2026. The schedule is adjusted for growth after 84 months so it keeps approaching maturity instead of stopping at a seven-year tape.")
                            Text("Bull projections use the empirical curve from 100 Arrowhead Club 100, 90, and 80 bulls, compiled in November 2026.")
                            Text("A 12-month cow is about 35% of mature horn. A 12-month bull is about 42%.")
                        }

                        card("How a projection is made") {
                            Text("Age is the number of whole calendar months between the date of birth and the measurement date. If the measurement's day of the month is earlier than the birth day, that month is not counted yet. That is the same rule the Blue Duck Farm website uses.")
                            Text("The curve gives the percent of mature horn at that age. Between the published ages the percent is a straight line. Younger than 6 months uses the 6-month percent. Older than 180 months, 15 years, uses the 15-year percent, 99.5%.")
                            Text("Projected mature tip-to-tip is the tape divided by that percent. The milestone table scales the mature size back onto each age. The chart draws the same curve and places the tape on it.")
                            Text("These are herd averages. An animal can finish above or below the projection. Taping again and comparing the mature size each tape implies is the useful check.")
                        }

                        card("Percent of mature horn") {
                            curveBlock(.cow)
                            curveBlock(.bull)
                        }

                        card("On this device") {
                            Text("The herd is saved only on this iPhone or iPad. The projection is calculated on the device. The app does not have an account and does not collect analytics. Sharing a card uses the system share sheet, and only if you tap Share.")
                            Text("Pasting a Hired Hand link and tapping Load sends that address to the Blue Duck reader so the name and the latest tape can fill in. That lookup is not stored. The herd file still stays on this device.")
                            Text("Deleting the app deletes the saved herd with it.")
                        }

                        VStack(alignment: .leading, spacing: 12) {
                            Link(destination: FarmLinks.website) {
                                Label("blueduckfarmtx.com", systemImage: "safari")
                            }
                            Link(destination: FarmLinks.privacy) {
                                Label("Privacy & Support", systemImage: "hand.raised")
                            }
                        }
                        .font(.body.weight(.semibold))
                        .foregroundStyle(FarmTheme.navy)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .farmCard()

                        Text("Version \(version)")
                            .font(.caption)
                            .foregroundStyle(FarmTheme.brassSoft)
                            .frame(maxWidth: .infinity)
                    }
                    .padding(16)
                    .frame(maxWidth: 720)
                    .frame(maxWidth: .infinity)
                }
            }
            .navigationTitle("Methodology")
            .navigationBarTitleDisplayMode(.inline)
            .toolbarBackground(FarmTheme.navy, for: .navigationBar)
            .toolbarBackground(.visible, for: .navigationBar)
            .toolbarColorScheme(.dark, for: .navigationBar)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
            }
        }
    }

    private func card(_ title: String, @ViewBuilder content: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title)
                .font(.system(.title3, design: .serif).weight(.semibold))
                .foregroundStyle(FarmTheme.navy)
            content()
                .font(.subheadline)
                .foregroundStyle(FarmTheme.ink)
                .fixedSize(horizontal: false, vertical: true)
        }
        .farmCard()
    }

    private func curveBlock(_ sex: AnimalSex) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(sex.label)
                .font(.subheadline.weight(.bold))
                .foregroundStyle(FarmTheme.navy)
            ForEach(HornCurves.milestones(for: sex)) { milestone in
                HStack {
                    Text(HornEngine.formatAge(months: Int(milestone.ageMonths)))
                    Spacer()
                    Text(JSNumberFormat.toFixed(milestone.percent * 100, digits: 1) + "%")
                        .monospacedDigit()
                }
                .font(.caption)
                .foregroundStyle(FarmTheme.ink)
            }
        }
        .padding(.top, 4)
    }
}
