import AppKit
import AVFoundation
import CoreImage
import CoreVideo
import ImageIO

let width = 592, height = 1280, fps = 60
let view = CGRect(x: 0, y: 0, width: width, height: height)
let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
let space = CGColorSpace(name: CGColorSpace.sRGB)!
let white = CGColor(gray: 1, alpha: 1)
let ink = CGColor(red: 0.043, green: 0.048, blue: 0.062, alpha: 1)
let blue = CGColor(red: 0.12, green: 0.35, blue: 0.95, alpha: 1)
let gray = CGColor(gray: 0.53, alpha: 1)
let track = CGColor(red: 0.86, green: 0.90, blue: 0.99, alpha: 1)
let macros = [
    CGColor(red: 0.35, green: 0.27, blue: 0.91, alpha: 1),
    CGColor(red: 0.59, green: 0.25, blue: 0.90, alpha: 1),
    CGColor(red: 0.97, green: 0.49, blue: 0.36, alpha: 1)
]
let ciContext = CIContext(options: [.cacheIntermediates: false])
func load(_ name: String) -> CGImage {
    let url = root.appendingPathComponent("assets/\(name).jpg")
    return CGImageSourceCreateWithURL(url as CFURL, nil).flatMap { CGImageSourceCreateImageAtIndex($0, 0, nil) }!
}
let add = load("add"), meals = load("meals"), salad = load("salad"), gallery = load("gallery")
let photoDimension = Double(salad.width)
let gridStep = Double(width) / 3
let tileSize = gridStep - 2
let tileCenter = CGPoint(x: Double(width) / 2, y: 538)
let iconSlot = CGRect(x: 45, y: 625, width: 70, height: 70)
let plateBounds = CGRect(x: 50, y: 38, width: 429, height: 450)

func clamp(_ value: Double) -> Double { min(1, max(0, value)) }
func phase(_ t: Double, _ start: Double, _ end: Double) -> Double { clamp((t - start) / (end - start)) }
func smooth(_ t: Double) -> Double { t * t * (3 - 2 * t) }
func easeOut(_ t: Double) -> Double { 1 - pow(1 - t, 3) }
func lerp(_ a: Double, _ b: Double, _ t: Double) -> Double { a + (b - a) * t }
func centered(_ x: Double, _ y: Double, _ size: Double) -> CGRect {
    CGRect(x: x - size / 2, y: y - size / 2, width: size, height: size)
}
func rounded(_ rect: CGRect, _ radius: Double) -> CGPath {
    CGPath(roundedRect: rect, cornerWidth: radius, cornerHeight: radius, transform: nil)
}
func fill(_ context: CGContext, _ rect: CGRect, _ color: CGColor, _ radius: Double = 0) {
    context.setFillColor(color)
    if radius == 0 { context.fill(rect); return }
    context.addPath(rounded(rect, radius))
    context.fillPath()
}
func image(_ context: CGContext, _ bitmap: CGImage, _ rect: CGRect, alpha: Double = 1) {
    context.saveGState()
    context.setAlpha(alpha)
    context.translateBy(x: rect.minX, y: rect.maxY)
    context.scaleBy(x: 1, y: -1)
    context.draw(bitmap, in: CGRect(origin: .zero, size: rect.size))
    context.restoreGState()
}
func verticalBlur(_ context: CGContext, bounds: CGRect, radius: Double, draw: (CGContext) -> Void) {
    guard radius >= 1,
          let layer = CGContext(data: nil, width: Int(bounds.width), height: Int(bounds.height),
              bitsPerComponent: 8, bytesPerRow: 0, space: space,
              bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
    else { draw(context); return }
    layer.translateBy(x: -bounds.minX, y: bounds.maxY)
    layer.scaleBy(x: 1, y: -1)
    draw(layer)
    guard let snapshot = layer.makeImage() else { draw(context); return }
    let source = CIImage(cgImage: snapshot)
    let blurred = source.applyingFilter("CIMotionBlur", parameters: [
        kCIInputRadiusKey: radius, kCIInputAngleKey: Double.pi / 2
    ])
    image(context, ciContext.createCGImage(blurred, from: source.extent) ?? snapshot, bounds)
}

func label(_ context: CGContext, _ text: String, _ size: Double, _ x: Double, _ y: Double,
           weight: NSFont.Weight = .regular, color: CGColor = ink, anchor: Double = 0) {
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(cgContext: context, flipped: true)
    let line = NSAttributedString(string: text, attributes: [
        .font: NSFont.systemFont(ofSize: size, weight: weight),
        .foregroundColor: NSColor(cgColor: color)!
    ])
    line.draw(at: CGPoint(x: x - line.size().width * anchor, y: y))
    NSGraphicsContext.restoreGraphicsState()
}
func pixelData(_ bitmap: CGImage) -> [UInt8] {
    let row = bitmap.width * 4
    var bytes = [UInt8](repeating: 0, count: row * bitmap.height)
    bytes.withUnsafeMutableBytes { buffer in
        let context = CGContext(data: buffer.baseAddress, width: bitmap.width, height: bitmap.height,
            bitsPerComponent: 8, bytesPerRow: row, space: space,
            bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
        context.draw(bitmap, in: CGRect(x: 0, y: 0, width: bitmap.width, height: bitmap.height))
    }
    return bytes
}
func tint(_ bytes: [UInt8], _ index: Int) -> CGColor {
    CGColor(red: Double(bytes[index]) / 255, green: Double(bytes[index + 1]) / 255,
            blue: Double(bytes[index + 2]) / 255, alpha: 1)
}

let mealPixels = pixelData(meals)
let cleanBody: CGImage = {
    let bodyHeight = 438
    let context = CGContext(data: nil, width: width, height: bodyHeight, bitsPerComponent: 8,
        bytesPerRow: 0, space: space, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
    context.translateBy(x: 0, y: Double(bodyHeight))
    context.scaleBy(x: 1, y: -1)
    for row in 0..<bodyHeight {
        let y = row + 318
        let offset = y * meals.width * 4
        let left = tint(mealPixels, offset + 7 * 4)
        let right = tint(mealPixels, offset + (meals.width - 8) * 4)
        let gradient = CGGradient(colorsSpace: space, colors: [left, right] as CFArray, locations: [0, 1])!
        context.saveGState()
        context.clip(to: CGRect(x: 0, y: row, width: width, height: 1))
        context.drawLinearGradient(gradient, start: .zero, end: CGPoint(x: width, y: 0), options: [])
        context.restoreGState()
    }
    return context.makeImage()!
}()

let plate: CGPath = {
    let path = CGMutablePath()
    path.move(to: CGPoint(x: 261, y: 38))
    path.addCurve(to: CGPoint(x: 478, y: 254), control1: CGPoint(x: 377, y: 35), control2: CGPoint(x: 478, y: 125))
    path.addCurve(to: CGPoint(x: 273, y: 487), control1: CGPoint(x: 482, y: 384), control2: CGPoint(x: 392, y: 482))
    path.addCurve(to: CGPoint(x: 50, y: 270), control1: CGPoint(x: 159, y: 493), control2: CGPoint(x: 57, y: 401))
    path.addCurve(to: CGPoint(x: 261, y: 38), control1: CGPoint(x: 43, y: 144), control2: CGPoint(x: 141, y: 43))
    path.closeSubpath()
    return path
}()
func bowl(_ context: CGContext, in rect: CGRect, alpha: Double = 1) {
    context.saveGState()
    let scale = rect.width / plateBounds.width
    context.translateBy(x: rect.minX - plateBounds.minX * scale, y: rect.minY - plateBounds.minY * scale)
    context.scaleBy(x: scale, y: scale)
    context.addPath(plate)
    context.clip()
    image(context, salad, CGRect(x: 0, y: 0, width: photoDimension, height: photoDimension), alpha: alpha)
    context.restoreGState()
}

func saladIcon(_ context: CGContext, at rect: CGRect, alpha: Double = 1) {
    let mint = CGColor(red: 0.90, green: 0.97, blue: 0.92, alpha: 1)
    let green = CGColor(red: 0.13, green: 0.42, blue: 0.29, alpha: 1)
    let leafGreen = CGColor(red: 0.32, green: 0.66, blue: 0.40, alpha: 1)
    let tomato = CGColor(red: 0.94, green: 0.42, blue: 0.32, alpha: 1)
    context.saveGState()
    context.setAlpha(alpha)
    context.beginTransparencyLayer(auxiliaryInfo: nil)
    context.translateBy(x: rect.minX, y: rect.minY)
    context.scaleBy(x: rect.width / 70, y: rect.height / 70)
    fill(context, CGRect(x: 0, y: 0, width: 70, height: 70), mint, 19)

    let leaves = CGMutablePath()
    leaves.move(to: CGPoint(x: 30, y: 36))
    leaves.addQuadCurve(to: CGPoint(x: 18, y: 23), control: CGPoint(x: 18, y: 36))
    leaves.addQuadCurve(to: CGPoint(x: 32, y: 34), control: CGPoint(x: 30, y: 20))
    leaves.addQuadCurve(to: CGPoint(x: 42, y: 16), control: CGPoint(x: 30, y: 20))
    leaves.addQuadCurve(to: CGPoint(x: 39, y: 36), control: CGPoint(x: 50, y: 28))
    leaves.closeSubpath()
    context.setFillColor(leafGreen)
    context.addPath(leaves)
    context.fillPath()

    context.setFillColor(tomato)
    context.fillEllipse(in: CGRect(x: 44, y: 25, width: 9, height: 9))
    let bowl = CGMutablePath()
    bowl.move(to: CGPoint(x: 15, y: 37))
    bowl.addLine(to: CGPoint(x: 55, y: 37))
    bowl.addCurve(to: CGPoint(x: 35, y: 55), control1: CGPoint(x: 53, y: 49), control2: CGPoint(x: 45, y: 55))
    bowl.addCurve(to: CGPoint(x: 15, y: 37), control1: CGPoint(x: 25, y: 55), control2: CGPoint(x: 17, y: 49))
    context.setFillColor(green)
    context.addPath(bowl)
    context.fillPath()
    fill(context, CGRect(x: 24, y: 41, width: 22, height: 2), mint, 1)
    context.endTransparencyLayer()
    context.restoreGState()
}

func frostedTap(_ context: CGContext, _ x: Double, _ y: Double, progress: Double, maxRadius: Double) {
    guard progress > 0 && progress < 1 else { return }
    // A fast press opens the lens, then the outer edge recedes before it vanishes.
    let expansion = progress < 0.41 ? easeOut(progress / 0.41) : 1 - smooth((progress - 0.41) / 0.59)
    let center = CGPoint(x: x, y: y)
    let diameter = lerp(46, maxRadius * 2, expansion)
    let outer = centered(x, y, diameter)
    let path = CGMutablePath()
    path.addEllipse(in: outer)
    path.addEllipse(in: outer.insetBy(dx: diameter * 0.19, dy: diameter * 0.19))
    context.saveGState()
    context.addPath(path)
    context.clip(using: .evenOdd)
    let crop = outer.insetBy(dx: -16, dy: -16).intersection(view).integral
    if let frame = context.makeImage(), let under = frame.cropping(to: crop) {
        let input = CIImage(cgImage: under)
        let frosted = input.clampedToExtent().applyingFilter("CIGaussianBlur", parameters: [kCIInputRadiusKey: 9])
        if let blur = ciContext.createCGImage(frosted, from: input.extent) {
            image(context, blur, crop, alpha: 0.82)
        }
    }
    let gradient = CGGradient(colorsSpace: space, colors: [
        CGColor(red: 0.92, green: 0.97, blue: 1, alpha: 0.76 * expansion),
        CGColor(red: 0.68, green: 0.81, blue: 0.99, alpha: 0.76 * expansion),
        CGColor(red: 0.94, green: 0.97, blue: 1, alpha: 0.55 * expansion)
    ] as CFArray, locations: [0, 0.66, 1])!
    context.drawLinearGradient(gradient, start: CGPoint(x: center.x - diameter / 3, y: outer.minY),
        end: CGPoint(x: center.x + diameter / 3, y: outer.maxY), options: [])
    context.restoreGState()
}

let galleryTiles = (0..<9).map { index in
    let cell = gallery.width / 3
    return index == 4 ? salad : gallery.cropping(to: CGRect(x: index % 3 * cell, y: index / 3 * cell,
        width: cell, height: cell))!
}
func picker(_ context: CGContext, lift: Double, scale: Double, selectedOpacity: Double) {
    context.saveGState()
    context.translateBy(x: 0, y: lift)
    context.addPath(rounded(CGRect(x: 0, y: 130, width: width, height: 1210), 38))
    context.clip()
    fill(context, view, white)
    fill(context, CGRect(x: 247, y: 140, width: 98, height: 7), CGColor(gray: 0.83, alpha: 1), 4)
    fill(context, centered(51, 184, 56), CGColor(gray: 0.96, alpha: 1), 28)
    label(context, "×", 36, 51, 159, anchor: 0.5)
    fill(context, CGRect(x: 159, y: 155, width: 274, height: 56), CGColor(gray: 0.965, alpha: 1), 28)
    fill(context, CGRect(x: 164, y: 160, width: 118, height: 46), CGColor(gray: 0.90, alpha: 1), 23)
    label(context, "Фото", 23, 222, 169, weight: .semibold, anchor: 0.5)
    label(context, "Коллекции", 23, 354, 169, anchor: 0.5)

    for (index, tile) in galleryTiles.enumerated() {
        let x = gridStep * (Double(index % 3) + 0.5)
        let y = tileCenter.y + Double(index / 3 - 1) * gridStep
        let cell = centered(x, y, tileSize)
        if index == 4 {
            fill(context, cell, CGColor(red: 0.30, green: 0.19, blue: 0.12, alpha: 1))
            image(context, tile, centered(x, y, tileSize * scale), alpha: selectedOpacity)
        } else {
            image(context, tile, cell)
        }
    }
    context.restoreGState()
}

struct Particle {
    let x: Double
    let y: Double
    let noise: Double
    let release: Double
    let color: CGColor
}
let photoPixels = pixelData(salad)
let photoSide = salad.width

func erosionTime(x: Double, y: Double) -> Double {
    let side = Double(photoSide)
    let distance = min(x, y * 0.84, side - x, (side - y) * 1.12)
    let turbulentEdge = 10 * sin(y * 0.052 + sin(x * 0.024)) + 8 * cos(x * 0.071 - y * 0.04)
    return max(0.015, min(0.66, (distance + turbulentEdge) / 280))
}

// Alpha belongs to the photograph, so the opaque center survives while the edges break up.
let erosionMap: [Float] = (0..<(photoSide * photoSide)).map { i in
    let x = Double(i % photoSide), y = Double(i / photoSide)
    let fleck = Double((UInt32(i + 1) &* 2_654_435_761) >> 24) / 255
    return Float(erosionTime(x: x, y: y) + 0.06 * fleck)
}
let plateCoverage: [UInt8] = {
    var pixels = [UInt8](repeating: 0, count: photoSide * photoSide)
    pixels.withUnsafeMutableBytes { buffer in
        let mask = CGContext(data: buffer.baseAddress, width: photoSide, height: photoSide,
            bitsPerComponent: 8, bytesPerRow: photoSide, space: CGColorSpaceCreateDeviceGray(),
            bitmapInfo: CGImageAlphaInfo.none.rawValue)!
        mask.translateBy(x: 0, y: Double(photoSide))
        mask.scaleBy(x: 1, y: -1)
        mask.setFillColor(gray: 1, alpha: 1)
        mask.addPath(plate)
        mask.fillPath()
    }
    return pixels
}()
func erodedPhoto(progress: Double, lifted: Double) -> CGImage {
    var pixels = photoPixels
    let time = Float(progress)
    for index in erosionMap.indices {
        let edge = max(0, min(1, (time - erosionMap[index]) / 0.16))
        let opacity = 1 - edge * edge * (3 - 2 * edge)
        let background = 255 - Float(plateCoverage[index]) * Float(lifted)
        pixels[index * 4 + 3] = UInt8(opacity * background)
    }
    let provider = CGDataProvider(data: Data(pixels) as CFData)!
    return CGImage(width: photoSide, height: photoSide, bitsPerComponent: 8, bitsPerPixel: 32,
        bytesPerRow: photoSide * 4, space: space,
        bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.last.rawValue),
        provider: provider, decode: nil, shouldInterpolate: true, intent: .defaultIntent)!
}
let particles: [Particle] = (0..<180).flatMap { row in
    (0..<180).compactMap { column in
        var seed = UInt32(row * 180 + column + 1) &* 2_654_435_761
        seed = (seed ^ (seed >> 16)) &* 0x21f0aaad
        seed = (seed ^ (seed >> 15)) &* 0x735a2d97
        seed ^= seed >> 15
        let jitter = Double(seed & 1023) / 1024
        let x = Double(column) * 3 + 3 * Double((seed >> 10) & 1023) / 1024
        let y = Double(row) * 3 + 3 * Double((seed >> 20) & 1023) / 1024
        guard !plate.contains(CGPoint(x: x, y: y)) else { return nil }
        return Particle(x: x, y: y, noise: jitter, release: erosionTime(x: x, y: y) + 0.05 * jitter,
            color: tint(photoPixels, (Int(y) * salad.width + Int(x)) * 4))
    }
}
func scatter(_ context: CGContext, over photo: CGRect, progress: Double) {
    context.saveGState()
    context.translateBy(x: photo.minX, y: photo.minY)
    context.scaleBy(x: photo.width / 540, y: photo.width / 540)
    for grain in particles {
        let age = progress - grain.release
        guard age > 0 else { continue }
        let edge = easeOut(phase(age, 0, 0.57))
        let birth = smooth(phase(age, 0, 0.11))
        let gone = smooth(phase(age, 0.24 + grain.noise * 0.10, 0.49 + grain.noise * 0.10))
        let opacity = birth * (1 - gone) * (1 - smooth(phase(progress, 0.79, 1)))
        guard opacity > 0.015 else { continue }
        let x = grain.x + (grain.x - 270) * edge * (0.01 + 0.19 * grain.noise) + 10 * edge * sin(grain.y * 0.06 + grain.noise * 6)
        let y = grain.y - edge * (53 + 120 * grain.noise) + sin(grain.x * 0.021) * edge * 12
        let length = lerp(3.4, 4.4 + 6.9 * grain.noise, edge)
        context.setAlpha(opacity)
        context.setFillColor(grain.color)
        context.fillEllipse(in: CGRect(x: x, y: y, width: lerp(3.7, 0.95 + 0.9 * grain.noise, edge), height: length))
    }
    context.restoreGState()
}

func sweep(_ context: CGContext, _ rect: CGRect, _ progress: Double, draw: () -> Void) {
    guard progress > 0 else { return }
    if progress >= 1 { draw(); return }
    context.saveGState()
    context.clip(to: rect)
    context.beginTransparencyLayer(auxiliaryInfo: nil)
    draw()
    let x = rect.minX + (rect.width + 27) * progress
    let mask = CGGradient(colorsSpace: space, colors: [
        white, white.copy(alpha: 0)!
    ] as CFArray, locations: [0, 1])!
    context.setBlendMode(.destinationIn)
    context.drawLinearGradient(mask, start: CGPoint(x: x - 26, y: 0), end: CGPoint(x: x, y: 0),
        options: [.drawsBeforeStartLocation, .drawsAfterEndLocation])
    context.endTransparencyLayer()
    context.restoreGState()
}

func mealContent(_ context: CGContext, t: Double, offset: Double) {
    context.saveGState()
    context.clip(to: CGRect(x: 0, y: 316, width: width, height: 720))
    context.translateBy(x: 0, y: offset)
    let values = smooth(phase(t, 3.65, 3.93))
    fill(context, CGRect(x: 23, y: 339, width: 546, height: 205), white, 32)
    func energyLine(_ energy: String, alpha: Double) {
        let energyWidth = (energy as NSString).size(withAttributes: [.font: NSFont.systemFont(ofSize: 44, weight: .bold)]).width
        label(context, energy, 44, 44, 363, weight: .bold, color: ink.copy(alpha: alpha)!)
        label(context, "/ 2 571 ккал", 24, 54 + energyWidth, 382, weight: .medium, color: gray.copy(alpha: alpha)!)
    }
    energyLine("0", alpha: 1 - values)
    energyLine("120", alpha: values)
    let captions = ["Белки", "Жиры", "Углеводы"]
    let totals = [129, 86, 321]
    let kcal = [4, 8, 8]
    for index in captions.indices {
        let x = 44 + Double(index) * 174
        label(context, captions[index], 20, x, 435)
        fill(context, CGRect(x: x, y: 471, width: 153, height: 12), track, 6)
        if values > 0 {
            fill(context, CGRect(x: x, y: 471, width: 12 + 153 * Double(kcal[index]) / Double(totals[index]) * values,
                height: 12), macros[index].copy(alpha: values)!, 6)
        }
        let amountWidth = ("0" as NSString).size(withAttributes: [.font: NSFont.monospacedDigitSystemFont(ofSize: 22, weight: .medium)]).width
        label(context, "0", 22, x, 494, weight: .medium, color: ink.copy(alpha: 1 - values)!)
        label(context, "\(kcal[index])", 22, x, 494, weight: .medium, color: ink.copy(alpha: values)!)
        label(context, "/ \(totals[index]) г", 22, x + amountWidth + 5, 494, color: gray)
    }

    let card = easeOut(phase(t, 3.13, 3.61))
    if card > 0 {
        context.saveGState()
        context.setAlpha(card)
        label(context, "ЗАВТРАК", 15, 45, 566, weight: .semibold, color: blue)
        fill(context, CGRect(x: 23, y: 596, width: 546, height: 136), white, 32)
        fill(context, iconSlot, CGColor(gray: 0.977, alpha: 1), 19)
        context.restoreGState()
        sweep(context, CGRect(x: 136, y: 619, width: 169, height: 31), phase(t, 3.49, 3.90)) {
            label(context, "Салат с фетой", 21, 136, 620, weight: .semibold)
        }
        sweep(context, CGRect(x: 136, y: 649, width: 153, height: 28), phase(t, 3.87, 4.20)) {
            label(context, "120 ккал · 100 г", 17, 136, 650, color: gray)
        }
        let details = smooth(phase(t, 4.06, 4.29))
        if details > 0 {
            context.saveGState()
            context.setAlpha(details)
            label(context, "11:51", 19, 546, 620, color: gray, anchor: 1)
            for (index, value) in ["4 г", "8 г", "8 г"].enumerated() {
                let x = 136 + Double(index) * 52
                fill(context, CGRect(x: x, y: 692, width: 11, height: 11), macros[index], 3)
                label(context, value, 16, x + 16, 688)
            }
            context.restoreGState()
        }
    }
    context.restoreGState()
}
func mealsScreen(_ context: CGContext, t: Double, shift: Double, blur: Double) {
    image(context, meals, view)
    context.saveGState()
    context.clip(to: CGRect(x: 0, y: 318, width: width, height: 438))
    context.beginTransparencyLayer(auxiliaryInfo: nil)
    image(context, cleanBody, CGRect(x: 0, y: 318, width: width, height: 438))
    context.setBlendMode(.destinationIn)
    let fade = CGGradient(colorsSpace: space, colors: [white, white.copy(alpha: 0)!] as CFArray,
                          locations: [0, 1])!
    context.drawLinearGradient(fade, start: CGPoint(x: 0, y: 736), end: CGPoint(x: 0, y: 756),
                               options: [.drawsBeforeStartLocation])
    context.endTransparencyLayer()
    context.restoreGState()
    verticalBlur(context, bounds: CGRect(x: 0, y: 316, width: width, height: 720), radius: blur) { layer in
        mealContent(layer, t: t, offset: shift)
    }
}

func render(_ context: CGContext, _ t: Double) {
    context.translateBy(x: 0, y: Double(height))
    context.scaleBy(x: 1, y: -1)
    context.interpolationQuality = .high

    let fly = smooth(phase(t, 3.07, 3.66))
    let panClock = phase(t, 3.02, 3.61)
    let pan = smooth(panClock)
    let scrollBlur = 20 * pow(4 * panClock * (1 - panClock), 3)
    let returning = phase(t, 2.24, 2.58)
    let baseTint = 0.17 * easeOut(phase(t, 2.24, 2.49)) * (1 - smooth(phase(t, 3.08, 3.51)))
    let bodyShift = t < 2.24 ? 0 : 128 * (1 - pan)
    mealsScreen(context, t: t, shift: bodyShift, blur: scrollBlur)
    fill(context, view, ink.copy(alpha: baseTint)!)
    frostedTap(context, 528, 1083, progress: phase(t, 0.19, 0.64), maxRadius: 130)

    let addEnter = easeOut(phase(t, 0.43, 0.91))
    if addEnter > 0 && returning < 1 {
        let offset = (1 - addEnter + smooth(returning)) * Double(height)
        context.saveGState()
        context.translateBy(x: 0, y: offset)
        if offset > 0 { context.clip(to: CGRect(x: 0, y: 63, width: width, height: height - 63)) }
        image(context, add, view)
        context.restoreGState()
        frostedTap(context, 435, 1085, progress: phase(t, 0.97, 1.47), maxRadius: 157)
    }

    let pickerClock = phase(t, 1.29, 1.62)
    let pickerUp = easeOut(pickerClock)
    let pickerDown = phase(t, 2.24, 2.56)
    let detached = t >= 2.24
    let pulse = smooth(phase(t, 1.83, 1.98)) * (1 - smooth(phase(t, 1.98, 2.19)))
    let pickedSize = 1 - 0.09 * pulse
    if pickerUp > 0 && pickerDown < 1 {
        let lift = 1160 * (1 - pickerUp + smooth(pickerDown))
        fill(context, view, ink.copy(alpha: 0.18 * pickerUp * (1 - pickerDown))!)
        let radius = 26 * max(sin(.pi * pickerClock), sin(.pi * pickerDown))
        verticalBlur(context, bounds: view, radius: radius) { layer in
            picker(layer, lift: lift, scale: pickedSize,
                selectedOpacity: 1 - smooth(phase(t, 2.24, 2.38)))
        }
        frostedTap(context, tileCenter.x, tileCenter.y + lift,
            progress: phase(t, 1.74, 2.19), maxRadius: 179)
    }

    guard detached else { return }
    let zoom = easeOut(phase(t, 2.24, 2.52))
    let size = lerp(tileSize, 522, zoom)
    let largePhoto = centered(tileCenter.x, lerp(tileCenter.y, 644, zoom), size)
    let dissolve = phase(t, 2.75, 3.36)
    if dissolve < 1 {
        context.saveGState()
        context.addPath(rounded(largePhoto, lerp(3, 14, zoom)))
        context.clip()
        let lifted = smooth(phase(t, 3.00, 3.07))
        let backdrop = dissolve > 0 ? erodedPhoto(progress: dissolve, lifted: lifted) : salad
        image(context, backdrop, largePhoto)
        context.restoreGState()
        if dissolve > 0 { scatter(context, over: largePhoto, progress: dissolve) }
    }
    if dissolve > 0 {
        let scale = size / photoDimension
        let origin = CGRect(x: largePhoto.minX + plateBounds.minX * scale, y: largePhoto.minY + plateBounds.minY * scale,
                            width: plateBounds.width * scale, height: plateBounds.height * scale)
        let rect = CGRect(x: lerp(origin.minX, iconSlot.minX, fly),
            y: lerp(origin.minY, iconSlot.minY + bodyShift, fly) - 128 * sin(.pi * fly),
            width: lerp(origin.width, iconSlot.width, fly),
            height: lerp(origin.height, iconSlot.height, fly))
        let handoff = smooth(phase(t, 3.56, 3.69))
        if handoff < 1 { bowl(context, in: rect, alpha: 1 - handoff) }
        if handoff > 0 {
            let iconSize = lerp(64, iconSlot.width, handoff)
            saladIcon(context, at: centered(rect.midX, rect.midY, iconSize), alpha: handoff)
        }
    }
}

let path = CommandLine.arguments.dropFirst().first ?? "salad-motion.mp4"
let bitrate = CommandLine.arguments.dropFirst(2).first.flatMap(Int.init) ?? 6_500_000
let duration = 5.5
let output = URL(fileURLWithPath: path)
guard !FileManager.default.fileExists(atPath: output.path) else { fatalError("Choose a new output filename") }
let writer = try AVAssetWriter(outputURL: output, fileType: .mp4)
let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
    AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: width, AVVideoHeightKey: height,
    AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: bitrate]
])
writer.shouldOptimizeForNetworkUse = true
let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
    kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
    kCVPixelBufferWidthKey as String: width, kCVPixelBufferHeightKey as String: height,
    kCVPixelBufferCGImageCompatibilityKey as String: true,
    kCVPixelBufferCGBitmapContextCompatibilityKey as String: true
])
writer.add(input)
guard writer.startWriting() else { throw writer.error! }
writer.startSession(atSourceTime: .zero)
for frame in 0..<Int(duration * Double(fps)) {
    while !input.isReadyForMoreMediaData && writer.status == .writing { Thread.sleep(forTimeInterval: 0.002) }
    guard writer.status == .writing else { throw writer.error! }
    try autoreleasepool {
        var buffer: CVPixelBuffer?
        guard CVPixelBufferPoolCreatePixelBuffer(nil, adaptor.pixelBufferPool!, &buffer) == kCVReturnSuccess,
              let buffer else { fatalError("Cannot allocate frame") }
        CVPixelBufferLockBaseAddress(buffer, [])
        do {
            defer { CVPixelBufferUnlockBaseAddress(buffer, []) }
            let context = CGContext(data: CVPixelBufferGetBaseAddress(buffer), width: width, height: height,
                bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(buffer), space: space,
                bitmapInfo: CGBitmapInfo.byteOrder32Little.rawValue | CGImageAlphaInfo.premultipliedFirst.rawValue)!
            render(context, Double(frame) / Double(fps))
        }
        guard adaptor.append(buffer, withPresentationTime: CMTime(value: Int64(frame), timescale: Int32(fps))) else {
            throw writer.error ?? NSError(domain: "Frame encoding", code: frame)
        }
    }
}
input.markAsFinished()
let finished = DispatchSemaphore(value: 0)
writer.finishWriting { finished.signal() }
finished.wait()
guard writer.status == .completed else { throw writer.error! }
