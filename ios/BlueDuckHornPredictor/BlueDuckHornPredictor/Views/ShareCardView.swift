import SwiftUI
import UIKit

struct SharePayload: Identifiable {
    let id = UUID()
    let image: UIImage
    let title: String
}

enum ShareCardCopy {
    /// Exact heading on the share card. Do not restyle this into all caps.
    static let maturityHeading = "Blue Duck Farm Horn Prediction at Maturity:"
}

struct ShareCardView: View {
    let animalName: String
    let sexLabel: String
    let ageLabel: String
    let measurementDate: String
    let tipToTipLabel: String
    let matureLabel: String
    let percentLabel: String
    let multiplierLabel: String

    private var displayName: String? {
        try? HerdRepository.normalizedName(animalName)
    }

    var body: some View {
        VStack(spacing: 0) {
            if let displayName {
                Text(displayName)
                    .font(.system(size: 36, weight: .bold, design: .serif))
                    .foregroundStyle(Color.white)
                    .multilineTextAlignment(.center)
                    .lineLimit(2)
                    .minimumScaleFactor(0.55)
                    .frame(maxWidth: .infinity)
                BrassRule()
                    .padding(.top, 12)
            }
            Text("HORN PREDICTOR")
                .font(.caption.weight(.semibold))
                .tracking(2)
                .foregroundStyle(FarmTheme.brassSoft)
                .padding(.top, displayName == nil ? 0 : 12)
            Text("\(sexLabel) · \(ageLabel)")
                .font(.subheadline.weight(.medium))
                .foregroundStyle(FarmTheme.cream.opacity(0.8))
                .padding(.top, 8)

            Rectangle()
                .fill(FarmTheme.brass)
                .frame(width: 72, height: 1)
                .padding(.vertical, 16)

            Text(ShareCardCopy.maturityHeading)
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(FarmTheme.brassSoft)
                .multilineTextAlignment(.center)
                .lineLimit(2)
                .minimumScaleFactor(0.8)
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity)
                .padding(.bottom, 6)
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(matureLabel)
                    .font(.system(size: 64, weight: .bold, design: .serif))
                    .foregroundStyle(Color.white)
                    .minimumScaleFactor(0.5)
                    .lineLimit(1)
                Text("in")
                    .font(.title2.weight(.semibold))
                    .foregroundStyle(FarmTheme.brassSoft)
            }
            Text("Measured \(tipToTipLabel)\" on \(measurementDate)")
                .font(.subheadline)
                .foregroundStyle(FarmTheme.cream.opacity(0.82))
                .multilineTextAlignment(.center)
                .padding(.top, 4)

            HStack(spacing: 8) {
                shareStat(percentLabel, "of mature")
                shareStat(multiplierLabel, "multiplier")
                shareStat(ageLabel, "at tape")
            }
            .padding(.top, 18)

            Spacer(minLength: 12)

            Text("Blue Duck Farm · \(HornEngine.versionLabel)")
                .font(.caption2.weight(.semibold))
                .foregroundStyle(FarmTheme.brassSoft)
                .multilineTextAlignment(.center)
            Text("Average curve. Individual animals can finish above or below it.")
                .font(.caption2)
                .foregroundStyle(FarmTheme.cream.opacity(0.55))
                .multilineTextAlignment(.center)
                .padding(.top, 4)
        }
        .padding(24)
        .frame(width: 360, height: 540)
        .background(FarmTheme.navy)
    }

    private func shareStat(_ value: String, _ label: String) -> some View {
        VStack(spacing: 2) {
            Text(value)
                .font(.subheadline.weight(.bold))
                .foregroundStyle(Color.white)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
            Text(label)
                .font(.caption2.weight(.semibold))
                .foregroundStyle(FarmTheme.brassSoft)
                .textCase(.uppercase)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 10)
        .background(
            RoundedRectangle(cornerRadius: 10, style: .continuous)
                .fill(Color.white.opacity(0.06))
        )
    }
}

enum ShareCardRenderer {
    @MainActor
    static func image(for card: ShareCardView) -> UIImage? {
        let content = card.frame(width: 360, height: 540)
        let renderer = ImageRenderer(content: content)
        renderer.scale = 3
        renderer.isOpaque = true
        renderer.proposedSize = ProposedViewSize(width: 360, height: 540)
        return renderer.uiImage
    }
}

struct ActivitySheet: UIViewControllerRepresentable {
    let image: UIImage
    let title: String

    func makeUIViewController(context: Context) -> UIActivityViewController {
        let item = ShareImageItem(image: image, title: title)
        let controller = UIActivityViewController(activityItems: [item], applicationActivities: nil)
        if let popover = controller.popoverPresentationController {
            popover.sourceView = controller.view
            popover.permittedArrowDirections = []
        }
        return controller
    }

    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {
        if let popover = controller.popoverPresentationController {
            let bounds = controller.view.bounds
            popover.sourceRect = CGRect(x: bounds.midX, y: bounds.midY, width: 1, height: 1)
            popover.permittedArrowDirections = []
        }
    }
}

private final class ShareImageItem: NSObject, UIActivityItemSource {
    let image: UIImage
    let title: String

    init(image: UIImage, title: String) {
        self.image = image
        self.title = title
    }

    func activityViewControllerPlaceholderItem(_ activityViewController: UIActivityViewController) -> Any {
        image
    }

    func activityViewController(
        _ activityViewController: UIActivityViewController,
        itemForActivityType activityType: UIActivity.ActivityType?
    ) -> Any? {
        image
    }

    func activityViewController(
        _ activityViewController: UIActivityViewController,
        subjectForActivityType activityType: UIActivity.ActivityType?
    ) -> String {
        title
    }
}
