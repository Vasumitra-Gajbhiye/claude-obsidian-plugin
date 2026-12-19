// swift-tools-version: 6.2
import PackageDescription

let package = Package(
    name: "quick-capture-speech",
    platforms: [.macOS(.v14)],
    dependencies: [
        // No traits: only speech to text is needed, not its text to speech or speaker detection.
        .package(url: "https://github.com/FluidInference/FluidAudio.git", exact: "0.18.7", traits: [])
    ],
    targets: [
        .executableTarget(
            name: "quick-capture-speech",
            dependencies: [.product(name: "FluidAudio", package: "FluidAudio")],
            path: "Sources"
        )
    ]
)
