import SwiftUI

struct AnimalDetailView: View {
    @Environment(HerdStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let animalID: UUID

    @State private var selectedMeasurementID: UUID?
    @State private var showEdit = false
    @State private var showAddTape = false
    @State private var confirmDelete = false
    @State private var sharePayload: SharePayload?

    private var animal: HerdAnimal? {
        store.animals.first { $0.id == animalID }
    }

    private var selectedMeasurement: HornMeasurement? {
        guard let animal else { return nil }
        if let selectedMeasurementID,
           let match = animal.measurements.first(where: { $0.id == selectedMeasurementID }) {
            return match
        }
        return animal.latestMeasurement
    }

    private var prediction: HornPrediction? {
        guard let animal, let selectedMeasurement else { return nil }
        if case .success(let value) = animal.prediction(for: selectedMeasurement) {
            return value
        }
        return nil
    }

    var body: some View {
        ZStack {
            FarmBackground()
            if let animal {
                ScrollView {
                    VStack(spacing: 16) {
                        header(animal)
                        if let prediction {
                            projection(prediction)
                            curve(animal, prediction)
                        } else {
                            emptyTapes
                        }
                        tapeList(animal)
                        Button("Remove from Herd", role: .destructive) {
                            confirmDelete = true
                        }
                        .padding(.top, 8)
                    }
                    .padding(.horizontal, 16)
                    .padding(.bottom, 28)
                    .frame(maxWidth: 720)
                    .frame(maxWidth: .infinity)
                }
            }
        }
        .navigationTitle(animal?.name ?? "Animal")
        .navigationBarTitleDisplayMode(.inline)
        .toolbarBackground(FarmTheme.navy, for: .navigationBar)
        .toolbarBackground(.visible, for: .navigationBar)
        .toolbarColorScheme(.dark, for: .navigationBar)
        .toolbar {
            ToolbarItem(placement: .navigationBarTrailing) {
                HStack(spacing: 16) {
                    Button {
                        share()
                    } label: {
                        Image(systemName: "square.and.arrow.up")
                    }
                    .disabled(prediction == nil)
                    .accessibilityLabel("Share prediction card")
                    Button {
                        showEdit = true
                    } label: {
                        Image(systemName: "pencil")
                    }
                    .accessibilityLabel("Edit animal")
                }
            }
        }
        .onAppear {
            if selectedMeasurementID == nil {
                selectedMeasurementID = animal?.latestMeasurement?.id
            }
        }
        .onChange(of: store.animals.contains { $0.id == animalID }) { _, exists in
            if !exists { dismiss() }
        }
        .confirmationDialog("Remove this animal?", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("Remove", role: .destructive) {
                try? store.deleteAnimal(id: animalID)
            }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("The tapes stay on this device until you remove them. Nothing is stored anywhere else.")
        }
        .sheet(isPresented: $showEdit) {
            if let animal {
                EditAnimalSheet(animal: animal) { name, sex, birth in
                    try store.updateAnimal(id: animal.id, name: name, sex: sex, dateOfBirth: birth)
                    showEdit = false
                }
            }
        }
        .sheet(isPresented: $showAddTape) {
            if let animal {
                AddTapeSheet(animal: animal) { date, inches in
                    let id = try store.addMeasurement(animalID: animal.id, date: date, tipToTip: inches)
                    selectedMeasurementID = id
                    showAddTape = false
                }
            }
        }
        .sheet(item: $sharePayload) { payload in
            ActivitySheet(image: payload.image, title: payload.title)
                .ignoresSafeArea()
        }
    }

    private func header(_ animal: HerdAnimal) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(animal.sex.label)
                    .font(.caption.weight(.bold))
                    .foregroundStyle(FarmTheme.navy)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .background(Capsule().fill(FarmTheme.brassSoft))
                Spacer()
            }
            Text("Born \(animal.dateOfBirth.displayString())")
                .font(.subheadline)
                .foregroundStyle(FarmTheme.ink)
            let today = CivilDate(Date())
            if today >= animal.dateOfBirth {
                Text("Age today \(HornEngine.formatAge(months: animal.dateOfBirth.monthsUntil(today)))")
                    .font(.subheadline)
                    .foregroundStyle(FarmTheme.muted)
            }
        }
        .farmCard()
    }

    private func projection(_ prediction: HornPrediction) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Projected Mature Tip-to-Tip")
                .font(.caption.weight(.semibold))
                .tracking(1.1)
                .textCase(.uppercase)
                .foregroundStyle(FarmTheme.muted)
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(prediction.matureLabel)
                    .font(.system(size: 48, weight: .bold, design: .serif))
                    .foregroundStyle(FarmTheme.navy)
                    .minimumScaleFactor(0.5)
                    .lineLimit(1)
                Text("in")
                    .font(.title3.weight(.semibold))
                    .foregroundStyle(FarmTheme.muted)
            }
            Text(prediction.subtitle)
                .font(.subheadline)
                .foregroundStyle(FarmTheme.muted)
            HStack(spacing: 8) {
                StatTile(value: prediction.percentLabel, label: "% of mature")
                StatTile(value: prediction.multiplierLabel, label: "Multiplier")
                StatTile(value: prediction.progressLabel, label: "Progress")
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .farmCard()
        .accessibilityElement(children: .combine)
    }

    private func curve(_ animal: HerdAnimal, _ prediction: HornPrediction) -> some View {
        let tapes = animal.measurementsByDate.compactMap { measurement -> ChartTape? in
            guard measurement.date >= animal.dateOfBirth else { return nil }
            return ChartTape(
                id: measurement.id,
                ageMonths: animal.dateOfBirth.monthsUntil(measurement.date),
                inches: measurement.tipToTip,
                isSelected: measurement.id == selectedMeasurement?.id
            )
        }
        return VStack(alignment: .leading, spacing: 14) {
            Text("Tapes Against the v6 Curve")
                .font(.system(.title3, design: .serif).weight(.semibold))
                .foregroundStyle(FarmTheme.navy)
            GrowthChart(
                sex: animal.sex,
                matureInches: prediction.matureInches,
                highlightAge: prediction.ageMonths,
                highlightInches: prediction.tipToTip,
                otherTapes: tapes
            )
        }
        .farmCard()
    }

    private var emptyTapes: some View {
        Text("Add a tape to project this animal.")
            .font(.subheadline)
            .foregroundStyle(FarmTheme.ink)
            .frame(maxWidth: .infinity, alignment: .leading)
            .farmCard()
    }

    private func tapeList(_ animal: HerdAnimal) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Tapes")
                .font(.system(.title3, design: .serif).weight(.semibold))
                .foregroundStyle(FarmTheme.navy)
            Text("A tape on a date that already exists replaces that day's number. Each row shows the mature size that tape implies.")
                .font(.caption)
                .foregroundStyle(FarmTheme.muted)
                .fixedSize(horizontal: false, vertical: true)
            if animal.measurements.isEmpty {
                Text("No tapes yet.")
                    .font(.subheadline)
                    .foregroundStyle(FarmTheme.muted)
            }
            ForEach(animal.measurementsByDate) { measurement in
                tapeRow(animal, measurement)
            }
            BrassButton(title: "Add Tape", systemImage: "plus") {
                showAddTape = true
            }
        }
        .farmCard()
    }

    private func tapeRow(_ animal: HerdAnimal, _ measurement: HornMeasurement) -> some View {
        let selected = measurement.id == selectedMeasurement?.id
        return HStack(alignment: .top, spacing: 10) {
            Button {
                selectedMeasurementID = measurement.id
            } label: {
                VStack(alignment: .leading, spacing: 3) {
                    Text(measurement.date.displayString())
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(FarmTheme.navy)
                    if measurement.date < animal.dateOfBirth {
                        Text("Before the date of birth")
                            .font(.caption)
                            .foregroundStyle(FarmTheme.warning)
                    } else if case .success(let row) = animal.prediction(for: measurement) {
                        Text("\(JSNumberFormat.formatInches(measurement.tipToTip)) in at \(row.ageLabel) · implies \(row.matureLabel) in")
                            .font(.caption)
                            .foregroundStyle(FarmTheme.ink)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .buttonStyle(.plain)
            Button {
                try? store.deleteMeasurement(animalID: animal.id, measurementID: measurement.id)
                if selectedMeasurementID == measurement.id {
                    selectedMeasurementID = nil
                }
            } label: {
                Image(systemName: "trash")
                    .foregroundStyle(FarmTheme.warning)
            }
            .accessibilityLabel("Remove tape on \(measurement.date.displayString())")
        }
        .padding(10)
        .background(
            RoundedRectangle(cornerRadius: 10, style: .continuous)
                .fill(selected ? FarmTheme.brass.opacity(0.16) : FarmTheme.cardFill)
        )
    }

    private func share() {
        guard let animal, let prediction else { return }
        let card = ShareCardView(
            animalName: animal.name,
            sexLabel: prediction.sex.label,
            ageLabel: prediction.ageLabel,
            measurementDate: prediction.measurementDate.displayString(),
            tipToTipLabel: prediction.tipToTipLabel,
            matureLabel: prediction.matureLabel,
            percentLabel: prediction.percentLabel,
            multiplierLabel: prediction.multiplierLabel
        )
        guard let image = ShareCardRenderer.image(for: card) else { return }
        sharePayload = SharePayload(image: image, title: "Horn prediction — \(animal.name)")
    }
}

private struct EditAnimalSheet: View {
    @Environment(\.dismiss) private var dismiss
    let animal: HerdAnimal
    let onSave: (String, AnimalSex, CivilDate) throws -> Void

    @State private var name: String
    @State private var sex: AnimalSex
    @State private var birthDate: Date
    @State private var errorMessage: String?

    init(animal: HerdAnimal, onSave: @escaping (String, AnimalSex, CivilDate) throws -> Void) {
        self.animal = animal
        self.onSave = onSave
        _name = State(initialValue: animal.name)
        _sex = State(initialValue: animal.sex)
        _birthDate = State(initialValue: animal.dateOfBirth.date())
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Animal") {
                    TextField("Name or tag", text: $name, prompt: Text("Name or tag").foregroundStyle(FarmTheme.muted))
                        .textInputAutocapitalization(.words)
                        .foregroundStyle(FarmTheme.navy)
                        .tint(FarmTheme.navy)
                    Picker("Sex", selection: $sex) {
                        ForEach(AnimalSex.allCases) { item in
                            Text(item.label).tag(item)
                        }
                    }
                    .foregroundStyle(FarmTheme.navy)
                    .tint(FarmTheme.navy)
                    DatePicker(
                        "Date of birth",
                        selection: $birthDate,
                        in: CivilDate.pickerStart...CivilDate.pickerEnd,
                        displayedComponents: .date
                    )
                    .foregroundStyle(FarmTheme.navy)
                    .tint(FarmTheme.navy)
                }
                if animal.measurements.contains(where: { $0.date < CivilDate(birthDate) }) {
                    Text("One or more tapes fall before this date of birth. They stay saved and are marked on the animal until you remove them.")
                        .font(.footnote)
                        .foregroundStyle(FarmTheme.warning)
                }
                if let errorMessage {
                    Text(errorMessage)
                        .foregroundStyle(FarmTheme.warning)
                }
            }
            .navigationTitle("Edit Animal")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        do {
                            try onSave(name, sex, CivilDate(birthDate))
                        } catch {
                            errorMessage = error.localizedDescription
                        }
                    }
                    .disabled(name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }
        }
    }
}

private struct AddTapeSheet: View {
    @Environment(\.dismiss) private var dismiss
    let animal: HerdAnimal
    let onSave: (CivilDate, Double) throws -> Void

    @State private var date = Date()
    @State private var tipText = ""
    @State private var errorMessage: String?
    @FocusState private var focused: Bool

    private var replacesExisting: Bool {
        animal.measurements.contains { $0.date == CivilDate(date) }
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Tape") {
                    DatePicker(
                        "Date",
                        selection: $date,
                        in: animal.dateOfBirth.date()...CivilDate.pickerEnd,
                        displayedComponents: .date
                    )
                    .foregroundStyle(FarmTheme.navy)
                    .tint(FarmTheme.navy)
                    TextField("Tip-to-tip inches", text: $tipText, prompt: Text("Tip-to-tip inches").foregroundStyle(FarmTheme.muted))
                        .keyboardType(.decimalPad)
                        .foregroundStyle(FarmTheme.navy)
                        .tint(FarmTheme.navy)
                        .focused($focused)
                }
                if replacesExisting {
                    Text("A tape is already saved on this date. Saving replaces that number.")
                        .font(.footnote)
                        .foregroundStyle(FarmTheme.ink)
                }
                if let errorMessage {
                    Text(errorMessage)
                        .foregroundStyle(FarmTheme.warning)
                }
            }
            .navigationTitle("Add Tape")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        guard let inches = HornEngine.parseInches(tipText) else { return }
                        do {
                            try onSave(CivilDate(date), inches)
                        } catch {
                            errorMessage = error.localizedDescription
                        }
                    }
                    .disabled(HornEngine.parseInches(tipText) == nil)
                }
                ToolbarItemGroup(placement: .keyboard) {
                    Spacer()
                    Button("Done") { focused = false }
                }
            }
            .onAppear { focused = true }
        }
        .presentationDetents([.medium, .large])
    }
}
