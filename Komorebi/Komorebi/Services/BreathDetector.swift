import AVFoundation
import Observation

/// Listens for one slow breath out (blowing toward the microphone) to release the lantern.
/// Only the loudness level is read; no audio is recorded or saved (it is written to /dev/null).
@Observable
final class BreathDetector {
    enum Status: Equatable { case idle, asking, listening, denied, unavailable }

    private(set) var status: Status = .idle
    /// 0…1, how strongly the person is blowing right now.
    private(set) var level: Double = 0
    /// 0…1, how much of the breath has been "used up" toward releasing the lantern.
    private(set) var progress: Double = 0
    var onComplete: (() -> Void)?

    private var recorder: AVAudioRecorder?
    private var timer: Timer?
    private var floorDB: Float = -60
    private var samples = 0

    func start() {
        switch AVAudioApplication.shared.recordPermission {
        case .granted:
            begin()
        case .undetermined:
            status = .asking
            AVAudioApplication.requestRecordPermission { granted in
                DispatchQueue.main.async {
                    if granted { self.begin() } else { self.status = .denied }
                }
            }
        case .denied:
            status = .denied
        @unknown default:
            status = .unavailable
        }
    }

    private func begin() {
        let session = AVAudioSession.sharedInstance()
        do {
            try session.setCategory(.playAndRecord, mode: .measurement, options: [.mixWithOthers, .defaultToSpeaker])
            try session.setActive(true)
            let settings: [String: Any] = [
                AVFormatIDKey: Int(kAudioFormatAppleLossless),
                AVSampleRateKey: 44_100,
                AVNumberOfChannelsKey: 1,
                AVEncoderAudioQualityKey: AVAudioQuality.min.rawValue,
            ]
            let recorder = try AVAudioRecorder(url: URL(fileURLWithPath: "/dev/null"), settings: settings)
            recorder.isMeteringEnabled = true
            guard recorder.record() else { throw NSError(domain: "Komorebi", code: 1) }
            self.recorder = recorder
            status = .listening
            progress = 0
            samples = 0
            floorDB = -60
            timer = Timer.scheduledTimer(withTimeInterval: 0.05, repeats: true) { [weak self] _ in
                self?.sample()
            }
        } catch {
            status = .unavailable
            stop()
        }
    }

    private func sample() {
        guard let recorder else { return }
        recorder.updateMeters()
        let db = recorder.averagePower(forChannel: 0)
        samples += 1
        // Learn the room's quiet level for the first half second (an average, so one click doesn't raise it).
        if samples < 10 { floorDB = samples == 1 ? db : floorDB + (db - floorDB) / Float(samples); return }
        // Sensitive on purpose: a soft breath or ordinary talking moves the lantern. The quiet level is kept between
        // -62 and -46 dB so a noisy room doesn't demand a shout, and slowly follows the room while no one is blowing.
        let above = db - min(max(floorDB, -62), -46)
        let blowing = (above > 10 && db > -50) || db > -38
        if !blowing { floorDB += (db - floorDB) * 0.02 }
        level = max(0, min(1, Double(above) / 20))
        if blowing {
            // About 1 to 2 seconds of breath or speech releases it; stronger breath goes faster.
            let before = progress
            progress = min(1, progress + 0.025 + 0.035 * level)
            if Int(progress * 20) != Int(before * 20) { Haptics.shared.grain(0.3) }
            if progress >= 1 {
                let done = onComplete
                stop()
                done?()
            }
        } else {
            progress = max(0, progress - 0.002)
        }
    }

    func stop() {
        timer?.invalidate()
        timer = nil
        recorder?.stop()
        recorder = nil
        if status == .listening { status = .idle }
        level = 0
        SoundEngine.shared.useAmbientSession()
    }
}
