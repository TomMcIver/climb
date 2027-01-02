// Run alongside DepthGrid.swift with Swift 5.9 or newer. No camera or iOS SDK required.
import Foundation

@main
struct DepthGridTests {
    static func main() {
        let grid = DepthGrid(
            sensorWidth: 64, sensorHeight: 48,
            imageWidth: 640, imageHeight: 480,
            focalX: 520, focalY: 510, principalX: 310, principalY: 230
        ) { x, y in
            if (x, y) == (0, 0) { return 0.321 }
            if (x, y) == (63, 47) { return 1.234 }
            if (x, y) == (10, 5) { return .nan }
            if x == 12 { return .infinity }
            return 0
        }
        guard let grid else { fatalError("Expected a portrait depth grid") }
        precondition(grid.width == 48 && grid.height == 64)
        precondition(grid.fx == 51 && grid.fy == 52 && grid.cx == 25 && grid.cy == 31)
        precondition(grid.millimetres[47] == 321)
        precondition(grid.millimetres[63 * 48] == 1234)
        precondition(grid.millimetres.filter { $0 > 0 }.count == 2)
        precondition(JSONSerialization.isValidJSONObject(grid.payload))
        var stream = DepthStream(started: 100)
        precondition(stream.poll(now: 111, timestamp: nil) == .waiting)
        precondition(stream.poll(now: 111.2, timestamp: 40) == .ready)
        precondition(stream.poll(now: 111.4, timestamp: 40) == .waiting)
        precondition(stream.poll(now: 112.2, timestamp: 41) == .ready)
        precondition(stream.poll(now: 112.4, timestamp: nil) == .waiting)
        precondition(stream.poll(now: 112.6, timestamp: 42) == .ready)
        precondition(stream.poll(now: 114.4, timestamp: 42) == .interrupted)
        var unavailable = DepthStream(started: 0)
        precondition(unavailable.poll(now: 12.1, timestamp: nil) == .unavailable)
        func plate(_ metres: Float) -> DepthGrid {
            DepthGrid(sensorWidth: 64, sensorHeight: 48, imageWidth: 640, imageHeight: 480,
                      focalX: 520, focalY: 510, principalX: 310, principalY: 230) { _, _ in metres }!
        }
        precondition(grid.mealIssue == .unclear)
        precondition(plate(0.1).mealIssue == .tooNear)
        precondition(plate(1.4).mealIssue == .tooFar)
        precondition(plate(0.45).mealIssue == nil)
        print("Depth grid orientation, units, intrinsics, invalid readings, JSON and stream timing passed.")
    }
}
