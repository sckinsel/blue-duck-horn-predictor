import SwiftUI

struct PredictView: View {
    @Environment(HerdStore.self) private var store
    @Binding var tab: AppTab

    @State private var birthDate = ScreenshotDemo.scriptedBirth()?.date()
        ?? Calendar.current.date(byAdding: .year, value: -2, to: Date())
        ?? Date()
    @State private var measurementDate = ScreenshotDemo.scriptedMeasurement()?.date() ?? Date()
    @State private var sex: AnimalSex = .cow
    @State private var animalName = ""
    @State private var hiredHandLink = ""
    @State private var linkNote: LinkNote?
    @State private var importingLink = false
    @State private var tipText = ScreenshotDemo.tipText()
    @State private var showAbout = ScreenshotDemo.showsMethodology()
    @State private var showSave = false
    @State private var sharePayload: SharePayload?
    @FocusState private var focusedField: FocusedField?
    @Environment(\.horizontalSizeClass) private var sizeClass

    private var birth: CivilDate { CivilDate(birthDate) }
    private var measured: CivilDate { CivilDate(measurementDate) }

    private var outcome: PredictOutcome {
        let trimmed = tipText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return .empty }
        guard let inches = HornEngine.parseInches(trimmed) else { return .invalidNumber }
        switch HornEngine.predict(sex: sex, birth: birth, measurement: measured, tipToTip: inches) {
        case .success(let prediction):
            return .success(prediction)
        case .failure(let error):
            return .failure(error)
        }
    }

    private var prediction: HornPrediction? {
        if case .success(let value) = outcome { return value }
        return nil
    }

    /// Name that will be stored, shown on the herd, and drawn on the share card.
    private var shareName: String {
        (try? HerdRepository.normalizedName(animalName)) ?? ""
    }

    var body: some View {
        NavigationStack {
            ZStack {
                FarmBackground()
                ScrollViewReader { proxy in
                    ScrollView {
                        VStack(spacing: 18) {
                            FarmHeader()
                            LauraBanner()
                            inputCard
                            if let prediction {
                                resultCard(prediction)
                                    .id("screenshot-prediction")
                                curveCard(prediction)
                                    .id("screenshot-chart")
                                milestoneCard(prediction)
                                    .id("screenshot-milestones")
                            }
                            Text("Blue Duck Farm · \(HornEngine.versionLabel)")
                                .font(.caption)
                                .foregroundStyle(FarmTheme.brassSoft.opacity(0.85))
                                .multilineTextAlignment(.center)
                                .padding(.top, 4)
                        }
                        .padding(.horizontal, 16)
                        .padding(.bottom, 28)
                        .frame(maxWidth: 720)
                        .frame(maxWidth: .infinity)
                    }
                    .scrollDismissesKeyboard(.interactively)
                    .scrollIndicators(ScreenshotDemo.isEnabled() ? .hidden : .automatic)
                    .task {
                        guard ScreenshotDemo.isEnabled() else { return }
                        let screen = ScreenshotDemo.screen()
                        guard screen == .predict || screen == .methodology else { return }
                        if screen == .predict {
                            try? await Task.sleep(nanoseconds: 400_000_000)
                            proxy.scrollTo("screenshot-prediction", anchor: .top)
                            try? await Task.sleep(nanoseconds: 900_000_000)
                        } else {
                            try? await Task.sleep(nanoseconds: 1_200_000_000)
                        }
                        ScreenshotDemo.markReady()
                    }
                }
            }
            .overlay(alignment: .topTrailing) {
                Button {
                    showAbout = true
                } label: {
                    Image(systemName: "info.circle")
                        .font(.title3)
                        .foregroundStyle(FarmTheme.brassSoft)
                        .padding(16)
                }
                .accessibilityLabel("Methodology and about")
            }
            .toolbar {
                ToolbarItemGroup(placement: .keyboard) {
                    Spacer()
                    Button("Done") { focusedField = nil }
                }
            }
            .sheet(isPresented: $showAbout) {
                MethodologyView()
            }
            .sheet(isPresented: $showSave) {
                if let prediction {
                    SaveAnimalSheet(prediction: prediction, initialName: shareName) { name in
                        try store.addAnimal(
                            name: name,
                            sex: prediction.sex,
                            dateOfBirth: prediction.birth,
                            measurementDate: prediction.measurementDate,
                            tipToTip: prediction.tipToTip
                        )
                        showSave = false
                        tab = .herd
                    }
                }
            }
            .sheet(item: $sharePayload) { payload in
                ActivitySheet(image: payload.image, title: payload.title)
                    .ignoresSafeArea()
            }
        }
    }

    private var inputCard: some View {
        VStack(alignment: .leading, spacing: 16) {
            SectionTitle(index: "1", title: "Animal Details")
            nameField
            linkField
            if sizeClass == .regular {
                HStack(alignment: .top, spacing: 12) {
                    dateField("DATE OF BIRTH", selection: $birthDate)
                    dateField("DATE OF MEASUREMENT", selection: $measurementDate)
                }
                HStack(alignment: .top, spacing: 12) {
                    tipField
                    sexField
                }
            } else {
                dateField("DATE OF BIRTH", selection: $birthDate)
                dateField("DATE OF MEASUREMENT", selection: $measurementDate)
                tipField
                sexField
            }
            if let message = outcome.message {
                Text(message)
                    .font(.footnote)
                    .foregroundStyle(outcome.isError ? FarmTheme.warning : FarmTheme.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .farmCard()
    }

    private func dateField(_ title: String, selection: Binding<Date>) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            FieldLabel(text: title)
            DatePicker(title, selection: selection, in: CivilDate.pickerStart...CivilDate.pickerEnd, displayedComponents: .date)
                .datePickerStyle(.compact)
                .labelsHidden()
                .tint(FarmTheme.brass)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private var nameField: some View {
        VStack(alignment: .leading, spacing: 6) {
            FieldLabel(text: "NAME OR TAG")
            TextField("e.g. Laura or 214", text: $animalName)
                .textInputAutocapitalization(.words)
                .focused($focusedField, equals: .name)
                .padding(12)
                .background(fieldBackground)
                .overlay(fieldStroke(focused: focusedField == .name))
                .accessibilityLabel("Animal name or tag")
            Text("Shown on the herd and the share card. You can edit it before saving.")
                .font(.caption)
                .foregroundStyle(FarmTheme.muted)
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    private var linkField: some View {
        VStack(alignment: .leading, spacing: 6) {
            FieldLabel(text: "HIRED HAND LINK")
            HStack(alignment: .center, spacing: 8) {
                TextField("https://…/Default.aspx?AnimalID=…", text: $hiredHandLink)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .keyboardType(.URL)
                    .textContentType(.URL)
                    .focused($focusedField, equals: .link)
                    .padding(12)
                    .background(fieldBackground)
                    .overlay(fieldStroke(focused: focusedField == .link))
                    .layoutPriority(1)
                    .accessibilityLabel("Hired Hand animal link")
                Button {
                    focusedField = nil
                    Task { await importHiredHand() }
                } label: {
                    Text("Load")
                        .font(.subheadline.weight(.heavy))
                        .textCase(.uppercase)
                        .tracking(0.4)
                        .foregroundStyle(FarmTheme.navy)
                        .padding(.horizontal, 16)
                        .padding(.vertical, 12)
                        .background(
                            LinearGradient(
                                colors: [FarmTheme.brassBright, FarmTheme.brassDeep],
                                startPoint: .topLeading,
                                endPoint: .bottomTrailing
                            )
                        )
                        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                }
                .buttonStyle(.plain)
                .disabled(importingLink || hiredHandLink.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                .opacity(importingLink || hiredHandLink.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? 0.45 : 1)
                .accessibilityLabel("Load Hired Hand animal")
            }
            Text("Optional. Fills the name and the latest tape.")
                .font(.caption)
                .foregroundStyle(FarmTheme.muted)
            if let linkNote {
                Text(linkNote.text)
                    .font(.footnote)
                    .foregroundStyle(linkNote.isError ? FarmTheme.warning : FarmTheme.ink)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }

    private var fieldBackground: some View {
        RoundedRectangle(cornerRadius: 10, style: .continuous)
            .fill(FarmTheme.field)
    }

    private func fieldStroke(focused: Bool) -> some View {
        RoundedRectangle(cornerRadius: 10, style: .continuous)
            .stroke(focused ? FarmTheme.brass : FarmTheme.line, lineWidth: 1.5)
    }

    private var tipField: some View {
        VStack(alignment: .leading, spacing: 6) {
            FieldLabel(text: "TIP-TO-TIP (INCHES)")
            TextField("e.g. 42.5", text: $tipText)
                .keyboardType(.decimalPad)
                .focused($focusedField, equals: .tip)
                .font(.body.monospacedDigit())
                .padding(12)
                .background(
                    RoundedRectangle(cornerRadius: 10, style: .continuous)
                        .fill(FarmTheme.field)
                )
                .overlay(fieldStroke(focused: focusedField == .tip))
                .accessibilityLabel("Tip-to-tip in inches")
        }
    }

    private var sexField: some View {
        VStack(alignment: .leading, spacing: 6) {
            FieldLabel(text: "SEX")
            Picker("Sex", selection: $sex) {
                ForEach(AnimalSex.allCases) { item in
                    Text(item.label).tag(item)
                }
            }
            .pickerStyle(.segmented)
            .accessibilityLabel("Sex")
        }
    }

    private func resultCard(_ prediction: HornPrediction) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            SectionTitle(index: "2", title: "Prediction")
            VStack(spacing: 4) {
                Text("Projected Mature Tip-to-Tip")
                    .font(.caption.weight(.semibold))
                    .tracking(1.2)
                    .textCase(.uppercase)
                    .foregroundStyle(FarmTheme.muted)
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text(prediction.matureLabel)
                        .font(.system(size: 56, weight: .bold, design: .serif))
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
                    .multilineTextAlignment(.center)
            }
            .frame(maxWidth: .infinity)
            .accessibilityElement(children: .combine)
            .accessibilityLabel("Projected mature tip-to-tip \(prediction.matureLabel) inches. \(prediction.subtitle)")

            HStack(spacing: 8) {
                StatTile(value: prediction.ageLabel, label: "Age at tape")
                StatTile(value: prediction.percentLabel, label: "% of mature horn")
                StatTile(value: prediction.multiplierLabel, label: "Multiplier")
            }

            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Text("Growth progress")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(FarmTheme.ink)
                    Spacer()
                    Text(prediction.progressLabel)
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(FarmTheme.ink)
                        .monospacedDigit()
                }
                GeometryReader { geo in
                    ZStack(alignment: .leading) {
                        Capsule().fill(FarmTheme.line)
                        Capsule()
                            .fill(LinearGradient(
                                colors: [FarmTheme.navyLight, FarmTheme.brass],
                                startPoint: .leading,
                                endPoint: .trailing
                            ))
                            .frame(width: max(8, geo.size.width * prediction.progressFraction))
                    }
                }
                .frame(height: 12)
                .accessibilityLabel("Growth progress \(prediction.progressLabel)")
            }

            BrassButton(title: "Save to Herd", systemImage: "tag") {
                showSave = true
            }
            OutlineButton(title: "Share Card", systemImage: "square.and.arrow.up") {
                share(prediction, name: shareName)
            }
        }
        .farmCard()
    }

    private func curveCard(_ prediction: HornPrediction) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Growth Curve")
                .font(.system(.title3, design: .serif).weight(.semibold))
                .foregroundStyle(FarmTheme.navy)
            GrowthChart(
                sex: prediction.sex,
                matureInches: prediction.matureInches,
                highlightAge: prediction.ageMonths,
                highlightInches: prediction.tipToTip
            )
        }
        .farmCard()
    }

    private func milestoneCard(_ prediction: HornPrediction) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Growth Milestone Projection")
                .font(.system(.title3, design: .serif).weight(.semibold))
                .foregroundStyle(FarmTheme.navy)
            MilestoneTable(rows: prediction.milestones)
            Text(HornEngine.dataNote)
                .font(.caption)
                .foregroundStyle(FarmTheme.muted)
                .fixedSize(horizontal: false, vertical: true)
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(
                    RoundedRectangle(cornerRadius: 10, style: .continuous)
                        .fill(FarmTheme.cardFill)
                )
        }
        .farmCard()
    }

    private func share(_ prediction: HornPrediction, name: String) {
        let card = ShareCardView(
            animalName: name,
            sexLabel: prediction.sex.label,
            ageLabel: prediction.ageLabel,
            measurementDate: prediction.measurementDate.displayString(),
            tipToTipLabel: prediction.tipToTipLabel,
            matureLabel: prediction.matureLabel,
            percentLabel: prediction.percentLabel,
            multiplierLabel: prediction.multiplierLabel
        )
        guard let image = ShareCardRenderer.image(for: card) else { return }
        let title = name.isEmpty ? "Horn prediction" : "Horn prediction — \(name)"
        sharePayload = SharePayload(image: image, title: title)
    }

    private func importHiredHand() async {
        let link = hiredHandLink
        importingLink = true
        linkNote = LinkNote(text: "Loading the animal…", isError: false)
        defer { importingLink = false }
        let keptMeasurement = prediction != nil
        do {
            let animal = try await HiredHandImport.load(link: link)
            applyImported(animal, link: link, replaceMeasurement: !keptMeasurement)
            let shown = shareName
            let loaded = shown.isEmpty ? "Loaded the animal." : "Loaded \(shown)."
            let detail = keptMeasurement ? " Kept the measurement you already entered." : ""
            linkNote = LinkNote(text: loaded + detail, isError: false)
        } catch {
            if shareName.isEmpty, let fromLink = HiredHandImport.name(in: link) {
                animalName = fromLink
                linkNote = LinkNote(
                    text: "Filled the name from the link. \(error.localizedDescription)",
                    isError: true
                )
            } else {
                linkNote = LinkNote(text: error.localizedDescription, isError: true)
            }
        }
    }

    private func applyImported(_ animal: HiredHandAnimal, link: String, replaceMeasurement: Bool) {
        if let name = animal.name {
            animalName = name
        } else if shareName.isEmpty, let fromLink = HiredHandImport.name(in: link) {
            animalName = fromLink
        }
        guard replaceMeasurement else { return }
        if let sex = animal.sex {
            self.sex = sex
        }
        if let birth = animal.birth, let date = pickerDate(birth) {
            birthDate = date
        }
        if let measured = animal.measurementDate, let date = pickerDate(measured) {
            measurementDate = date
        }
        if let inches = animal.tipToTip {
            tipText = JSNumberFormat.formatInches(inches)
        }
    }

    private func pickerDate(_ day: CivilDate) -> Date? {
        let date = day.date()
        guard date >= CivilDate.pickerStart, date <= CivilDate.pickerEnd else { return nil }
        return date
    }
}

private enum PredictOutcome {
    case empty
    case invalidNumber
    case failure(HornPredictionError)
    case success(HornPrediction)

    var message: String? {
        switch self {
        case .empty:
            return "Enter a tip-to-tip measurement to project mature horn."
        case .invalidNumber:
            return "Enter the tip-to-tip measurement in inches."
        case .failure(let error):
            return error.localizedDescription
        case .success:
            return nil
        }
    }

    var isError: Bool {
        switch self {
        case .invalidNumber, .failure:
            return true
        case .empty, .success:
            return false
        }
    }
}

private enum FocusedField: Hashable {
    case name
    case link
    case tip
}

private struct LinkNote: Equatable {
    var text: String
    var isError: Bool
}

private struct SaveAnimalSheet: View {
    @Environment(\.dismiss) private var dismiss
    let prediction: HornPrediction
    let initialName: String
    let onSave: (String) throws -> Void
    @State private var name: String
    @State private var errorMessage: String?
    @FocusState private var focused: Bool

    init(prediction: HornPrediction, initialName: String, onSave: @escaping (String) throws -> Void) {
        self.prediction = prediction
        self.initialName = initialName
        self.onSave = onSave
        _name = State(initialValue: initialName)
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Name or tag") {
                    TextField("e.g. Laura or 214", text: $name)
                        .textInputAutocapitalization(.words)
                        .focused($focused)
                }
                Section("This tape") {
                    LabeledContent("Sex", value: prediction.sex.label)
                    LabeledContent("Born", value: prediction.birth.displayString())
                    LabeledContent("Measured", value: prediction.measurementDate.displayString())
                    LabeledContent("Tip-to-tip", value: "\(prediction.tipToTipLabel) in")
                    LabeledContent("Mature projection", value: "\(prediction.matureLabel) in")
                }
                if let errorMessage {
                    Text(errorMessage)
                        .foregroundStyle(FarmTheme.warning)
                }
            }
            .navigationTitle("Save to Herd")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        do {
                            try onSave(name)
                        } catch {
                            errorMessage = error.localizedDescription
                        }
                    }
                    .disabled(name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }
            .onAppear {
                name = initialName
                focused = true
            }
        }
        .presentationDetents([.medium, .large])
    }
}
