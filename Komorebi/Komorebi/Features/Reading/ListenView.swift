import SwiftUI

/// Listening, laid out like the Figma prototype: cover, scrubber, controls, "Stop playing" sleep timer and
/// "Still awake? Add time". Swipe down anywhere to go back to the reader, or tap Home to go to Tonight.
struct ListenView: View {
    var story: Story
    @Environment(NarrationPlayer.self) private var player
    @Environment(Router.self) private var router
    @Environment(\.dismiss) private var dismiss
    @Environment(\.komorebiReduceMotion) private var reduce

    @State private var scrubbing = false
    @State private var scrubValue: Double = 0
    @State private var dragOffset: CGFloat = 0
    /// Whether the content is scrolled to the top; a swipe down only closes the player from there.
    @State private var atTop = true

    private let timerChoices: [NarrationPlayer.SleepTimer] = [.off, .endOfStory, .fifteen, .thirty]

    var body: some View {
        ZStack {
            Palette.background.ignoresSafeArea()
            VStack(spacing: 0) {
                Capsule().fill(Palette.outlineStrong).frame(width: 40, height: 5).padding(.top, 6).accessibilityHidden(true)
                header
                // The content sits in the middle of the space between the title and the note at the bottom,
                // so the empty space is shared evenly above and below. It scrolls if it doesn't fit.
                GeometryReader { space in
                    ScrollView {
                        VStack(spacing: 20) {
                            // The whole cover, title included: covers are tall, so fit rather than crop.
                            Image(story.coverImageName)
                                .resizable().scaledToFit()
                                .frame(height: 220)
                                .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                                .accessibilityHidden(true)
                            VStack(spacing: 6) {
                                Text(story.title).font(KFont.heading(28)).foregroundStyle(Palette.text).multilineTextAlignment(.center)
                                Text("\(story.author) · LibriVox recording").font(KFont.body(14)).foregroundStyle(Palette.text2)
                            }
                            if let problem = player.problem, player.story?.id == story.id {
                                problemCard(problem)
                            } else if !player.isReady {
                                Color.clear.frame(height: 220)
                            } else {
                                scrubber
                                transport
                                sleepTimer
                            }
                        }
                        .padding(.horizontal, 16)
                        .padding(.vertical, 12)
                        .frame(maxWidth: .infinity, minHeight: space.size.height, alignment: .center)
                        .background(GeometryReader { g in
                            Color.clear.preference(key: ListenScrollTop.self, value: g.frame(in: .named("listenScroll")).minY)
                        })
                    }
                    .coordinateSpace(name: "listenScroll")
                    .onPreferenceChange(ListenScrollTop.self) { atTop = $0 >= -2 }
                    .scrollBounceBehavior(.basedOnSize)
                }
                Text("Audio keeps playing when your screen is off, and fades out gently.")
                    .font(KFont.body(14)).foregroundStyle(Palette.text3)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 16)
                    .padding(.bottom, 12)
            }
            .offset(y: dragOffset)
            // Simultaneous, so the scroll view underneath doesn't swallow the swipe.
            .simultaneousGesture(dismissDrag)
            .accessibilityAction(.escape) { backToReader() }
            .accessibilityAction(named: "Back to reading") { backToReader() }

            if !player.isReady && player.problem == nil {
                LoadingView(message: "Getting the narrator ready…", style: .fullScreen, delay: 0.3, slowAfter: 6,
                            slowMessage: "The narration is taking longer than usual to open.",
                            slowActionTitle: "Read the story instead",
                            slowAction: { router.activity = .reader(story.id) })
                    .transition(.opacity)
            }
            if player.askStillAwake { stillAwake.transition(.opacity) }
        }
        .animation(Motion.ease(reduce), value: player.askStillAwake)
        .onAppear {
            player.load(story)
            if player.problem == nil && !player.isPlaying { player.play() }
        }
    }

    /// Back to the paged reader for this story; the narration keeps playing and the reader follows along.
    private func backToReader() {
        router.activity = .reader(story.id)
    }

    /// Swipe down to go back to the reader, like closing a music player.
    private var dismissDrag: some Gesture {
        DragGesture(minimumDistance: 12)
            .onChanged { v in
                guard atTop else { return }
                if v.translation.height > 0 && abs(v.translation.height) > abs(v.translation.width) {
                    dragOffset = reduce ? 0 : v.translation.height * 0.6
                }
            }
            .onEnded { v in
                let vertical = abs(v.translation.height) > abs(v.translation.width)
                if atTop && vertical && (v.translation.height > 120 || v.predictedEndTranslation.height > 260) {
                    backToReader()
                } else {
                    withAnimation(.spring(response: 0.35, dampingFraction: 0.85)) { dragOffset = 0 }
                }
            }
    }

    /// "Listening" in the middle; Home on the left closes the player and goes to Tonight (the story keeps
    /// playing in the mini player). Swiping down still goes back to the reader.
    private var header: some View {
        ZStack {
            Text("Listening").font(KFont.heading(20)).foregroundStyle(Palette.text)
                .accessibilityAddTraits(.isHeader)
                .accessibilityHint("Swipe down to go back to reading")
            HStack {
                Button(action: goHome) {
                    Image(systemName: "house")
                        .font(.system(size: 18))
                        .foregroundStyle(Palette.text)
                        .frame(width: 44, height: 44)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Home")
                Spacer()
            }
        }
        .frame(maxWidth: .infinity, minHeight: 44)
        .padding(.horizontal, 8)
        .padding(.vertical, 4)
    }

    private func goHome() {
        Haptics.shared.tap()
        router.tab = .tonight
        router.activity = nil
    }

    private var scrubber: some View {
        VStack(spacing: 6) {
            Slider(value: Binding(get: { scrubbing ? scrubValue : player.elapsed },
                                  set: { scrubValue = $0 }),
                   in: 0...max(1, player.duration)) { editing in
                scrubbing = editing
                if !editing { player.seek(to: scrubValue) } else { scrubValue = player.elapsed }
            }
            .tint(Palette.gold)
            .accessibilityLabel("Position")
            .accessibilityValue("\(player.elapsed.playbackTime) of \(player.duration.playbackTime)")
            HStack {
                Text((scrubbing ? scrubValue : player.elapsed).playbackTime)
                Spacer()
                Text("-" + max(0, player.duration - (scrubbing ? scrubValue : player.elapsed)).playbackTime)
            }
            .font(KFont.body(14, relativeTo: .caption))
            .foregroundStyle(Palette.text2)
            .monospacedDigit()
        }
    }

    /// Play sits in the exact centre of the screen, with back and forward 15 the same distance either side.
    private var transport: some View {
        HStack(spacing: 22) {
            HStack(spacing: 0) {
                Spacer(minLength: 0)
                Button { player.skip(by: -15) } label: { roundIcon("gobackward.15") }
                    .accessibilityLabel("Back 15 seconds")
            }
            .frame(maxWidth: .infinity)
            Button { player.toggle(); Haptics.shared.tap() } label: {
                Image(systemName: player.isPlaying ? "pause.fill" : "play.fill")
                    .font(.system(size: 26))
                    .foregroundStyle(Palette.background)
                    .frame(width: 72, height: 72)
                    .background(Circle().fill(Palette.gold))
            }
            .accessibilityLabel(player.isPlaying ? "Pause" : "Play")
            HStack(spacing: 16) {
                Button { player.skip(by: 15) } label: { roundIcon("goforward.15") }
                    .accessibilityLabel("Forward 15 seconds")
                Button {
                    let next: Float = player.rate >= 1 ? 0.9 : (player.rate >= 0.89 ? 0.8 : 1.0)
                    player.setRate(next)
                    Haptics.shared.selection()
                } label: {
                    Text(player.rate == 1 ? "1×" : String(format: "%.1f×", player.rate))
                        .font(KFont.medium(14)).foregroundStyle(Palette.text)
                        .frame(width: 48, height: 32)
                        .overlay(Capsule().strokeBorder(Palette.text.opacity(0.8)))
                        .frame(height: 44)
                }
                .accessibilityLabel("Speed \(player.rate == 1 ? "normal" : String(format: "%.1f", player.rate))")
                Spacer(minLength: 0)
            }
            .frame(maxWidth: .infinity)
        }
        .buttonStyle(.plain)
    }

    private func roundIcon(_ name: String) -> some View {
        Image(systemName: name)
            .font(.system(size: 18))
            .foregroundStyle(Palette.text)
            .frame(width: 44, height: 44)
            .overlay(Circle().strokeBorder(Palette.text.opacity(0.8)))
    }

    private var sleepTimer: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text("Stop playing").font(KFont.medium(16)).foregroundStyle(Palette.text)
                Spacer()
                if let end = player.sleepEndsAt, player.isPlaying {
                    HStack(spacing: 4) {
                        Text("Fades out in")
                        Text(timerInterval: Date()...max(Date(), end), countsDown: true).monospacedDigit()
                    }
                    .font(KFont.body(14)).foregroundStyle(Palette.gold)
                }
            }
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(timerChoices) { option in
                        let on = player.sleepTimer == option
                        Button {
                            player.setSleepTimer(option)
                            Haptics.shared.selection()
                        } label: {
                            Text(option.label)
                                .font(on ? KFont.medium(14) : KFont.body(14))
                                .foregroundStyle(on ? Palette.background : Palette.text)
                                .padding(.horizontal, 14)
                                .frame(minHeight: 36)
                                .background(Capsule().fill(on ? Palette.surface : .clear))
                                .overlay(Capsule().strokeBorder(on ? .clear : Palette.text.opacity(0.7)))
                                .frame(minHeight: 44)
                        }
                        .buttonStyle(.plain)
                        .accessibilityAddTraits(on ? .isSelected : [])
                    }
                }
            }
            if player.sleepEndsAt != nil {
                HStack {
                    Text("Still awake? Add time").font(KFont.body(14)).foregroundStyle(Palette.text2)
                    Spacer()
                    ForEach([5.0, 15.0], id: \.self) { m in
                        Button { player.addTime(minutes: m) } label: {
                            Text("+ \(Int(m)) min").font(KFont.medium(14)).foregroundStyle(Palette.gold)
                                .padding(.horizontal, 14).frame(minHeight: 36)
                                .overlay(Capsule().strokeBorder(Palette.gold))
                                .frame(minHeight: 44)
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("Add \(Int(m)) minutes")
                    }
                }
                .transition(.opacity)
            }
        }
        .animation(Motion.ease(reduce), value: player.sleepEndsAt != nil)
    }

    private func problemCard(_ message: String) -> some View {
        VStack(spacing: 12) {
            Image(systemName: "speaker.slash").font(.system(size: 26)).foregroundStyle(Palette.gold)
            Text(message).font(KFont.body(16)).foregroundStyle(Palette.text).multilineTextAlignment(.center)
            Button("Read the story") { router.activity = .reader(story.id) }.buttonStyle(PrimaryButtonStyle())
        }
        .padding(20)
        .kCard()
    }

    private var stillAwake: some View {
        VStack(spacing: 14) {
            Text("Still awake?").font(KFont.heading(24)).foregroundStyle(Palette.text)
            Text("The story paused where you left off. You’ll find it on Tonight.").font(KFont.body(16)).foregroundStyle(Palette.text2).multilineTextAlignment(.center)
            Button("15 more minutes") { player.addFifteenMinutes() }.buttonStyle(PrimaryButtonStyle())
            Button("Goodnight") {
                player.askStillAwake = false
                player.pause()
                dismiss()
            }
            .buttonStyle(SecondaryButtonStyle())
        }
        .padding(24)
        .kCard(radius: 24)
        .padding(20)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color.black.opacity(0.55).ignoresSafeArea())
    }
}

private struct ListenScrollTop: PreferenceKey {
    static let defaultValue: CGFloat = 0
    static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) { value = nextValue() }
}
