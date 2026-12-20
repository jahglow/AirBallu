import AVFoundation
import CoreGraphics
import Foundation
import ImageIO

struct Failure: Error, CustomStringConvertible {
    let description: String
    init(_ message: String) { description = message }
}

struct Report: Decodable {
    struct Frame: Decodable { let file: String; let ms: Int64 }
    struct Still: Decodable { let ms: Int64 }
    let display: [String]
    let transitions: [Frame]
    let frames: [Still]?
    let durationMs: Int64?
}

func pixelBuffer(_ url: URL, _ pool: CVPixelBufferPool, _ w: Int, _ h: Int) throws -> CVPixelBuffer {
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
          let image = CGImageSourceCreateImageAtIndex(source, 0, nil),
          image.width == w, image.height == h else {
        throw Failure("Expected \(w)×\(h) JPEG: \(url.lastPathComponent)")
    }
    var result: CVPixelBuffer?
    guard CVPixelBufferPoolCreatePixelBuffer(nil, pool, &result) == kCVReturnSuccess,
          let buffer = result, CVPixelBufferLockBaseAddress(buffer, []) == kCVReturnSuccess else {
        throw Failure("Cannot allocate video frame")
    }
    defer { CVPixelBufferUnlockBaseAddress(buffer, []) }
    guard let context = CGContext(data: CVPixelBufferGetBaseAddress(buffer), width: w, height: h,
        bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(buffer),
        space: CGColorSpace(name: CGColorSpace.sRGB)!,
        bitmapInfo: CGBitmapInfo.byteOrder32Little.rawValue | CGImageAlphaInfo.noneSkipFirst.rawValue) else {
        throw Failure("Cannot create drawing context")
    }
    context.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
    return buffer
}

func verify(_ url: URL, _ times: [CMTime], _ end: CMTime, _ w: Int, _ h: Int) async throws {
    let asset = AVURLAsset(url: url, options: [AVURLAssetPreferPreciseDurationAndTimingKey: true])
    let tracks = try await asset.load(.tracks)
    guard tracks.count == 1, let track = tracks.first, track.mediaType == .video,
          try await track.load(.naturalSize) == CGSize(width: w, height: h),
          let format = try await track.load(.formatDescriptions).first,
          CMFormatDescriptionGetMediaSubType(format) == kCMVideoCodecType_H264 else {
        throw Failure("Expected one H.264 video track without audio")
    }
    let duration = try await asset.load(.duration)
    guard duration == end else { throw Failure("Unexpected duration \(duration.seconds) s, expected \(end.seconds) s") }
    let reader = try AVAssetReader(asset: asset)
    let output = AVAssetReaderTrackOutput(track: track, outputSettings: nil)
    reader.add(output)
    guard reader.startReading() else { throw reader.error ?? Failure("Cannot read video track") }
    var index = 0
    while let sample = output.copyNextSampleBuffer() {
        if CMSampleBufferGetTotalSampleSize(sample) == 0 { continue }
        let pts = CMSampleBufferGetOutputPresentationTimeStamp(sample)
        guard index < times.count, pts == times[index] else {
            throw Failure("Unexpected timestamp at frame \(index): \(pts.seconds) s")
        }
        let next = index + 1 == times.count ? end : times[index + 1]
        guard CMSampleBufferGetOutputDuration(sample) == next - pts else {
            throw Failure("Unexpected duration at frame \(index)")
        }
        index += 1
    }
    guard reader.status == .completed, index == times.count else {
        throw reader.error ?? Failure("Read \(index) of \(times.count) frames")
    }
}

func record() async throws {
    let args = CommandLine.arguments
    guard args.count == 3 else { throw Failure("Usage: watch-gt-record <report folder> <output.mp4>") }
    let folder = URL(fileURLWithPath: args[1], isDirectory: true)
    let target = URL(fileURLWithPath: args[2])
    let fm = FileManager.default
    guard !fm.fileExists(atPath: target.path) else { throw Failure("Output already exists: \(target.path)") }
    let report = try JSONDecoder().decode(Report.self, from: Data(contentsOf: folder.appendingPathComponent("report.json")))
    let frames = report.transitions
    guard report.display.count == 2, let w = Int(report.display[0]), let h = Int(report.display[1]),
          w > 0, h > 0, w % 2 == 0, h % 2 == 0,
          let last = frames.last else { throw Failure("Missing frames or invalid display dimensions") }
    var times: [CMTime] = []
    var tied = 0
    for frame in frames {
        guard frame.ms >= 0, frame.ms < 86_400_000, frame.file == URL(fileURLWithPath: frame.file).lastPathComponent,
              !frame.file.isEmpty, frame.file != ".." else { throw Failure("Invalid frame: \(frame.file)") }
        var us = frame.ms * 1000
        if let prior = times.last, prior.value >= us {
            guard prior.value / 1000 == frame.ms, prior.value % 1000 < 999 else {
                throw Failure("Non-monotonic timestamps at \(frame.file)")
            }
            us = prior.value + 1
            tied += 1
        }
        times.append(CMTime(value: us, timescale: 1_000_000))
    }
    let gap = frames.count > 1 ? max(1, last.ms - frames[frames.count-2].ms) : 1
    let finalStill = report.frames?.last?.ms ?? 0
    let duration = report.durationMs ?? (finalStill > last.ms ? finalStill : last.ms + gap)
    guard duration >= last.ms else { throw Failure("durationMs ends before last frame") }
    let end = CMTime(value: max(last.ms + 1, duration), timescale: 1000)
    let temp = target.deletingLastPathComponent().appendingPathComponent(".\(UUID().uuidString).mp4")
    defer { if fm.fileExists(atPath: temp.path) { try? fm.removeItem(at: temp) } }
    let writer = try AVAssetWriter(outputURL: temp, fileType: .mp4)
    writer.movieTimeScale = 1_000_000
    let settings: [String: Any] = [
        AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: w, AVVideoHeightKey: h,
        AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: 4_000_000,
            AVVideoAllowFrameReorderingKey: false, AVVideoMaxKeyFrameIntervalKey: 60]
    ]
    let input = AVAssetWriterInput(mediaType: .video, outputSettings: settings)
    input.mediaTimeScale = 1_000_000
    let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
        kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
        kCVPixelBufferWidthKey as String: w, kCVPixelBufferHeightKey as String: h,
        kCVPixelBufferCGImageCompatibilityKey as String: true,
        kCVPixelBufferCGBitmapContextCompatibilityKey as String: true
    ])
    guard writer.canAdd(input) else { throw Failure("H.264 is unavailable") }
    writer.add(input)
    guard writer.startWriting() else { throw writer.error ?? Failure("Cannot start writing") }
    writer.startSession(atSourceTime: .zero)
    guard let pool = adaptor.pixelBufferPool else { throw writer.error ?? Failure("No pixel buffer pool") }
    let motion = folder.appendingPathComponent("motion")
    for (index, frame) in frames.enumerated() {
        let deadline = Date().addingTimeInterval(30)
        while !input.isReadyForMoreMediaData {
            guard writer.status == .writing, Date() < deadline else {
                throw writer.error ?? Failure("Encoder stalled at \(frame.file)")
            }
            try await Task.sleep(nanoseconds: 1_000_000)
        }
        try autoreleasepool {
            let imageBuffer = try pixelBuffer(motion.appendingPathComponent(frame.file), pool, w, h)
            let next = index + 1 == times.count ? end : times[index + 1]
            var timing = CMSampleTimingInfo(duration: next - times[index], presentationTimeStamp: times[index], decodeTimeStamp: .invalid)
            var format: CMVideoFormatDescription?
            var sample: CMSampleBuffer?
            guard CMVideoFormatDescriptionCreateForImageBuffer(allocator: nil, imageBuffer: imageBuffer, formatDescriptionOut: &format) == noErr,
                  let format = format,
                  CMSampleBufferCreateReadyWithImageBuffer(allocator: nil, imageBuffer: imageBuffer, formatDescription: format,
                      sampleTiming: &timing, sampleBufferOut: &sample) == noErr,
                  let sample = sample, input.append(sample) else {
                throw writer.error ?? Failure("Cannot encode \(frame.file)")
            }
        }
    }
    writer.endSession(atSourceTime: end)
    input.markAsFinished()
    await writer.finishWriting()
    guard writer.status == .completed else { throw writer.error ?? Failure("Encoding failed") }
    try await verify(temp, times, end, w, h)
    try fm.moveItem(at: temp, to: target)
    print("H.264 \(w)×\(h), no audio, \(times.count) frames verified, \(tied) same-ms ties, duration \(end.seconds) s")
}

do { try await record() }
catch {
    FileHandle.standardError.write(Data("watch-gt-record: \(error)\n".utf8))
    exit(1)
}
