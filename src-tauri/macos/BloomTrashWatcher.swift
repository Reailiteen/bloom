import Darwin
import Foundation

@main struct BloomTrashWatcher {
  static func main() {
    let lockPath = "/tmp/com.focusflow.bloom-trash-watcher.\(getuid()).lock"
    let lockFD = open(lockPath, O_CREAT | O_RDWR | O_NOFOLLOW, 0o600)
    guard lockFD >= 0 else { exit(0) }
    defer { close(lockFD) }
    guard flock(lockFD, LOCK_EX | LOCK_NB) == 0 else { exit(0) }
    defer { flock(lockFD, LOCK_UN) }

    let home = FileManager.default.homeDirectoryForCurrentUser
    guard let target = readTarget(home: home) else {
      cleanupWatcherFilesAndBootout(home: home)
      exit(0)
    }

    if MacTrashWatcherInstaller.isTargetInstalled(target) {
      exit(0)
    }

    // Debounce Finder app replacement or upgrade operations.
    Thread.sleep(forTimeInterval: 1.5)
    let refreshedTarget = readTarget(home: home) ?? target
    if MacTrashWatcherInstaller.isTargetInstalled(refreshedTarget) {
      exit(0)
    }

    let archiveURL = MacTrashWatcherInstaller.uninstallerArchiveURL(homeDirectory: home)
    guard FileManager.default.isReadableFile(atPath: archiveURL.path) else {
      exit(0)
    }

    let tempExtractDir = FileManager.default.temporaryDirectory
      .appendingPathComponent("BloomCleanup-\(UUID().uuidString.lowercased())", isDirectory: true)
    defer { try? FileManager.default.removeItem(at: tempExtractDir) }

    var stagedAppURL: URL?
    defer {
      if let stagedAppURL {
        try? FileManager.default.removeItem(at: stagedAppURL)
      }
    }

    do {
      try FileManager.default.createDirectory(at: tempExtractDir, withIntermediateDirectories: true)
      guard runProcess("/usr/bin/ditto", arguments: ["-x", "-k", archiveURL.path, tempExtractDir.path]) == 0 else {
        exit(0)
      }
      let extractedApp = tempExtractDir.appendingPathComponent("BloomUninstaller.app", isDirectory: true)
      guard FileManager.default.fileExists(atPath: extractedApp.path) else {
        exit(0)
      }

      let applicationsURL = URL(fileURLWithPath: "/Applications", isDirectory: true)
      if FileManager.default.isWritableFile(atPath: applicationsURL.path) {
        let appCandidate = applicationsURL.appendingPathComponent(".BloomCleanup-\(UUID().uuidString.lowercased()).app", isDirectory: true)
        try FileManager.default.moveItem(at: extractedApp, to: appCandidate)
        stagedAppURL = appCandidate
      } else {
        stagedAppURL = extractedApp
      }

      if let appToRun = stagedAppURL {
        let executable = appToRun.appendingPathComponent("Contents/MacOS/BloomUninstaller", isDirectory: false)
        let status = runProcess(executable.path, arguments: [])
        guard MacTrashWatcherInstaller.shouldRemoveWatcherAfterUninstall(exitStatus: status) else {
          exit(0)
        }
      } else {
        exit(0)
      }
    } catch {
      exit(0)
    }

    cleanupWatcherFilesAndBootout(home: home)
    exit(0)
  }

  private static func readTarget(home: URL) -> MacTrashWatcherInstaller.InstallTarget? {
    let url = MacTrashWatcherInstaller.targetFileURL(homeDirectory: home)
    guard let data = try? Data(contentsOf: url) else { return nil }
    return try? JSONDecoder().decode(MacTrashWatcherInstaller.InstallTarget.self, from: data)
  }

  private static func cleanupWatcherFilesAndBootout(home: URL) {
    MacTrashWatcherInstaller.uninstallWatcher(homeDirectory: home, keepSupportDirectory: false, bootoutLaunchAgent: false)
    let process = Process()
    process.executableURL = URL(fileURLWithPath: "/bin/launchctl")
    process.arguments = ["bootout", "gui/\(getuid())/\(MacTrashWatcherInstaller.agentLabel)"]
    process.standardOutput = FileHandle.nullDevice
    process.standardError = FileHandle.nullDevice
    try? process.run()
  }

  @discardableResult
  private static func runProcess(_ path: String, arguments: [String]) -> Int32 {
    let process = Process()
    process.executableURL = URL(fileURLWithPath: path)
    process.arguments = arguments
    process.standardOutput = FileHandle.nullDevice
    process.standardError = FileHandle.nullDevice
    do {
      try process.run()
      process.waitUntilExit()
      return process.terminationStatus
    } catch {
      return -1
    }
  }
}
