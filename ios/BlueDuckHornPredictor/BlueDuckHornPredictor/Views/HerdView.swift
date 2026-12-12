import SwiftUI

struct HerdView: View {
    @Environment(HerdStore.self) private var store
    @Binding var tab: AppTab
    @State private var query = ""

    private var animals: [HerdAnimal] {
        let sorted = store.animals.sorted {
            $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending
        }
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return sorted }
        return sorted.filter { $0.name.localizedCaseInsensitiveContains(trimmed) }
    }

    var body: some View {
        NavigationStack {
            Group {
                if store.animals.isEmpty {
                    emptyState
                } else {
                    herdList
                }
            }
            .background(FarmBackground())
            .navigationTitle("Herd")
            .navigationBarTitleDisplayMode(.large)
            .toolbarBackground(FarmTheme.navy, for: .navigationBar)
            .toolbarBackground(.visible, for: .navigationBar)
            .toolbarColorScheme(.dark, for: .navigationBar)
            .navigationDestination(for: UUID.self) { id in
                AnimalDetailView(animalID: id)
            }
            .task {
                guard ScreenshotDemo.isEnabled(), ScreenshotDemo.screen() == .herd else { return }
                try? await Task.sleep(nanoseconds: 900_000_000)
                ScreenshotDemo.markReady()
            }
        }
    }

    private var emptyState: some View {
        VStack(spacing: 16) {
            Image("LogoCream")
                .resizable()
                .scaledToFit()
                .frame(width: 180)
                .accessibilityHidden(true)
            Text("No animals saved yet")
                .font(.system(.title2, design: .serif).weight(.semibold))
                .foregroundStyle(FarmTheme.cream)
            Text("A saved animal keeps its sex, date of birth, and every dated tape on this device.")
                .font(.subheadline)
                .foregroundStyle(FarmTheme.brassSoft)
                .multilineTextAlignment(.center)
                .padding(.horizontal, 28)
            BrassButton(title: "Go to Predict", systemImage: "ruler") {
                tab = .predict
            }
            .padding(.horizontal, 40)
            .padding(.top, 8)
        }
        .frame(maxWidth: 520)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private var herdList: some View {
        List {
            if animals.isEmpty {
                Text("No animals match that name or tag.")
                    .foregroundStyle(FarmTheme.muted)
                    .listRowBackground(Color.clear)
            }
            ForEach(animals) { animal in
                NavigationLink(value: animal.id) {
                    AnimalRow(animal: animal)
                }
                .listRowBackground(
                    RoundedRectangle(cornerRadius: 16, style: .continuous)
                        .fill(Color.white)
                        .padding(.vertical, 4)
                )
                .listRowSeparator(.hidden)
            }
            .onDelete(perform: delete)
        }
        .listStyle(.plain)
        .scrollContentBackground(.hidden)
        .searchable(text: $query, prompt: "Name or tag")
    }

    private func delete(at offsets: IndexSet) {
        for index in offsets {
            let id = animals[index].id
            try? store.deleteAnimal(id: id)
        }
    }
}

private struct AnimalRow: View {
    let animal: HerdAnimal

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline) {
                Text(animal.name)
                    .font(.system(.title3, design: .serif).weight(.semibold))
                    .foregroundStyle(FarmTheme.navy)
                    .lineLimit(1)
                Spacer(minLength: 8)
                Text(animal.sex.label)
                    .font(.caption.weight(.bold))
                    .foregroundStyle(FarmTheme.navy)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .background(Capsule().fill(FarmTheme.brassSoft))
            }
            if let latest = animal.latestMeasurement,
               case .success(let prediction) = animal.prediction(for: latest) {
                Text("\(prediction.matureLabel) in mature · taped \(latest.tipToTipLabel) in at \(prediction.ageLabel)")
                    .font(.subheadline)
                    .foregroundStyle(FarmTheme.ink)
                    .lineLimit(2)
                Text("\(animal.measurements.count) tape\(animal.measurements.count == 1 ? "" : "s") · born \(animal.dateOfBirth.displayString())")
                    .font(.caption)
                    .foregroundStyle(FarmTheme.muted)
            } else {
                Text("No tape yet · born \(animal.dateOfBirth.displayString())")
                    .font(.subheadline)
                    .foregroundStyle(FarmTheme.muted)
            }
        }
        .padding(.vertical, 6)
        .accessibilityElement(children: .combine)
    }
}

private extension HornMeasurement {
    var tipToTipLabel: String { JSNumberFormat.formatInches(tipToTip) }
}
