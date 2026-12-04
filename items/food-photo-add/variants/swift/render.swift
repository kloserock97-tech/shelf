import AppKit
import AVFoundation
import CoreVideo
import ImageIO

let width = 592, height = 1280, fps = 60
let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
func load(_ name: String) -> CGImage {
    let url = root.appendingPathComponent("assets/\(name).jpg")
    return CGImageSourceCreateWithURL(url as CFURL, nil).flatMap {
        CGImageSourceCreateImageAtIndex($0, 0, nil)
    }!
}
let add = load("add"), meals = load("meals"), food = load("food")
let screen = CGRect(x: 0, y: 0, width: width, height: height)
let cardArea = CGRect(x: 10, y: 554, width: 572, height: 191)
let backdropTop = meals.cropping(to: CGRect(x: 10, y: 553, width: 572, height: 1))!
let backdropBottom = meals.cropping(to: CGRect(x: 10, y: 745, width: 572, height: 1))!
let foodSquare = food.cropping(to: CGRect(x: 90, y: 0, width: 540, height: 540))!
let sRGB = CGColorSpace(name: CGColorSpace.sRGB)!
let white = CGColor(gray: 1, alpha: 1)
let ink = CGColor(red: 0.06, green: 0.09, blue: 0.15, alpha: 1)
let blue = CGColor(red: 0.21, green: 0.49, blue: 1, alpha: 1)
let sheetColor = CGColor(red: 0.96, green: 0.97, blue: 0.99, alpha: 1)
func unit(_ x: Double) -> Double { min(1, max(0, x)) }
func step(_ a: Double, _ b: Double, _ t: Double) -> Double { unit((t-a)/(b-a)) }
func smooth(_ x: Double) -> Double { x*x*(3-2*x) }
func out(_ x: Double) -> Double { 1-pow(1-x,3) }
func mix(_ a: Double, _ b: Double, _ u: Double) -> Double { a+(b-a)*u }
func rect(_ x: Double,_ y: Double,_ size: Double) -> CGRect {
    CGRect(x:x-size/2,y:y-size/2,width:size,height:size)
}
func shape(_ r: CGRect,_ radius: Double) -> CGPath {
    CGPath(roundedRect:r,cornerWidth:radius,cornerHeight:radius,transform:nil)
}
func fill(_ c: CGContext,_ r: CGRect,_ color: CGColor,_ radius: Double = 0) {
    c.setFillColor(color)
    c.addPath(shape(r,radius))
    c.fillPath()
}
func bitmap(_ c: CGContext,_ image: CGImage,_ r: CGRect,_ alpha: Double = 1) {
    c.saveGState()
    c.setAlpha(alpha)
    c.translateBy(x:r.minX,y:r.maxY)
    c.scaleBy(x:1,y:-1)
    c.draw(image,in:CGRect(origin:.zero,size:r.size))
    c.restoreGState()
}
func label(_ c: CGContext,_ string: String,_ size: Double,_ x: Double,_ y: Double,
           weight: NSFont.Weight = .regular, centered: Bool = false, color: CGColor = ink) {
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(cgContext:c,flipped:true)
    let style: [NSAttributedString.Key:Any] = [
        .font:NSFont.systemFont(ofSize:size,weight:weight), .foregroundColor:NSColor(cgColor:color)!
    ]
    let s = NSAttributedString(string:string,attributes:style)
    s.draw(at:CGPoint(x:x-(centered ? s.size().width/2 : 0),y:y))
    NSGraphicsContext.restoreGraphicsState()
}
func ring(_ c: CGContext,_ x: Double,_ y: Double,_ age: Double) {
    guard age >= 0 && age < 0.43 else { return }
    let u = out(age/0.43)
    c.setLineWidth(mix(10,23,u))
    c.setStrokeColor(blue.copy(alpha:0.43*pow(1-age/0.43,1.2))!)
    c.strokeEllipse(in:rect(x,y,mix(30,238,u)))
}

struct Grain {
    let image: CGImage
    let x: Double, y: Double, phase: Double, drift: Double
}
let grainSize = 5.4
let grains: [Grain] = (0..<100).flatMap { row in
    (0..<100).compactMap { column in
        let x = Double(column)*grainSize, y = Double(row)*grainSize
        let dx = (x-270)/248, dy = (y-270)/248
        guard dx*dx+dy*dy > 1 else { return nil }
        let tile = CGRect(x:x.rounded(.down),y:y.rounded(.down),width:6,height:6)
        guard let patch = foodSquare.cropping(to:tile) else { return nil }
        let n = (row*197+column*131+row*column*11)%997
        return Grain(image:patch,x:x,y:y,phase:Double(n)/997,drift:Double(n%93)/93)
    }
}
let tileX = 107.0, tileY = 635.0, tileSize = 174.0
let tileRect = rect(tileX,tileY,tileSize)
func picker(_ c: CGContext,_ offset: Double,_ marked: Double) {
    c.saveGState()
    c.translateBy(x:0,y:offset)
    fill(c,CGRect(x:0,y:350,width:592,height:990),white,38)
    fill(c,CGRect(x:252,y:360,width:88,height:7),CGColor(gray:0.82,alpha:1),4)
    label(c,"Фото",29,296,408,weight:.semibold,centered:true)
    fill(c,rect(54,424,59),sheetColor,30)
    label(c,"×",35,54,400,centered:true)
    for row in 0..<3 {
        for column in 0..<3 {
            let x = tileX+Double(column)*189
            let y = tileY+Double(row)*189
            fill(c,rect(x,y,tileSize),sheetColor,18)
        }
    }
    c.saveGState()
    c.addPath(shape(tileRect,18))
    c.clip()
    bitmap(c,foodSquare,tileRect)
    fill(c,tileRect,blue.copy(alpha:0.20*marked)!)
    c.restoreGState()
    c.restoreGState()
}
func render(_ c: CGContext, _ t: Double) {
    c.translateBy(x:0,y:Double(height))
    c.scaleBy(x:1,y:-1)
    c.interpolationQuality = .high
    if t >= 2.14 {
        bitmap(c,meals,screen)
        let hidden = 1-out(step(3.02,3.38,t))
        if hidden > 0 {
            c.saveGState()
            c.clip(to:cardArea)
            c.beginTransparencyLayer(auxiliaryInfo:nil)
            for line in 0..<191 {
                let stripe = CGRect(x:cardArea.minX,y:cardArea.minY+Double(line),width:cardArea.width,height:1)
                bitmap(c,backdropTop,stripe)
                bitmap(c,backdropBottom,stripe,Double(line)/190)
            }
            c.setBlendMode(.destinationIn)
            fill(c,cardArea,white.copy(alpha:hidden)!)
            c.endTransparencyLayer()
            c.restoreGState()
        }
        fill(c,screen,ink.copy(alpha:0.14*(1-smooth(step(2.58,3.16,t))))!)
    }

    if t < 2.53 {
        let close = smooth(step(2.14,2.53,t))
        c.saveGState()
        c.translateBy(x:0,y:1215*close)
        if close > 0 {
            c.clip(to: CGRect(x:0,y:65,width:592,height:1215))
        }
        bitmap(c,add,screen)
        ring(c,435,1084,t-0.62)
        if t >= 0.76 && t < 2.19 {
            let up = out(step(0.76,1.13,t))
            let down = smooth(step(1.87,2.19,t))
            fill(c,screen,ink.copy(alpha:0.19*up*(1-down))!)
            picker(c,940*(1-up+down),step(1.57,1.66,t))
            ring(c,tileX,tileY,t-1.53)
        }
        c.restoreGState()
    }

    guard t >= 1.87 && t < 3.58 else { return }
    let zoom = out(step(1.87,2.27,t))
    let dissolve = step(2.42,2.88,t)
    let fly = smooth(step(2.73,3.30,t))
    let settle = 1-smooth(step(3.29,3.58,t))
    let size = mix(mix(tileSize,484,zoom),55,fly)
    let x = mix(mix(tileX,296,zoom),68,fly)
    let y = mix(mix(tileY,643,zoom),632,fly)-64*sin(.pi*fly)
    let destination = rect(x,y,size)

    c.saveGState()
    c.addPath(shape(destination,mix(18,23,zoom)))
    c.clip()
    bitmap(c,foodSquare,destination,pow(1-dissolve,3))
    c.restoreGState()
    if dissolve > 0 && dissolve < 1 {
        let scale = size/540
        for grain in grains {
            let local = step(grain.phase*0.45,0.52+grain.phase*0.48,dissolve)
            guard local < 1 else { continue }
            let dx = (grain.x-270)*local*grain.drift*0.48
            let dy = (grain.y-270)*local*0.29-22*local
            bitmap(c,grain.image,CGRect(x:destination.minX+(grain.x+dx)*scale,
                y:destination.minY+(grain.y+dy)*scale,
                width:(6-3*local)*scale,height:(6-3*local)*scale),1-local)
        }
    }
    if dissolve > 0 {
        let mask = destination.insetBy(dx:size*0.041,dy:size*0.041)
        c.saveGState()
        c.addEllipse(in:mask)
        c.clip()
        bitmap(c,foodSquare,destination,settle)
        c.restoreGState()
    }
}

let output = URL(fileURLWithPath: CommandLine.arguments.dropFirst().first ?? "food-motion.mp4")
guard !FileManager.default.fileExists(atPath:output.path) else {
    fatalError("Choose a new output filename")
}
let writer = try AVAssetWriter(outputURL:output,fileType:.mp4)
writer.metadata = [
    {
        let item = AVMutableMetadataItem()
        item.identifier = .commonIdentifierDescription
        item.value = "Фото гречки: Ijon, CC BY-SA 4.0, кадрировано. https://commons.wikimedia.org/wiki/File:Гречка_(каша).jpg" as NSString
        return item
    }()
]
let input = AVAssetWriterInput(mediaType:.video,outputSettings:[
    AVVideoCodecKey:AVVideoCodecType.h264,AVVideoWidthKey:width,AVVideoHeightKey:height,
    AVVideoCompressionPropertiesKey:[AVVideoAverageBitRateKey:6500000]
])
let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput:input,sourcePixelBufferAttributes:[
    kCVPixelBufferPixelFormatTypeKey as String:kCVPixelFormatType_32BGRA,
    kCVPixelBufferWidthKey as String:width, kCVPixelBufferHeightKey as String:height,
    kCVPixelBufferCGImageCompatibilityKey as String:true,
    kCVPixelBufferCGBitmapContextCompatibilityKey as String:true
])
writer.add(input)
guard writer.startWriting() else { throw writer.error! }
writer.startSession(atSourceTime:.zero)
for frame in 0..<(fps*5) {
    while !input.isReadyForMoreMediaData && writer.status == .writing {
        Thread.sleep(forTimeInterval:0.002)
    }
    guard writer.status == .writing else { throw writer.error! }
    try autoreleasepool {
        var pixel: CVPixelBuffer?
        guard CVPixelBufferPoolCreatePixelBuffer(nil,adaptor.pixelBufferPool!,&pixel) == kCVReturnSuccess,
              let pixel else { fatalError("Cannot allocate frame") }
        CVPixelBufferLockBaseAddress(pixel,[])
        do {
            defer { CVPixelBufferUnlockBaseAddress(pixel,[]) }
            let context = CGContext(data:CVPixelBufferGetBaseAddress(pixel),width:width,height:height,
                bitsPerComponent:8,bytesPerRow:CVPixelBufferGetBytesPerRow(pixel),space:sRGB,
                bitmapInfo:CGBitmapInfo.byteOrder32Little.rawValue|CGImageAlphaInfo.premultipliedFirst.rawValue)!
            render(context,Double(frame)/Double(fps))
        }
        guard adaptor.append(pixel,withPresentationTime:CMTime(value:Int64(frame),timescale:Int32(fps))) else {
            throw writer.error ?? NSError(domain:"Frame encoding",code:frame)
        }
    }
}
input.markAsFinished()
let done = DispatchSemaphore(value:0)
writer.finishWriting { done.signal() }
done.wait()
guard writer.status == .completed else { throw writer.error! }
