import Foundation
#if canImport(ActivityKit)
import ActivityKit
import AppIntents

/// Live Activity shown while a story is being narrated (with an optional sleep timer).
struct ListeningAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var isPlaying: Bool
        /// When the sleep timer will fade the story out, if one is set.
        var sleepEndsAt: Date?
        /// Seconds into the story when this state was sent.
        var elapsed: Double
        var duration: Double
        /// When playback (re)started, so the Live Activity's progress can move on its own.
        var playStartedAt: Date?
    }

    var storyID: String
    var title: String
    var author: String
}

/// Buttons on the Live Activity (+15 min, Stop, play/pause).
///
/// iOS can run a Live Activity button in the app's process or in the widget extension's. In the app, the button
/// calls `handler` (set by NarrationPlayer at launch). In the widget extension (built with WIDGET_EXTENSION), the
/// player doesn't exist, so the button sends a Darwin notification that the app, playing audio in the
/// background, is listening for.
enum ListeningControl {
    static let actions = ["toggle", "add15", "stop"]
    /// Set by the app at launch.
    static var handler: ((String) -> Void)?

    static func notificationName(_ action: String) -> String { "edu.cmu.aixd.komorebi.listening.\(action)" }

    private static let observerToken = NSObject()

    /// App side: runs `handler` when the widget extension sends an action.
    static func listenForWidgetButtons() {
        let center = CFNotificationCenterGetDarwinNotifyCenter()
        for action in actions {
            CFNotificationCenterAddObserver(center, Unmanaged.passUnretained(observerToken).toOpaque(), { _, _, name, _, _ in
                guard let raw = name?.rawValue as String?, let action = raw.split(separator: ".").last.map(String.init) else { return }
                DispatchQueue.main.async { ListeningControl.handler?(action) }
            }, notificationName(action) as CFString, nil, .deliverImmediately)
        }
    }

    /// Widget side: tells the app which button was pressed.
    static func send(_ action: String) {
        CFNotificationCenterPostNotification(CFNotificationCenterGetDarwinNotifyCenter(),
                                             CFNotificationName(notificationName(action) as CFString), nil, nil, true)
    }
}

struct ListeningActionIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Control Komorebi narration"
    static let isDiscoverable = false

    @Parameter(title: "Action") var action: String

    init() { action = "toggle" }
    init(action: String) { self.action = action }

    func perform() async throws -> some IntentResult {
        let action = self.action
        #if WIDGET_EXTENSION
        ListeningControl.send(action)
        #else
        await MainActor.run { ListeningControl.handler?(action) }
        #endif
        return .result()
    }
}
#endif
