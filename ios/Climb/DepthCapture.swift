import ARKit
import CoreImage
import CoreVideo
import UIKit

enum DepthCapture {
    static func reading(from frame: ARFrame, smoothed: Bool) -> ARDepthData? {
        if smoothed, let data = frame.smoothedSceneDepth, data.confidenceMap != nil { return data }
        guard let data = frame.sceneDepth, data.confidenceMap != nil else { return nil }
        return data
    }

    static func grid(from frame: ARFrame, smoothed: Bool) -> DepthGrid? {
        guard let data = reading(from: frame, smoothed: smoothed),
              let confidence = data.confidenceMap else { return nil }
        let depth = data.depthMap
        let width = CVPixelBufferGetWidth(depth)
        let height = CVPixelBufferGetHeight(depth)
        guard CVPixelBufferGetPixelFormatType(depth) == kCVPixelFormatType_DepthFloat32,
              CVPixelBufferGetPixelFormatType(confidence) == kCVPixelFormatType_OneComponent8,
              CVPixelBufferGetWidth(confidence) == width, CVPixelBufferGetHeight(confidence) == height,
              CVPixelBufferLockBaseAddress(depth, .readOnly) == kCVReturnSuccess else { return nil }
        defer { CVPixelBufferUnlockBaseAddress(depth, .readOnly) }
        guard CVPixelBufferLockBaseAddress(confidence, .readOnly) == kCVReturnSuccess else { return nil }
        defer { CVPixelBufferUnlockBaseAddress(confidence, .readOnly) }
        guard let values = CVPixelBufferGetBaseAddress(depth),
              let grades = CVPixelBufferGetBaseAddress(confidence) else { return nil }
        let depthStride = CVPixelBufferGetBytesPerRow(depth)
        let confidenceStride = CVPixelBufferGetBytesPerRow(confidence)
        let k = frame.camera.intrinsics
        let size = frame.camera.imageResolution
        return DepthGrid(
            sensorWidth: width, sensorHeight: height,
            imageWidth: Double(size.width), imageHeight: Double(size.height),
            focalX: Double(k.columns.0.x), focalY: Double(k.columns.1.y),
            principalX: Double(k.columns.2.x), principalY: Double(k.columns.2.y)
        ) { x, y in
            let grade = grades.load(fromByteOffset: y * confidenceStride + x, as: UInt8.self)
            guard Int(grade) >= ARConfidenceLevel.medium.rawValue else { return 0 }
            return values.load(fromByteOffset: y * depthStride + x * MemoryLayout<Float>.stride, as: Float.self)
        }
    }

    // Only the meal workflow needs an RGB still. Body measurements use depth alone.
    static func mealImage(from frame: ARFrame) -> String? {
        let portrait = CIImage(cvPixelBuffer: frame.capturedImage).oriented(.right)
        let scale = min(1, 1024 / portrait.extent.height)
        let image = portrait.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
        let context = CIContext()
        guard let cg = context.createCGImage(image, from: image.extent),
              let jpeg = UIImage(cgImage: cg).jpegData(compressionQuality: 0.86) else { return nil }
        return "data:image/jpeg;base64," + jpeg.base64EncodedString()
    }
}
