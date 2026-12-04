import CoreMotion
import SwiftUI
import UIKit

/// A portrait hydration indicator. Supply progress in 0...1.
public struct WaterHorizon: View {
    private let progress: Double
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.scenePhase) private var scenePhase
    @StateObject private var water = WaterDynamics()

    public init(progress: Double) {
        self.progress = progress.isFinite ? min(1, max(0, progress)) : 0
    }

    public var body: some View {
        Canvas { context, size in
            water.draw(in: context, size: size, still: reduceMotion)
        }
        .contentShape(Rectangle())
        .gesture(DragGesture(minimumDistance: 8).onChanged { value in
            if !reduceMotion { water.drag = min(1.3, max(-1.3, Double(value.translation.width) / 110)) }
        }.onEnded { _ in water.drag = nil })
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Hydration")
        .accessibilityValue(progress.formatted(.percent.precision(.fractionLength(0))))
        .onAppear {
            water.setFill(progress, immediate: true)
            updateMotion()
        }
        .onChange(of: progress) { _, value in
            water.setFill(value, immediate: reduceMotion)
        }
        .onChange(of: reduceMotion) { _, _ in updateMotion() }
        .onChange(of: scenePhase) { _, _ in updateMotion() }
        .onDisappear { water.stop() }
    }

    private func updateMotion() {
        if scenePhase == .active && !reduceMotion {
            water.start()
        } else {
            water.stop()
            if reduceMotion { water.setFill(progress, immediate: true) }
        }
    }
}

@MainActor
private final class WaterDynamics: ObservableObject {
    private struct Spring {
        var value = 0.0
        var speed = 0.0

        mutating func advance(toward target: Double, frequency: Double, damping: Double,
                              drive: Double = 0, step: Double) {
            speed += ((target - value) * frequency * frequency - 2 * damping * frequency * speed + drive) * step
            value += speed * step
        }
    }

    @Published private var revision = 0
    private var level = Spring()
    private var tilt = Spring()
    private var first = Spring()
    private var second = Spring()
    private var targetFill = 0.0
    private var previousTime: CFTimeInterval = 0
    private var remainder = 0.0
    private let motion = CMMotionManager()
    private var display: CADisplayLink?
    private var relay: DisplayRelay?
    var drag: Double?

    func setFill(_ value: Double, immediate: Bool) {
        let delta = value - targetFill
        targetFill = value
        if immediate {
            level = Spring(value: value)
            tilt = Spring()
            first = Spring()
            second = Spring()
        } else {
            first.speed += delta * 1.35
            second.speed -= delta
        }
        revision += 1
    }

    func start() {
        guard display == nil else { return }
        if motion.isDeviceMotionAvailable {
            motion.deviceMotionUpdateInterval = 1.0 / 60
            motion.startDeviceMotionUpdates()
        }
        let relay = DisplayRelay(owner: self)
        let link = CADisplayLink(target: relay, selector: #selector(DisplayRelay.tick(_:)))
        link.preferredFrameRateRange = CAFrameRateRange(minimum: 30, maximum: 60, preferred: 60)
        link.add(to: .main, forMode: .common)
        self.relay = relay
        display = link
    }

    func stop() {
        motion.stopDeviceMotionUpdates()
        display?.invalidate()
        display = nil
        relay = nil
        previousTime = 0
        remainder = 0
        drag = nil
    }

    @MainActor
    private final class DisplayRelay: NSObject {
        weak var owner: WaterDynamics?
        init(owner: WaterDynamics) { self.owner = owner }

        @objc func tick(_ link: CADisplayLink) {
            guard let owner else {
                link.invalidate()
                return
            }
            owner.advance(at: link.timestamp)
        }
    }

    private func advance(at time: CFTimeInterval) {
        let step = 1.0 / 120
        remainder += previousTime == 0 ? step : min(0.05, max(0, time - previousTime))
        previousTime = time
        let sample = motion.deviceMotion
        let x = sample?.gravity.x ?? 0
        let y = -(sample?.gravity.y ?? -1)
        let upright = min(1, max(0, (hypot(x, y) - 0.12) / 0.35))
        let target = drag ?? min(1.65, max(-1.65, -x / max(0.36, y))) * upright
        let push = drag == nil ? min(1, max(-1, sample?.userAcceleration.x ?? 0)) : 0

        while remainder >= step {
            level.advance(toward: targetFill, frequency: 10, damping: 0.84, step: step)
            tilt.advance(toward: target, frequency: 10, damping: 0.82, step: step)
            first.advance(toward: 0, frequency: 12, damping: 0.27, drive: tilt.speed * 3 - push * 16, step: step)
            second.advance(toward: 0, frequency: 19, damping: 0.32, drive: -tilt.speed * 1.6, step: step)
            remainder -= step
        }
        revision += 1
    }

    func draw(in context: GraphicsContext, size: CGSize, still: Bool) {
        let width = size.width
        let height = size.height
        guard width > 0, height > 0 else { return }
        let count = 48
        let dx = width / CGFloat(count)
        let top = height * 0.21
        let fill = still ? targetFill : min(1, max(0, level.value))
        let offsets = (0...count).map { index -> CGFloat in
            let u = Double(index) / Double(count)
            let wave = first.value * cos(.pi * u) + second.value * cos(2 * .pi * u)
            return still ? 0 : width * ((u - 0.5) * tilt.value + wave)
        }
        let surface = waterline(offsets, top: top, bottom: height, fill: fill)
        var edge = Path()
        edge.move(to: CGPoint(x: 0, y: surface[0]))
        for index in 1...count {
            edge.addLine(to: CGPoint(x: CGFloat(index) * dx, y: surface[index]))
        }
        var wet = edge
        wet.addLine(to: CGPoint(x: width, y: height + 2))
        wet.addLine(to: CGPoint(x: 0, y: height + 2))
        wet.closeSubpath()

        let frame = Path(CGRect(origin: .zero, size: size))
        let air = Gradient(colors: [Color(red: 0.02, green: 0.16, blue: 0.22),
                                    Color(red: 0.22, green: 0.42, blue: 0.42)])
        context.fill(frame, with: .linearGradient(air, startPoint: .zero, endPoint: CGPoint(x: width * 0.85, y: height)))

        let fontSize = min(96, width * 0.23, height * 0.36)
        let labelY = min(height - fontSize * 0.33, max(height * 0.42, surface[14]))
        let label = Text("\(Int((fill * 100).rounded()))%")
            .font(.system(size: fontSize, weight: .medium)).tracking(-fontSize * 0.06).foregroundStyle(Color.white)
        let resolved = context.resolve(label)
        let origin = CGPoint(x: min(24, width * 0.07), y: labelY)
        context.draw(resolved, at: origin, anchor: .leading)

        var water = context
        water.clip(to: wet)
        let depth = Gradient(colors: [Color(red: 0.14, green: 0.60, blue: 0.58),
                                      Color(red: 0.09, green: 0.47, blue: 0.50),
                                      Color(red: 0.46, green: 0.71, blue: 0.67)])
        water.fill(frame, with: .linearGradient(depth, startPoint: CGPoint(x: 0, y: top),
                                                endPoint: CGPoint(x: width * 0.35, y: height)))
        drawRefraction(resolved, at: origin, in: water, surface: surface, dx: dx, size: size, still: still)
        if fill > 0 && fill < 1 {
            water.translateBy(x: 0, y: 5)
            water.stroke(edge, with: .color(Color.mint.opacity(0.22)), lineWidth: 9)
            context.stroke(edge, with: .color(Color.mint.opacity(0.75)), lineWidth: 1.1)
        }
    }

    private func waterline(_ offsets: [CGFloat], top: CGFloat, bottom: CGFloat, fill: Double) -> [CGFloat] {
        let count = offsets.count - 1
        if fill <= 0 { return offsets.map { _ in bottom + 2 } }
        if fill >= 1 { return offsets.map { _ in top - 2 } }
        let height = bottom - top
        var low = top - (offsets.max() ?? 0)
        var high = bottom - (offsets.min() ?? 0)
        for _ in 0..<16 {
            let y = (low + high) / 2
            let depth = offsets.enumerated().reduce(CGFloat.zero) { sum, point in
                let weight = point.offset == 0 || point.offset == count ? 0.5 : 1.0
                return sum + min(height, max(0, bottom - y - point.element)) * weight
            }
            if depth / CGFloat(count) > height * fill { low = y } else { high = y }
        }
        return offsets.map { (low + high) / 2 + $0 }
    }

    private func drawRefraction(_ text: GraphicsContext.ResolvedText, at origin: CGPoint,
                                in water: GraphicsContext, surface: [CGFloat], dx: CGFloat, size: CGSize, still: Bool) {
        let reach = 28.0
        let right = origin.x + text.measure(in: size).width + 12
        for index in 0..<(surface.count - 1) {
            let x = CGFloat(index) * dx
            if x > right { break }
            let crest = max(0, min(size.height, min(surface[index], surface[index + 1])))
            let slope = min(2, max(-2, (surface[index + 1] - surface[max(0, index - 1)]) / dx))
            for offset in stride(from: 0.0, to: reach, by: 4.0) {
                let row = crest + offset
                if row >= size.height { break }
                let falloff = pow(1 - offset / reach, 2)
                let shift = still ? 0 : falloff * (-5 * slope + 3 * sin(Double(index) * 0.39 + second.value * 16))
                var strip = water
                strip.clip(to: Path(CGRect(x: x, y: row, width: dx + 0.2, height: 4)))
                strip.opacity = 0.88
                strip.draw(text, at: CGPoint(x: origin.x - shift, y: origin.y), anchor: .leading)
            }
            let deep = crest + reach
            if deep < size.height {
                var strip = water
                strip.clip(to: Path(CGRect(x: x, y: deep, width: dx + 0.2, height: size.height - deep)))
                strip.opacity = 0.88
                strip.draw(text, at: origin, anchor: .leading)
            }
        }
    }
}
