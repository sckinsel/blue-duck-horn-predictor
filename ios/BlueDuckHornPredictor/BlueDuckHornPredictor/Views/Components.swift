import Charts
import SwiftUI

struct FarmBackground: View {
    var body: some View {
        ZStack {
            LinearGradient(
                colors: [
                    Color(red: 29.0 / 255.0, green: 58.0 / 255.0, blue: 99.0 / 255.0),
                    FarmTheme.navy,
                    FarmTheme.navyDeep
                ],
                startPoint: .top,
                endPoint: .bottom
            )
            RadialGradient(
                colors: [Color(red: 29.0 / 255.0, green: 58.0 / 255.0, blue: 99.0 / 255.0), .clear],
                center: .top,
                startRadius: 20,
                endRadius: 520
            )
        }
        .ignoresSafeArea()
    }
}

struct BrassRule: View {
    var body: some View {
        HStack(spacing: 12) {
            LinearGradient(colors: [.clear, FarmTheme.brass], startPoint: .leading, endPoint: .trailing)
                .frame(height: 1)
            Rectangle()
                .fill(FarmTheme.brass)
                .frame(width: 8, height: 8)
                .rotationEffect(.degrees(45))
            LinearGradient(colors: [FarmTheme.brass, .clear], startPoint: .leading, endPoint: .trailing)
                .frame(height: 1)
        }
        .frame(maxWidth: 260)
        .accessibilityHidden(true)
    }
}

struct FarmCardModifier: ViewModifier {
    func body(content: Content) -> some View {
        content
            .padding(20)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color.white)
            .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
            .overlay(alignment: .top) {
                Rectangle()
                    .fill(FarmTheme.brass)
                    .frame(height: 4)
            }
            .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
            .shadow(color: .black.opacity(0.28), radius: 16, y: 10)
    }
}

extension View {
    func farmCard() -> some View {
        modifier(FarmCardModifier())
    }
}

struct SectionTitle: View {
    let index: String
    let title: String

    var body: some View {
        HStack(spacing: 10) {
            Text(index)
                .font(.subheadline.weight(.bold))
                .foregroundStyle(FarmTheme.brassSoft)
                .frame(width: 30, height: 30)
                .background(Circle().fill(FarmTheme.navy))
                .overlay(Circle().stroke(FarmTheme.brass.opacity(0.35), lineWidth: 3))
            Text(title)
                .font(.system(.title3, design: .serif).weight(.semibold))
                .foregroundStyle(FarmTheme.navy)
            Spacer(minLength: 0)
        }
    }
}

struct FieldLabel: View {
    let text: String

    var body: some View {
        Text(text)
            .font(.caption.weight(.semibold))
            .tracking(1.1)
            .foregroundStyle(FarmTheme.navy)
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct FarmHeader: View {
    var body: some View {
        VStack(spacing: 12) {
            Image("LogoCream")
                .resizable()
                .scaledToFit()
                .frame(maxWidth: 220)
                .accessibilityLabel("Blue Duck Farm")
            BrassRule()
            Text("Horn Prediction Tool")
                .font(.system(.largeTitle, design: .serif).weight(.bold))
                .foregroundStyle(Color.white)
                .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .padding(.top, 8)
    }
}

struct LauraBanner: View {
    var body: some View {
        VStack(spacing: 0) {
            Image("Laura")
                .resizable()
                .scaledToFit()
                .accessibilityLabel("TT Jaguar Laura")
            Text("TT Jaguar Laura")
                .font(.caption.weight(.semibold))
                .tracking(1.6)
                .foregroundStyle(FarmTheme.brassSoft)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 10)
                .background(
                    LinearGradient(
                        colors: [
                            Color(red: 16.0 / 255.0, green: 36.0 / 255.0, blue: 63.0 / 255.0),
                            Color(red: 12.0 / 255.0, green: 28.0 / 255.0, blue: 51.0 / 255.0)
                        ],
                        startPoint: .top,
                        endPoint: .bottom
                    )
                )
        }
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .stroke(FarmTheme.brass.opacity(0.75), lineWidth: 1)
        )
        .shadow(color: .black.opacity(0.35), radius: 16, y: 8)
    }
}

struct StatTile: View {
    let value: String
    let label: String

    var body: some View {
        VStack(spacing: 4) {
            Text(value)
                .font(.title3.weight(.bold))
                .foregroundStyle(FarmTheme.navy)
                .minimumScaleFactor(0.6)
                .lineLimit(1)
            Text(label)
                .font(.caption2.weight(.semibold))
                .foregroundStyle(FarmTheme.muted)
                .multilineTextAlignment(.center)
                .textCase(.uppercase)
                .tracking(0.4)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 12)
        .padding(.horizontal, 6)
        .background(
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                .fill(FarmTheme.cardFill)
        )
        .accessibilityElement(children: .combine)
    }
}

struct BrassButton: View {
    let title: String
    var systemImage: String?
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 8) {
                if let systemImage {
                    Image(systemName: systemImage)
                }
                Text(title)
                    .fontWeight(.heavy)
                    .textCase(.uppercase)
                    .tracking(0.6)
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 16)
            .foregroundStyle(FarmTheme.navy)
            .background(
                LinearGradient(
                    colors: [FarmTheme.brassBright, FarmTheme.brassDeep],
                    startPoint: .topLeading,
                    endPoint: .bottomTrailing
                )
            )
            .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
        }
        .buttonStyle(.plain)
    }
}

struct OutlineButton: View {
    let title: String
    var systemImage: String?
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 8) {
                if let systemImage {
                    Image(systemName: systemImage)
                }
                Text(title)
                    .fontWeight(.semibold)
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 14)
            .foregroundStyle(FarmTheme.navy)
            .background(
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .stroke(FarmTheme.brass, lineWidth: 1.5)
            )
        }
        .buttonStyle(.plain)
    }
}

struct ChartTape: Identifiable {
    let id: UUID
    let ageMonths: Int
    let inches: Double
    let isSelected: Bool
}

struct GrowthChart: View {
    let sex: AnimalSex
    let matureInches: Double
    let highlightAge: Int
    let highlightInches: Double
    var otherTapes: [ChartTape] = []

    private var domainEnd: Int {
        let oldestTape = otherTapes.map(\.ageMonths).max() ?? highlightAge
        return max(180, highlightAge, oldestTape)
    }

    private var yMax: Double {
        let tapes = otherTapes.map(\.inches) + [highlightInches, matureInches]
        return max(tapes.max() ?? matureInches, 1) * 1.12
    }

    private var xTicks: [Double] {
        var ticks = [0.0, 24, 48, 84, 120, 180].filter { $0 <= Double(domainEnd) }
        if domainEnd > 180 {
            ticks.append(Double(domainEnd))
        }
        return ticks
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Chart {
                ForEach(HornEngine.curvePoints(sex: sex, matureInches: matureInches, through: domainEnd)) { point in
                    LineMark(
                        x: .value("Age", point.ageMonths),
                        y: .value("Inches", point.inches)
                    )
                    .foregroundStyle(FarmTheme.navy)
                    .lineStyle(StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round))
                }
                RuleMark(y: .value("Mature", matureInches))
                    .foregroundStyle(FarmTheme.brass.opacity(0.9))
                    .lineStyle(StrokeStyle(lineWidth: 1, dash: [5, 4]))
                    .annotation(position: .top, alignment: .trailing) {
                        Text("Mature")
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(FarmTheme.navy)
                    }
                ForEach(otherTapes.filter { !$0.isSelected }) { tape in
                    PointMark(
                        x: .value("Age", tape.ageMonths),
                        y: .value("Inches", tape.inches)
                    )
                    .foregroundStyle(FarmTheme.navyLight)
                    .symbolSize(70)
                }
                PointMark(
                    x: .value("Age", highlightAge),
                    y: .value("Inches", highlightInches)
                )
                .foregroundStyle(FarmTheme.brassDeep)
                .symbolSize(140)
            }
            .chartXScale(domain: 0...Double(domainEnd))
            .chartYScale(domain: 0...yMax)
            .chartXAxis {
                AxisMarks(values: xTicks) { value in
                    AxisGridLine(stroke: StrokeStyle(lineWidth: 0.5))
                        .foregroundStyle(FarmTheme.line)
                    AxisValueLabel {
                        if let month = value.as(Double.self) {
                            Text("\(Int(month))")
                                .font(.caption2)
                                .foregroundStyle(FarmTheme.muted)
                        }
                    }
                }
            }
            .chartYAxis {
                AxisMarks { value in
                    AxisGridLine(stroke: StrokeStyle(lineWidth: 0.5))
                        .foregroundStyle(FarmTheme.line)
                    AxisValueLabel {
                        if let inches = value.as(Double.self) {
                            Text("\(Int(inches.rounded()))")
                                .font(.caption2)
                                .foregroundStyle(FarmTheme.muted)
                        }
                    }
                }
            }
            .frame(height: 230)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Growth curve. Measured \(JSNumberFormat.formatInches(highlightInches)) inches at \(highlightAge) months. Projected mature \(JSNumberFormat.formatInches(matureInches)) inches.")

            Text("Navy line is the v6 curve scaled to this projection. The brass dot is the selected tape. Age is in months.")
                .font(.caption)
                .foregroundStyle(FarmTheme.muted)
                .fixedSize(horizontal: false, vertical: true)
        }
    }
}

struct MilestoneTable: View {
    let rows: [MilestoneProjection]

    var body: some View {
        VStack(spacing: 0) {
            ViewThatFits(in: .horizontal) {
                header("Age", "% of Mature", "Predicted Horn", "Growth Left")
                header("Age", "% Mature", "Predicted", "Left")
            }
            ForEach(rows) { row in
                HStack(spacing: 6) {
                    cell(row.ageLabel, weight: .semibold)
                    cell(row.percentLabel)
                    cell(row.predictedLabel)
                    cell(row.growthLeftLabel)
                }
                .padding(.vertical, 9)
                .padding(.horizontal, 6)
                .background(row.isCurrentAge ? FarmTheme.brass.opacity(0.16) : Color.clear)
                .overlay(alignment: .leading) {
                    if row.isCurrentAge {
                        Rectangle()
                            .fill(FarmTheme.brass)
                            .frame(width: 3)
                    }
                }
                .overlay(alignment: .bottom) {
                    Rectangle()
                        .fill(FarmTheme.line)
                        .frame(height: 1)
                }
                .accessibilityElement(children: .combine)
                .accessibilityLabel(accessibilityText(row))
            }
        }
    }

    private func header(_ age: String, _ percent: String, _ predicted: String, _ left: String) -> some View {
        HStack(spacing: 6) {
            headerCell(age)
            headerCell(percent)
            headerCell(predicted)
            headerCell(left)
        }
        .padding(.horizontal, 6)
        .padding(.bottom, 6)
        .overlay(alignment: .bottom) {
            Rectangle()
                .fill(FarmTheme.line)
                .frame(height: 2)
        }
    }

    private func headerCell(_ text: String) -> some View {
        Text(text)
            .font(.caption2.weight(.bold))
            .foregroundStyle(FarmTheme.muted)
            .textCase(.uppercase)
            .tracking(0.4)
            .frame(maxWidth: .infinity, alignment: .leading)
            .lineLimit(1)
            .minimumScaleFactor(0.7)
    }

    private func cell(_ text: String, weight: Font.Weight = .regular) -> some View {
        Text(text)
            .font(.subheadline.weight(weight))
            .foregroundStyle(FarmTheme.navy)
            .frame(maxWidth: .infinity, alignment: .leading)
            .lineLimit(1)
            .minimumScaleFactor(0.7)
    }

    private func accessibilityText(_ row: MilestoneProjection) -> String {
        let marker = row.isCurrentAge ? "Current age. " : ""
        return "\(marker)\(row.ageLabel), \(row.percentLabel) of mature, predicted \(row.predictedLabel), growth left \(row.growthLeftLabel)"
    }
}
