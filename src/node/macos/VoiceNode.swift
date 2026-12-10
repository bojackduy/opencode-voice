import AVFoundation
import Foundation

struct Launch: Decodable {
    let runtime: String
    let entry: String
    let environment: [String: String]
}

do {
    let file = Bundle.main.bundleURL.deletingLastPathComponent().appendingPathComponent("launch.json")
    let launch = try JSONDecoder().decode(Launch.self, from: Data(contentsOf: file))
    guard launch.runtime.hasPrefix("/"), launch.entry.hasPrefix("/"),
          launch.entry.hasSuffix("/src/node/main.ts") else {
        FileHandle.standardError.write(Data("Invalid voice node launch file\n".utf8))
        exit(1)
    }

    if AVCaptureDevice.authorizationStatus(for: .audio) == .notDetermined {
        AVCaptureDevice.requestAccess(for: .audio) { _ in }
    }

    let node = Process()
    node.executableURL = URL(fileURLWithPath: launch.runtime)
    node.arguments = [launch.entry]
    node.environment = ProcessInfo.processInfo.environment.merging(launch.environment) { _, value in value }
    try node.run()
    node.waitUntilExit()
    exit(node.terminationStatus)
} catch {
    FileHandle.standardError.write(Data("Could not start OpenCode Voice Node: \(error.localizedDescription)\n".utf8))
    exit(1)
}
