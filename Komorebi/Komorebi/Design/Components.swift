import SwiftUI

// MARK: - Motion

private struct ReduceMotionKey: EnvironmentKey { static let defaultValue = false }

extension EnvironmentValues {
    /// Komorebi's Reduce Motion: the iPhone setting unless changed in Settings.
    var komorebiReduceMotion: Bool {
        get { self[ReduceMotionKey.self] }
        set { self[ReduceMotionKey.self] = newValue }
    }
}

enum Motion {
    /// Soft fades are kept with Reduce Motion; only movement is removed.
    static func ease(_ reduce: Bool, duration: Double = 0.45) -> Animation {
        reduce ? .easeInOut(duration: 0.3) : .timingCurve(0.22, 0.8, 0.24, 1, duration: duration)
    }

    static func screen(_ reduce: Bool) -> AnyTransition {
        reduce ? .opacity : .opacity.combined(with: .offset(y: 10))
    }
}

// MARK: - Text size

struct AppTextSize: ViewModifier {
    /// Slider stop, 0…4 (AppTextStep). 0 follows the phone's own text size.
    var step: Int
    func body(content: Content) -> some View {
        switch step {
        case ...0: content
        case 1: content.dynamicTypeSize(.xLarge ... .accessibility3)
        case 2: content.dynamicTypeSize(.xxLarge ... .accessibility4)
        case 3: content.dynamicTypeSize(.xxxLarge ... .accessibility5)
        default: content.dynamicTypeSize(.accessibility1 ... .accessibility5)
        }
    }
}

/// The text size slider used in Settings and onboarding: a small "A", five stops, a large "A".
struct TextSizeSlider: View {
    @Binding var step: Int
    var body: some View {
        HStack(spacing: 12) {
            Text("A").font(.system(size: 16, weight: .medium)).foregroundStyle(Palette.text2).accessibilityHidden(true)
            Slider(value: Binding(get: { Double(step) },
                                  set: { v in
                                      let new = Int(v.rounded())
                                      if new != step { step = new; Haptics.shared.selection() }
                                  }),
                   in: Double(AppTextStep.range.lowerBound)...Double(AppTextStep.range.upperBound), step: 1)
                .tint(Palette.gold)
                .accessibilityLabel("Text size")
                .accessibilityValue(["Standard", "Large", "Larger", "Extra large", "Largest"][min(max(step, 0), 4)])
            Text("A").font(.system(size: 24, weight: .medium)).foregroundStyle(Palette.text2).accessibilityHidden(true)
        }
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
    }
}

// MARK: - Buttons

struct PrimaryButtonStyle: ButtonStyle {
    var fullWidth = true
    @Environment(\.isEnabled) private var isEnabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(KFont.medium(16))
            .foregroundStyle(Palette.background)
            // Long labels wrap instead of shrinking, so text never drops below 16 pt.
            .lineLimit(2)
            .multilineTextAlignment(.center)
            .padding(.vertical, 10)
            .padding(.horizontal, 24)
            .frame(maxWidth: fullWidth ? .infinity : nil, minHeight: 52)
            .background(Capsule().fill(Palette.gold))
            .opacity(isEnabled ? 1 : 0.4)
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
            .animation(.easeOut(duration: 0.15), value: configuration.isPressed)
            .contentShape(Capsule())
    }
}

struct SecondaryButtonStyle: ButtonStyle {
    var fullWidth = true
    @Environment(\.isEnabled) private var isEnabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(KFont.medium(16))
            .foregroundStyle(Palette.text)
            .lineLimit(2)
            .multilineTextAlignment(.center)
            .padding(.vertical, 10)
            .padding(.horizontal, 16)
            .frame(maxWidth: fullWidth ? .infinity : nil, minHeight: 52)
            .background(Capsule().strokeBorder(Palette.text.opacity(0.9), lineWidth: 1.5))
            .opacity(isEnabled ? 1 : 0.4)
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
            .contentShape(Capsule())
    }
}

struct GhostButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(KFont.medium(16))
            .foregroundStyle(Palette.gold)
            .frame(minHeight: 44)
            .opacity(configuration.isPressed ? 0.6 : 1)
            .contentShape(Rectangle())
    }
}

/// A round 44 pt icon button.
struct CircleIconButton: View {
    var systemImage: String
    var label: String
    var filled = false
    var action: () -> Void
    var body: some View {
        Button(action: action) {
            Image(systemName: systemImage)
                .font(.system(size: 17, weight: .medium))
                .foregroundStyle(filled ? Palette.background : Palette.text)
                .frame(width: 44, height: 44)
                .background(Circle().fill(filled ? Palette.gold : Palette.cardRaised))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
    }
}

// MARK: - Surfaces

struct CardBackground: ViewModifier {
    var radius: CGFloat = 18
    var raised = true
    func body(content: Content) -> some View {
        content
            .background(RoundedRectangle(cornerRadius: radius, style: .continuous).fill(raised ? Palette.cardRaised : Palette.card))
            .overlay(RoundedRectangle(cornerRadius: radius, style: .continuous).strokeBorder(Palette.outline.opacity(0.9), lineWidth: 1))
    }
}

extension View {
    func kCard(radius: CGFloat = 18, raised: Bool = true) -> some View { modifier(CardBackground(radius: radius, raised: raised)) }

    /// Standard screen background.
    func kScreen() -> some View {
        self.background(Palette.background.ignoresSafeArea())
            .scrollContentBackground(.hidden)
            .toolbarBackground(Palette.background, for: .navigationBar)
    }
}

// MARK: - Chips, headers

struct ActivityTag: View {
    var text: String
    var systemImage: String?
    var filled = false
    var body: some View {
        HStack(spacing: 5) {
            if let systemImage { Image(systemName: systemImage).font(.system(size: 12, weight: .medium)) }
            Text(text).font(KFont.body(16, relativeTo: .caption))
        }
        .padding(.horizontal, 9)
        .frame(minHeight: 28)
        .foregroundStyle(filled ? Palette.background : Palette.text2)
        .background(RoundedRectangle(cornerRadius: 7).fill(filled ? Color(hex: 0xC4AD7B) : .clear))
        .overlay(RoundedRectangle(cornerRadius: 7).strokeBorder(filled ? .clear : Palette.outlineStrong, lineWidth: 1))
    }
}

struct FilterChip: View {
    var title: String
    var selected: Bool
    var action: () -> Void
    var body: some View {
        Button(action: action) {
            Text(title)
                .font(selected ? KFont.medium(16) : KFont.body(16))
                .padding(.horizontal, 15)
                .frame(minHeight: 44)
                .foregroundStyle(selected ? Palette.background : Palette.text2)
                .background(Capsule().fill(selected ? Palette.text : .clear))
                .overlay(Capsule().strokeBorder(selected ? .clear : Palette.outlineStrong, lineWidth: 1))
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

struct ScreenTitle: View {
    var title: String
    var subtitle: String?
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title)
                .font(KFont.title(32, relativeTo: .largeTitle))
                .foregroundStyle(Palette.text)
                .accessibilityAddTraits(.isHeader)
            if let subtitle {
                Text(subtitle).font(KFont.body(16)).foregroundStyle(Palette.text2)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct SectionLabel: View {
    var text: String
    var body: some View {
        Text(text.uppercased())
            .font(KFont.medium(16, relativeTo: .caption))
            .tracking(1.6)
            .foregroundStyle(Palette.gold)
            .accessibilityAddTraits(.isHeader)
    }
}

struct Eyebrow: View {
    var text: String
    var body: some View {
        Text(text.uppercased())
            .font(KFont.medium(16, relativeTo: .caption))
            .tracking(1.6)
            .foregroundStyle(Palette.gold)
    }
}

/// Pill segmented control used across Settings and Profile.
/// The options sit side by side when every label fits on one line at full size, and stack otherwise,
/// so labels are never shrunk below 16 pt or cut off.
struct PillPicker<Value: Hashable>: View {
    var options: [(Value, String)]
    @Binding var selection: Value
    var label: String
    var body: some View {
        PillRowLayout {
            ForEach(options.indices, id: \.self) { index in
                let option = options[index]
                let on = option.0 == selection
                Button {
                    selection = option.0
                    Haptics.shared.selection()
                    SoundEngine.shared.play(.tap, volume: 0.6)
                } label: {
                    Text(option.1)
                        .font(on ? KFont.medium(16) : KFont.body(16))
                        .lineLimit(2)
                        .multilineTextAlignment(.center)
                        .foregroundStyle(on ? Palette.background : Palette.text2)
                        .padding(.horizontal, 12)
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .background(Capsule().fill(on ? Palette.text : .clear))
                        .contentShape(Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        .padding(3)
        // A capsule when the options sit in a row; rounded corners when they stack.
        .background(RoundedRectangle(cornerRadius: 25, style: .continuous).fill(Palette.background))
        .accessibilityElement(children: .contain)
        .accessibilityLabel(label)
    }
}

/// Lays the pills out side by side at equal widths when the widest label fits on one line in its share,
/// and stacks them full width when it doesn't (narrow phones, larger text sizes).
struct PillRowLayout: Layout {
    /// Room for the selected option's slightly bolder weight, so selecting never flips the layout.
    private let slack: CGFloat = 6

    private func fitsInRow(_ width: CGFloat, _ subviews: Subviews) -> Bool {
        guard !subviews.isEmpty else { return true }
        let widest = subviews.map { $0.sizeThatFits(.unspecified).width }.max() ?? 0
        return (widest + slack) * CGFloat(subviews.count) <= width
    }

    private func rowWidth(_ proposal: ProposedViewSize, _ subviews: Subviews) -> CGFloat {
        if let w = proposal.width, w.isFinite { return w }
        let widest = subviews.map { $0.sizeThatFits(.unspecified).width }.max() ?? 0
        return (widest + slack) * CGFloat(subviews.count)
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let width = rowWidth(proposal, subviews)
        if fitsInRow(width, subviews) {
            let share = width / CGFloat(max(subviews.count, 1))
            let height = subviews.map { $0.sizeThatFits(ProposedViewSize(width: share, height: nil)).height }.max() ?? 0
            return CGSize(width: width, height: height)
        }
        let height = subviews.reduce(CGFloat(0)) { $0 + $1.sizeThatFits(ProposedViewSize(width: width, height: nil)).height }
        return CGSize(width: width, height: height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        if fitsInRow(bounds.width, subviews) {
            let share = bounds.width / CGFloat(max(subviews.count, 1))
            for (i, subview) in subviews.enumerated() {
                subview.place(at: CGPoint(x: bounds.minX + share * CGFloat(i), y: bounds.minY), anchor: .topLeading,
                              proposal: ProposedViewSize(width: share, height: bounds.height))
            }
        } else {
            var y = bounds.minY
            for subview in subviews {
                let height = subview.sizeThatFits(ProposedViewSize(width: bounds.width, height: nil)).height
                subview.place(at: CGPoint(x: bounds.minX, y: y), anchor: .topLeading,
                              proposal: ProposedViewSize(width: bounds.width, height: height))
                y += height
            }
        }
    }
}

/// A row in a settings list.
struct SettingRow<Trailing: View>: View {
    var title: String
    var detail: String?
    @ViewBuilder var trailing: Trailing
    var body: some View {
        HStack(alignment: .center, spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(KFont.body(16)).foregroundStyle(Palette.text)
                if let detail { Text(detail).font(KFont.body(16, relativeTo: .footnote)).foregroundStyle(Palette.text2) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            trailing
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .frame(minHeight: 56)
    }
}

/// Grouped settings card with hairline dividers between rows.
struct SettingsGroup<Content: View>: View {
    @ViewBuilder var content: Content
    var body: some View {
        VStack(spacing: 0) { content }
            .kCard(radius: 14)
    }
}

struct RowDivider: View {
    var body: some View { Rectangle().fill(Palette.outline).frame(height: 1).padding(.leading, 16) }
}

/// Image for an activity or story, used in cards and lists.
struct ArtImage: View {
    var name: String
    var body: some View {
        // Color.clear takes exactly the size it's offered; the image fills it and is clipped.
        // A bare scaledToFill image reports its full width and pushed whole screens past the edges.
        Color.clear
            .overlay { Image(name).resizable().scaledToFill() }
            .clipped()
            .accessibilityHidden(true)
    }
}

struct EmptyState: View {
    var systemImage: String
    var title: String
    var message: String
    var actionTitle: String?
    var action: (() -> Void)?
    var body: some View {
        VStack(spacing: 12) {
            Image(systemName: systemImage).font(.system(size: 30)).foregroundStyle(Palette.gold)
            Text(title).font(KFont.heading(20)).foregroundStyle(Palette.text)
            Text(message).font(KFont.body(16)).foregroundStyle(Palette.text2).multilineTextAlignment(.center)
            if let actionTitle, let action {
                Button(actionTitle, action: action).buttonStyle(SecondaryButtonStyle(fullWidth: false)).padding(.top, 4)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 36)
        .padding(.horizontal, 20)
    }
}

extension Int {
    /// "8:00 PM" for minutes after midnight.
    var clockString: String {
        var parts = DateComponents()
        parts.hour = self / 60
        parts.minute = self % 60
        let date = Calendar.current.date(from: parts) ?? Date()
        return date.formatted(date: .omitted, time: .shortened)
    }
}

extension Double {
    /// "12:04" style time.
    var playbackTime: String {
        let s = Swift.max(0, Int(self.isFinite ? self : 0))
        return String(format: "%d:%02d", s / 60, s % 60)
    }
}
