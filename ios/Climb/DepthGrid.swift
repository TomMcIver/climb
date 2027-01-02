import Foundation

// Startup can take longer than a brief loss of depth during a countdown.
// A repeated frame must never become the next view in a body scan.
struct DepthStream {
    enum Status { case waiting, ready, unavailable, interrupted }

    private var lastArrival: TimeInterval
    private var lastTimestamp: TimeInterval?

    init(started: TimeInterval) { lastArrival = started }

    mutating func poll(now: TimeInterval, timestamp: TimeInterval?) -> Status {
        if let timestamp, timestamp.isFinite, timestamp != lastTimestamp {
            lastTimestamp = timestamp
            lastArrival = now
            return .ready
        }
        if lastTimestamp == nil { return now - lastArrival > 12 ? .unavailable : .waiting }
        return now - lastArrival > 1.5 ? .interrupted : .waiting
    }
}

// ARKit supplies landscape sensor coordinates. The app is locked to portrait.
// Rotate the grid clockwise, just like the camera image, and scale both focal
// lengths and the principal point from camera pixels to depth pixels.
struct DepthGrid {
    let width: Int
    let height: Int
    let fx: Double
    let fy: Double
    let cx: Double
    let cy: Double
    let millimetres: [Int]

    init?(
        sensorWidth: Int, sensorHeight: Int,
        imageWidth: Double, imageHeight: Double,
        focalX: Double, focalY: Double, principalX: Double, principalY: Double,
        readMetres: (Int, Int) -> Float
    ) {
        guard (32...1024).contains(sensorWidth), (32...1024).contains(sensorHeight),
              [imageWidth, imageHeight, focalX, focalY, principalX, principalY].allSatisfy({ $0.isFinite && $0 > 0 }),
              principalX < imageWidth, principalY < imageHeight else { return nil }
        let sx = Double(sensorWidth) / imageWidth
        let sy = Double(sensorHeight) / imageHeight
        width = sensorHeight
        height = sensorWidth
        fx = focalY * sy
        fy = focalX * sx
        cx = Double(sensorHeight) - principalY * sy
        cy = principalX * sx

        var values = [Int](repeating: 0, count: sensorWidth * sensorHeight)
        for y in 0..<sensorHeight {
            for x in 0..<sensorWidth {
                let distance = readMetres(x, y)
                guard distance.isFinite, distance > 0, distance <= 6 else { continue }
                values[x * sensorHeight + sensorHeight - 1 - y] = Int((distance * 1000).rounded())
            }
        }
        millimetres = values
    }

    var payload: [String: Any] {
        ["width": width, "height": height, "fx": fx, "fy": fy,
         "cx": cx, "cy": cy, "millimetres": millimetres]
    }

    enum MealIssue: String {
        case tooNear = "Move back slightly so the whole plate is visible."
        case tooFar = "Move closer and keep the plate centred."
        case unclear = "Try brighter lighting and a matte, flat plate. Hold still and capture again."
    }

    // Check the middle of the frame, leaving background and table edges out.
    // The final coverage check uses the actual outline on the review screen.
    var mealIssue: MealIssue? {
        var near = 0, far = 0, usable = 0, total = 0
        for row in (height / 4)..<(height * 3 / 4) {
            for column in (width / 4)..<(width * 3 / 4) {
                total += 1
                switch millimetres[row * width + column] {
                case 0: continue
                case 1..<180: near += 1
                case 180...1200: usable += 1
                default: far += 1
                }
            }
        }
        if near > total / 2 { return .tooNear }
        if far > total / 2 { return .tooFar }
        return usable < total / 3 ? .unclear : nil
    }
}

enum ScanMode: String {
    case meal, full, torso, head, arm, thigh, calf

    var title: String {
        switch self {
        case .meal: return "Scan a meal"
        case .full: return "Full body"
        case .torso: return "Waist and hips"
        case .head: return "Head"
        case .arm: return "Upper arm"
        case .thigh: return "Thigh"
        case .calf: return "Calf"
        }
    }

    var faceInstruction: String {
        switch self {
        case .full, .torso: return "Face the camera. Hold your arms slightly away from your body."
        case .head: return "Face the camera. Keep your head level."
        case .arm: return "Face the camera. Leave a gap between your arm and your body."
        case .thigh, .calf: return "Face the camera. Keep your legs apart."
        case .meal: return ""
        }
    }

    var turnInstruction: String {
        switch self {
        case .full, .torso: return "Turn sideways. Reach both arms forward at shoulder height."
        case .head: return "Turn sideways and look straight ahead."
        case .arm: return "Turn sideways. Keep the same arm nearest the camera and clear of your torso."
        case .thigh, .calf: return "Turn sideways. Keep the same leg nearest the camera and step the other leg back."
        case .meal: return ""
        }
    }
}
