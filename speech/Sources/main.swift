import AVFoundation
import CoreGraphics
import FluidAudio
import Foundation

// Turns recordings into text for the plugin: quick-capture-speech <folder holding the models>
//
// It reads one JSON request per line and answers each with one line. It never uses the network, and
// stops when its input closes, so it can't outlive Obsidian.

struct Request: Decodable {
    let id: Int
    /// A 16 kHz mono WAV file to turn into text.
    var audio: String?
    /// Unusual words to listen for, such as names from note titles.
    var hints: [String]?
    /// Asks whether Option, Command, Control or Shift is held down.
    var keys: Bool?
}

struct Answer: Encodable {
    var id: Int?
    var ready: Bool?
    var text: String?
    var held: Bool?
    var error: String?
}

func send(_ answer: Answer) {
    guard var line = try? JSONEncoder().encode(answer) else { return }
    line.append(0x0A)
    FileHandle.standardOutput.write(line)
}

actor Speech {
    private let models: URL
    private let recogniser = UnifiedAsrManager()
    private var hints: [String] = []

    init(models: URL) {
        self.models = models
    }

    func load() async throws {
        try await recogniser.loadModels(from: models.appendingPathComponent("parakeet-unified-en-0.6b-coreml"))
    }

    func transcribe(_ path: String, hints: [String]) async throws -> String {
        if hints != self.hints, !hints.isEmpty {
            let folder = models.appendingPathComponent("parakeet-ctc-110m-coreml")
            let tokenizer = try await CtcTokenizer.load(from: folder)
            let terms = hints.map { CustomVocabularyTerm(text: $0, ctcTokenIds: tokenizer.encode($0)) }
            try await recogniser.configureVocabularyBoosting(
                vocabulary: CustomVocabularyContext(terms: terms),
                ctcModels: try await CtcModels.loadDirect(from: folder))
            self.hints = hints
        }
        let file = try AVAudioFile(forReading: URL(fileURLWithPath: path))
        guard file.length > 0,
            let buffer = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: AVAudioFrameCount(file.length))
        else { return "" }
        try file.read(into: buffer)
        let samples = UnsafeBufferPointer(start: buffer.floatChannelData![0], count: Int(buffer.frameLength))
        return try await recogniser.transcribe(Array(samples))
    }
}

guard CommandLine.arguments.count == 2 else {
    FileHandle.standardError.write(Data("Usage: quick-capture-speech <models folder>\n".utf8))
    exit(2)
}
// Writing to a closed pipe should end the program quietly, not crash it.
signal(SIGPIPE, SIG_DFL)

let speech = Speech(models: URL(fileURLWithPath: CommandLine.arguments[1]))
let (recordings, queue) = AsyncStream.makeStream(of: Request.self)

Thread.detachNewThread {
    while let line = readLine() {
        guard let request = try? JSONDecoder().decode(Request.self, from: Data(line.utf8)) else { continue }
        if request.keys == true {
            // Answered straight away, even while the model is loading.
            // Left and right Command, Shift, Option and Control.
            let held = [55, 54, 56, 60, 58, 61, 59, 62].contains { CGEventSource.keyState(.hidSystemState, key: $0) }
            send(Answer(id: request.id, held: held))
        } else {
            queue.yield(request)
        }
    }
    exit(0)
}

do {
    try await speech.load()
    send(Answer(ready: true))
} catch {
    send(Answer(error: "The speech model couldn't be loaded. \(error.localizedDescription)"))
    exit(1)
}
for await request in recordings {
    guard let audio = request.audio else { continue }
    do {
        send(Answer(id: request.id, text: try await speech.transcribe(audio, hints: request.hints ?? [])))
    } catch {
        send(Answer(id: request.id, error: error.localizedDescription))
    }
}
