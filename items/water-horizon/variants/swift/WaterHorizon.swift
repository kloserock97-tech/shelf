import CoreMotion
import SwiftUI
import WebKit

/// A portrait hydration indicator. Add water-surface.js to the target's Copy Bundle Resources.
public struct WaterHorizon: View {
    private let progress: Double
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.scenePhase) private var scenePhase

    public init(progress: Double) {
        self.progress = progress.isFinite ? min(1, max(0, progress)) : 0
    }

    public var body: some View {
        WaterSurfaceView(progress: progress, active: scenePhase == .active, reduced: reduceMotion)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Hydration")
            .accessibilityValue(progress.formatted(.percent.precision(.fractionLength(0))))
    }
}

private struct WaterSurfaceView: UIViewRepresentable {
    let progress: Double
    let active: Bool
    let reduced: Bool

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let controller = WKUserContentController()
        if let url = Bundle.main.url(forResource: "water-surface", withExtension: "js"),
           let source = try? String(contentsOf: url, encoding: .utf8) {
            controller.addUserScript(WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        let configuration = WKWebViewConfiguration()
        configuration.userContentController = controller
        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.isOpaque = false
        webView.backgroundColor = UIColor(red: 0.02, green: 0.14, blue: 0.22, alpha: 1)
        webView.scrollView.isScrollEnabled = false
        webView.navigationDelegate = context.coordinator
        context.coordinator.view = webView
        let pan = UIPanGestureRecognizer(target: context.coordinator, action: #selector(Coordinator.onPan(_:)))
        webView.addGestureRecognizer(pan)
        webView.loadHTMLString("""
        <!doctype html><html><head>
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <style>
        html,body{margin:0;width:100%;height:100%;background:#062638;color:white}
        canvas{display:block;width:100%;height:100%;touch-action:none}
        p{padding:1rem;font:1rem system-ui}
        </style></head>
        <body><canvas aria-hidden="true"></canvas><script>
        const canvas = document.querySelector('canvas');
        try {
          window.water = window.createWaterSurface(canvas, \(progress));
        } catch {
          canvas.replaceWith(Object.assign(document.createElement('p'), {
            textContent: 'Water Horizon: check that water-surface.js is in Copy Bundle Resources.'
          }));
        }
        </script></body></html>
        """, baseURL: nil)
        return webView
    }

    func updateUIView(_ view: WKWebView, context: Context) {
        context.coordinator.configure(progress: progress, active: active, reduced: reduced)
    }

    static func dismantleUIView(_ view: WKWebView, coordinator: Coordinator) {
        coordinator.stop()
        view.navigationDelegate = nil
    }

    @MainActor
    final class Coordinator: NSObject, WKNavigationDelegate {
        weak var view: WKWebView?
        private let motion = CMMotionManager()
        private var timer: Timer?
        private var isReady = false
        private var active = false
        private var reduced = false
        private var progress = 0.0
        private var dragging = false
        private var sendingMotion = false
        private var lastSample: Double = 0

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            isReady = true
            applySettings()
        }

        func configure(progress: Double, active: Bool, reduced: Bool) {
            guard progress != self.progress || active != self.active || reduced != self.reduced else { return }
            self.progress = progress
            self.active = active
            self.reduced = reduced
            applySettings()
        }

        private func applySettings() {
            guard isReady else { return }
            view?.evaluateJavaScript("""
            if (window.water) {
                water.setFill(\(progress));
                water.setActive(\(active));
                if (window.waterReduced !== \(reduced)) {
                    window.waterReduced = \(reduced);
                    water.setReduced(\(reduced));
                }
            }
            """)
            guard active && !reduced && motion.isDeviceMotionAvailable else {
                stop()
                return
            }
            guard timer == nil else { return }
            motion.deviceMotionUpdateInterval = 1.0 / 60
            motion.startDeviceMotionUpdates()
            let timer = Timer(timeInterval: 1.0 / 60, repeats: true) { [weak self] _ in
                MainActor.assumeIsolated { self?.sendSample() }
            }
            RunLoop.main.add(timer, forMode: .common)
            self.timer = timer
        }

        private func sendSample() {
            guard !dragging, !sendingMotion, let sample = motion.deviceMotion, sample.timestamp != lastSample else { return }
            lastSample = sample.timestamp
            let x = sample.gravity.x
            let y = -sample.gravity.y
            let upright = min(1, max(0, (hypot(x, y) - 0.12) / 0.35))
            let slope = min(1.65, max(-1.65, -x / max(0.36, y))) * upright
            send(slope: slope, force: sample.userAcceleration.x, light: -sample.gravity.z)
        }

        private func send(slope: Double, force: Double, light: Double) {
            guard let view, isReady else { return }
            sendingMotion = true
            view.evaluateJavaScript("window.water?.setMotion(\(slope), \(force), \(light)); void 0;") { [weak self] _, _ in
                self?.sendingMotion = false
            }
        }

        @objc func onPan(_ gesture: UIPanGestureRecognizer) {
            guard active && !reduced, let view else { return }
            switch gesture.state {
            case .began, .changed:
                dragging = true
                let slope = min(1.3, max(-1.3, Double(gesture.translation(in: view).x) / 110))
                send(slope: slope, force: 0, light: slope * 0.55)
            case .ended, .cancelled, .failed:
                dragging = false
                send(slope: 0, force: 0, light: 0)
                sendSample()
            default: break
            }
        }

        func stop() {
            timer?.invalidate()
            timer = nil
            motion.stopDeviceMotionUpdates()
            lastSample = 0
            dragging = false
        }
    }
}
