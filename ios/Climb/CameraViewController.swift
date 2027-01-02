import ARKit
import AVFoundation
import simd
import UIKit

@MainActor
final class CameraViewController: UIViewController {
    typealias Completion = @MainActor ([String: Any]?, String?) -> Void

    private let mode: ScanMode
    private let heightCm: Double?
    private var completion: Completion?
    private let preview = ARSCNView(frame: .zero)
    private let status = UILabel()
    private let count = UILabel()
    private let shutter = UIButton(type: .system)
    private let coach = AVSpeechSynthesizer()
    private var timer: Timer?
    private var origin: simd_float4x4?
    private var empty: DepthGrid?
    private var front: DepthGrid?
    private var deadline: TimeInterval?
    private var previousCount = -1
    private var retryUntil: TimeInterval = 0
    private var stream = DepthStream(started: CACurrentMediaTime())
    private var previousIdleSetting = false
    private var active = false

    init(mode: ScanMode, heightCm: Double?, completion: @escaping Completion) {
        self.mode = mode
        self.heightCm = heightCm
        self.completion = completion
        super.init(nibName: nil, bundle: nil)
        modalPresentationStyle = .fullScreen
        isModalInPresentation = true
    }

    required init?(coder: NSCoder) { nil }
    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(white: 0.035, alpha: 1)
        let title = UILabel()
        title.text = mode.title
        title.font = .preferredFont(forTextStyle: .headline)
        title.textColor = .white
        let cancel = UIButton(type: .system)
        cancel.setTitle("Cancel", for: .normal)
        cancel.tintColor = .white
        cancel.addTarget(self, action: #selector(cancelScan), for: .touchUpInside)
        let header = UIStackView(arrangedSubviews: [title, cancel])
        header.alignment = .center
        header.heightAnchor.constraint(greaterThanOrEqualToConstant: 44).isActive = true

        preview.layer.cornerRadius = 20
        preview.clipsToBounds = true
        preview.accessibilityLabel = "Live rear camera"
        count.textColor = .white
        count.textAlignment = .center
        count.backgroundColor = UIColor.black.withAlphaComponent(0.65)
        count.layer.cornerRadius = 36
        count.clipsToBounds = true
        count.font = .monospacedDigitSystemFont(ofSize: 38, weight: .bold)
        count.isHidden = true
        count.translatesAutoresizingMaskIntoConstraints = false
        preview.addSubview(count)

        status.numberOfLines = 0
        status.textAlignment = .center
        status.font = .preferredFont(forTextStyle: .callout)
        status.textColor = .white
        status.text = "Starting LiDAR…"
        status.setContentCompressionResistancePriority(.required, for: .vertical)

        var button = UIButton.Configuration.filled()
        button.title = mode == .meal ? "Capture depth" : "Start guided scan"
        button.baseBackgroundColor = UIColor(red: 1, green: 0.42, blue: 0.10, alpha: 1)
        button.baseForegroundColor = .black
        button.cornerStyle = .large
        shutter.configuration = button
        shutter.isEnabled = false
        shutter.addTarget(self, action: #selector(capture), for: .touchUpInside)

        let stack = UIStackView(arrangedSubviews: [header, preview, status, shutter])
        stack.axis = .vertical
        stack.spacing = 16
        stack.alignment = .center
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        let safe = view.safeAreaLayoutGuide
        let fill = preview.widthAnchor.constraint(equalTo: stack.widthAnchor)
        fill.priority = .defaultHigh
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 18),
            stack.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -18),
            stack.centerYAnchor.constraint(equalTo: safe.centerYAnchor),
            stack.topAnchor.constraint(greaterThanOrEqualTo: safe.topAnchor, constant: 6),
            stack.bottomAnchor.constraint(lessThanOrEqualTo: safe.bottomAnchor, constant: -12),
            header.widthAnchor.constraint(equalTo: stack.widthAnchor),
            fill, preview.widthAnchor.constraint(lessThanOrEqualTo: stack.widthAnchor),
            preview.heightAnchor.constraint(equalTo: preview.widthAnchor, multiplier: 4.0 / 3.0),
            status.widthAnchor.constraint(equalTo: stack.widthAnchor),
            shutter.widthAnchor.constraint(equalTo: stack.widthAnchor),
            shutter.heightAnchor.constraint(greaterThanOrEqualToConstant: 54),
            count.centerXAnchor.constraint(equalTo: preview.centerXAnchor),
            count.centerYAnchor.constraint(equalTo: preview.centerYAnchor),
            count.widthAnchor.constraint(equalToConstant: 72),
            count.heightAnchor.constraint(equalToConstant: 72),
        ])
        NotificationCenter.default.addObserver(self, selector: #selector(cancelScan),
                                               name: UIApplication.didEnterBackgroundNotification, object: nil)
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard !active, completion != nil else { return }
        let config = ARWorldTrackingConfiguration()
        // Body scans prefer smoothed depth, but need the raw fallback when a
        // smoothed frame has no confidence map. Meals always use the RGB frame's depth.
        let both: ARConfiguration.FrameSemantics = [.sceneDepth, .smoothedSceneDepth]
        config.frameSemantics = mode != .meal && ARWorldTrackingConfiguration.supportsFrameSemantics(both)
            ? both : .sceneDepth
        config.worldAlignment = .gravity
        active = true
        previousIdleSetting = UIApplication.shared.isIdleTimerDisabled
        stream = DepthStream(started: CACurrentMediaTime())
        preview.session.run(config, options: [.resetTracking, .removeExistingAnchors])
        timer = Timer.scheduledTimer(timeInterval: 0.2, target: self, selector: #selector(update), userInfo: nil, repeats: true)
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        stop()
    }

    private func stop() {
        guard active else { return }
        active = false
        timer?.invalidate()
        timer = nil
        preview.session.pause()
        coach.stopSpeaking(at: .immediate)
        empty = nil
        front = nil
        UIApplication.shared.isIdleTimerDisabled = previousIdleSetting
    }

    private func finish(_ payload: [String: Any]? = nil, error: String? = nil) {
        guard let done = completion else { return }
        completion = nil
        stop()
        dismiss(animated: true) { done(payload, error) }
    }

    @objc private func cancelScan() { finish() }

    private func alignmentIssue(_ frame: ARFrame) -> String? {
        let pose = frame.camera.viewMatrix(for: .portrait).inverse
        if mode == .meal {
            return pose.columns.2.y < 0.92 ? "Point straight down at the plate." : nil
        }
        if pose.columns.1.y < 0.988 { return "Level the phone upright on its stand. Avoid tilt." }
        if let initial = origin,
           simd_distance(initial.columns.3, pose.columns.3) > 0.03 ||
           simd_distance(initial.columns.2, pose.columns.2) > 0.025 ||
           simd_distance(initial.columns.1, pose.columns.1) > 0.025 {
            return "The phone moved. Stabilise the stand and retry."
        }
        return nil
    }

    private func guidance(_ frame: ARFrame) -> String {
        if mode == .meal { return "Centre a flat plate with a few bare spots. Hold still and capture from above." }
        var message = "Frame the area with the rear camera."
        if mode == .full, let heightCm {
            let pixels = Double(frame.camera.imageResolution.width)
            let focal = Double(frame.camera.intrinsics.columns.0.x)
            let distance = heightCm / 100 * focal / (0.8 * pixels)
            message = String(format: "Stand about %.1f m back. Fit head to feet.", distance)
        }
        return message + " Start with no one in view. Turn up the volume for cues."
    }

    @objc private func update() {
        guard active else { return }
        let now = CACurrentMediaTime()
        let current = preview.session.currentFrame
        let timestamp = current.flatMap { frame in
            DepthCapture.reading(from: frame, smoothed: mode != .meal).map { _ in frame.timestamp }
        }
        switch stream.poll(now: now, timestamp: timestamp) {
        case .waiting:
            shutter.isEnabled = false
            return
        case .unavailable:
            finish(error: "LiDAR did not start. Check the lighting and try again.")
            return
        case .interrupted:
            finish(error: "Camera interrupted. Please retry.")
            return
        case .ready: break
        }
        guard let frame = current else { return }
        if now < retryUntil { return }
        if let issue = alignmentIssue(frame) {
            if deadline != nil { finish(error: issue); return }
            shutter.isEnabled = false
            status.text = issue
            return
        }
        guard let deadline else {
            status.text = guidance(frame)
            shutter.isEnabled = true
            return
        }
        let remaining = max(0, Int(ceil(deadline - now)))
        guard remaining != previousCount else { return }
        previousCount = remaining
        count.text = String(remaining)
        if (1...3).contains(remaining) { speak(String(remaining)) }
        if remaining == 0 { takeBodyView(frame) }
    }

    private func retry(_ message: String) {
        shutter.isEnabled = false
        status.text = message
        retryUntil = CACurrentMediaTime() + 2.5
        UINotificationFeedbackGenerator().notificationOccurred(.warning)
    }

    @objc private func capture() {
        guard active, deadline == nil, let frame = preview.session.currentFrame,
              alignmentIssue(frame) == nil else { return }
        guard let grid = DepthCapture.grid(from: frame, smoothed: mode != .meal) else {
            finish(error: "No reliable depth frame. Check lighting and try again.")
            return
        }
        shutter.isEnabled = false
        if mode == .meal {
            if let issue = grid.mealIssue {
                retry(issue.rawValue)
                return
            }
            guard let image = DepthCapture.mealImage(from: frame) else {
                finish(error: "Could not capture a still image.")
                return
            }
            var payload = grid.payload
            payload["image"] = image
            finish(payload)
            return
        }
        let usable = grid.millimetres.filter { $0 >= 600 && $0 <= 5000 }.count
        guard usable > grid.millimetres.count / 3 else {
            retry("Aim at a clear wall within a few metres, then start with nobody in view.")
            return
        }
        origin = frame.camera.viewMatrix(for: .portrait).inverse
        empty = grid
        UIApplication.shared.isIdleTimerDisabled = true
        countdown("Step into view. " + mode.faceInstruction, seconds: 12)
    }

    private func takeBodyView(_ frame: ARFrame) {
        guard let empty, let grid = DepthCapture.grid(from: frame, smoothed: true) else {
            finish(error: "Depth was interrupted. Please repeat both views.")
            return
        }
        if let front {
            UINotificationFeedbackGenerator().notificationOccurred(.success)
            finish(["empty": empty.payload, "front": front.payload, "side": grid.payload])
        } else {
            self.front = grid
            countdown(mode.turnInstruction, seconds: 10)
        }
    }

    private func countdown(_ text: String, seconds: Double) {
        deadline = CACurrentMediaTime() + seconds
        previousCount = -1
        count.isHidden = false
        status.text = text
        shutter.configuration?.title = front == nil ? "Front view" : "Side view"
        speak(text)
    }

    private func speak(_ text: String) {
        let utterance = AVSpeechUtterance(string: text)
        utterance.voice = AVSpeechSynthesisVoice(language: "en-US")
        utterance.rate = AVSpeechUtteranceDefaultSpeechRate
        coach.speak(utterance)
    }
}
