import SwiftUI

struct RootView: View {
    @Environment(AppStore.self) private var store
    @Environment(Router.self) private var router
    @Environment(\.accessibilityReduceMotion) private var systemReduceMotion
    @State private var ready = false
    @State private var splashDone = false

    var body: some View {
        @Bindable var router = router
        let reduce = store.reduceMotion(system: systemReduceMotion)

        ZStack {
            Palette.background.ignoresSafeArea()
            if ready {
                if store.state.onboarded {
                    MainTabView().transition(.opacity)
                } else {
                    OnboardingView().transition(.opacity)
                }
            }
            if !(ready && splashDone) {
                // The Figma splash. It fades away after about 1.2 seconds to reveal Tonight.
                SplashView()
                    .transition(.opacity)
                    .zIndex(1)
                if splashDone && !ready {
                    // Still getting ready after the splash: cover it with the loading layer.
                    LoadingView(message: "Settling in…", delay: 0).zIndex(2)
                }
            }
        }
        .loadingHost()
        .overlay { WarmScreenTint(amount: store.state.settings.warmScreen) }
        .overlay(alignment: .top) { StatusBanner() }
        .animation(Motion.ease(reduce), value: store.state.onboarded)
        .animation(.easeInOut(duration: 0.6), value: ready && splashDone)
        .task {
            FreezeWatchdog.shared.start()
            try? await Task.sleep(for: .seconds(1.2))
            splashDone = true
        }
        .task {
            // Stories and sounds load off the main thread so the first frame never freezes.
            await Task.detached(priority: .userInitiated) {
                _ = StoryLibrary.shared.stories.count
                SoundEngine.shared.prepare()
            }.value
            ready = true
        }
        .environment(\.komorebiReduceMotion, reduce)
        .modifier(AppTextSize(step: store.state.textStep))
        .fullScreenCover(item: $router.activity) { route in
            ActivityHost(route: route)
                .loadingHost()
                .environment(store)
                .environment(router)
                .environment(NarrationPlayer.shared)
                .environment(PromptScheduler.shared)
                .environment(\.komorebiReduceMotion, reduce)
                .modifier(AppTextSize(step: store.state.textStep))
                .preferredColorScheme(.dark)
        }
        .onAppear {
            PromptScheduler.shared.apply(evening: store.state.evening, night: store.state.night)
            PromptScheduler.shared.scheduleKitReminders(for: store.state.orders)
        }
    }
}

/// An amber tint over everything outside the reader (which has its own warmth).
struct WarmScreenTint: View {
    var amount: Double
    var body: some View {
        Color(hex: 0xFF9A3C)
            .opacity(amount * 0.22)
            .blendMode(.multiply)
            .ignoresSafeArea()
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }
}

/// Shows rare problems: a damaged save that was recovered, or a save that failed.
struct StatusBanner: View {
    @Environment(AppStore.self) private var store
    var body: some View {
        if let message = store.saveProblem ?? (store.recoveredFromDamagedSave ? "Komorebi couldn’t read its saved data, so it started fresh. A backup was kept on this phone." : nil) {
            HStack(alignment: .top, spacing: 10) {
                Image(systemName: "exclamationmark.circle").foregroundStyle(Palette.gold)
                Text(message).font(KFont.body(14)).foregroundStyle(Palette.text)
                Spacer(minLength: 0)
                Button {
                    store.recoveredFromDamagedSave = false
                    store.saveProblem = nil
                } label: {
                    Image(systemName: "xmark").foregroundStyle(Palette.text2).frame(width: 44, height: 44)
                }
                .accessibilityLabel("Dismiss")
            }
            .padding(12)
            .kCard(radius: 14, raised: true)
            .padding(.horizontal, 16)
            .padding(.top, 4)
        }
    }
}

struct MainTabView: View {
    @Environment(Router.self) private var router

    var body: some View {
        @Bindable var router = router
        VStack(spacing: 0) {
            TabView(selection: $router.tab) {
                NavigationStack { TonightView() }
                    .toolbar(.hidden, for: .tabBar)
                    .tag(AppTab.tonight)
                KitsTab()
                    .toolbar(.hidden, for: .tabBar)
                    .tag(AppTab.kits)
                NavigationStack { ProfileView() }
                    .toolbar(.hidden, for: .tabBar)
                    .tag(AppTab.profile)
            }
            // Like a music app: what's playing (or paused partway) sits just above the tab bar on every tab.
            MiniPlayer()
            KomorebiTabBar(selection: $router.tab)
        }
        .onChange(of: router.tab) { _, _ in Haptics.shared.selection() }
    }
}

/// The Komorebi tab bar from the Figma prototype: the selected icon sits in a gold pill.
struct KomorebiTabBar: View {
    @Binding var selection: AppTab
    private let items: [(AppTab, String, String)] = [
        (.tonight, "Tonight", "house"),
        (.kits, "Kits", "shippingbox"),
        (.profile, "Profile", "person"),
    ]

    var body: some View {
        HStack(spacing: 0) {
            ForEach(items.indices, id: \.self) { i in
                let item = items[i]
                let on = selection == item.0
                Button {
                    selection = item.0
                } label: {
                    VStack(spacing: 2) {
                        Image(systemName: item.2)
                            .font(.system(size: 17, weight: .regular))
                            .foregroundStyle(on ? Palette.background : Palette.text2)
                            .frame(width: 52, height: 26)
                            .background(Capsule().fill(on ? Palette.gold : .clear))
                        Text(item.1)
                            .font(on ? KFont.medium(13, relativeTo: .caption) : KFont.body(13, relativeTo: .caption))
                            .foregroundStyle(on ? Palette.text : Palette.text2)
                    }
                    .frame(maxWidth: .infinity, minHeight: 44)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(item.1)
                .accessibilityAddTraits(on ? [.isSelected, .isButton] : .isButton)
            }
        }
        .padding(.horizontal, 12)
        .padding(.top, 6)
        .padding(.bottom, 0)
        .background(Palette.card.ignoresSafeArea(edges: .bottom))
        .overlay(alignment: .top) { Rectangle().fill(Palette.outline).frame(height: 1) }
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
    }
}

/// Hosts a full-screen activity.
struct ActivityHost: View {
    var route: ActivityRoute
    @Environment(AppStore.self) private var store
    var body: some View {
        Group {
            switch route {
            case .garden:
                GardenView()
            case .lantern:
                LanternView()
            case .reader(let id):
                if let story = StoryLibrary.shared.story(id) { ReaderView(story: story) } else { MissingStoryView() }
            case .listen(let id):
                if let story = StoryLibrary.shared.story(id) { ListenView(story: story) } else { MissingStoryView() }
            }
        }
        .overlay {
            if !isReader { WarmScreenTint(amount: store.state.settings.warmScreen) }
        }
    }

    private var isReader: Bool {
        if case .reader = route { return true }
        return false
    }
}

struct MissingStoryView: View {
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        VStack {
            EmptyState(systemImage: "book.closed", title: "This story isn’t here",
                       message: "It may have been removed in an update.", actionTitle: "Back", action: { dismiss() })
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Palette.background.ignoresSafeArea())
    }
}
