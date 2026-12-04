import Darwin
import Foundation

enum MacTrashWatcherInstaller {
  static let agentLabel = "com.focusflow.focusFlowFlutter.trash-watcher"
  static let plistFileName = "\(agentLabel).plist"
  static let watcherBinaryName = "BloomTrashWatcher"
  static let uninstallerArchiveName = "BloomUninstaller.zip"
  static let targetFileName = "install-target.json"

  struct InstallTarget: Codable, Equatable {
    let appPath: String
    let bookmarkBase64: String?
    let teamIdentifier: String?
  }

  static func supportDirectory(homeDirectory: URL = FileManager.default.homeDirectoryForCurrentUser) -> URL {
    homeDirectory.appendingPathComponent("Library/Application Support/Bloom", isDirectory: true)
  }

  static func launchAgentsDirectory(homeDirectory: URL = FileManager.default.homeDirectoryForCurrentUser) -> URL {
    homeDirectory.appendingPathComponent("Library/LaunchAgents", isDirectory: true)
  }

  static func launchAgentPlistURL(homeDirectory: URL = FileManager.default.homeDirectoryForCurrentUser) -> URL {
    launchAgentsDirectory(homeDirectory: homeDirectory).appendingPathComponent(plistFileName, isDirectory: false)
  }

  static func targetFileURL(homeDirectory: URL = FileManager.default.homeDirectoryForCurrentUser) -> URL {
    supportDirectory(homeDirectory: homeDirectory).appendingPathComponent(targetFileName, isDirectory: false)
  }

  static func watcherExecutableURL(homeDirectory: URL = FileManager.default.homeDirectoryForCurrentUser) -> URL {
    supportDirectory(homeDirectory: homeDirectory).appendingPathComponent(watcherBinaryName, isDirectory: false)
  }

  static func uninstallerArchiveURL(homeDirectory: URL = FileManager.default.homeDirectoryForCurrentUser) -> URL {
    supportDirectory(homeDirectory: homeDirectory).appendingPathComponent(uninstallerArchiveName, isDirectory: false)
  }

  static func launchAgentPlistData(watcherExecutablePath: String, appPath: String) throws -> Data {
    let parentDir = URL(fileURLWithPath: appPath).deletingLastPathComponent().path
    let watchPaths = Array(Set([appPath, parentDir])).sorted()
    let plist: [String: Any] = [
      "Label": agentLabel,
      "ProgramArguments": [watcherExecutablePath],
      "RunAtLoad": true,
      "WatchPaths": watchPaths,
      "StartInterval": 30,
      "ProcessType": "Background",
      "KeepAlive": false,
    ]
    return try PropertyListSerialization.data(fromPropertyList: plist, format: .xml, options: 0)
  }

  static func shouldRemoveWatcherAfterUninstall(exitStatus: Int32) -> Bool {
    exitStatus == 0
  }

  static func isTargetInstalled(_ target: InstallTarget) -> Bool {
    var candidates: [URL] = [URL(fileURLWithPath: target.appPath)]
    if let base64 = target.bookmarkBase64, let data = Data(base64Encoded: base64) {
      var stale = false
      if let resolved = try? URL(
        resolvingBookmarkData: data,
        options: [.withoutUI, .withoutMounting],
        relativeTo: nil,
        bookmarkDataIsStale: &stale
      ) {
        candidates.append(resolved)
      }
    }
    for url in candidates {
      let standardized = url.standardizedFileURL
      guard MacInstallationPresence.isApplicationsPath(standardized) else { continue }
      if FileManager.default.fileExists(atPath: standardized.path) {
        return true
      }
    }
    return false
  }

  @discardableResult
  static func installOrUpdateFromMainBundle(
    bundle: Bundle = .main,
    homeDirectory: URL = FileManager.default.homeDirectoryForCurrentUser,
    loadLaunchAgent: Bool = true
  ) throws -> Bool {
    guard bundle.bundleIdentifier == MacInstallationPresence.bundleID,
          MacInstallationPresence.isApplicationsPath(bundle.bundleURL) else {
      return false
    }
    let bundledWatcher = bundle.bundleURL.appendingPathComponent("Contents/MacOS/\(watcherBinaryName)", isDirectory: false)
    let bundledArchive = bundle.bundleURL.appendingPathComponent("Contents/Resources/\(uninstallerArchiveName)", isDirectory: false)
    guard FileManager.default.isExecutableFile(atPath: bundledWatcher.path),
          FileManager.default.isReadableFile(atPath: bundledArchive.path) else {
      return false
    }

    let supportDir = supportDirectory(homeDirectory: homeDirectory)
    let agentsDir = launchAgentsDirectory(homeDirectory: homeDirectory)
    try FileManager.default.createDirectory(at: supportDir, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
    try FileManager.default.createDirectory(at: agentsDir, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o755])

    let destWatcher = watcherExecutableURL(homeDirectory: homeDirectory)
    let destArchive = uninstallerArchiveURL(homeDirectory: homeDirectory)
    try copyAtomic(from: bundledWatcher, to: destWatcher, permissions: 0o755)
    try copyAtomic(from: bundledArchive, to: destArchive, permissions: 0o644)

    let appURL = bundle.bundleURL.standardizedFileURL
    let bookmark = try? appURL.bookmarkData()
    let team = BloomAppGroup.identifier?.components(separatedBy: ".").first
    let target = InstallTarget(
      appPath: appURL.path,
      bookmarkBase64: bookmark?.base64EncodedString(),
      teamIdentifier: team
    )
    let targetData = try JSONEncoder().encode(target)
    try targetData.write(to: targetFileURL(homeDirectory: homeDirectory), options: .atomic)

    let plistURL = launchAgentPlistURL(homeDirectory: homeDirectory)
    let plistData = try launchAgentPlistData(watcherExecutablePath: destWatcher.path, appPath: appURL.path)
    try plistData.write(to: plistURL, options: .atomic)
    try? FileManager.default.setAttributes([.posixPermissions: 0o644], ofItemAtPath: plistURL.path)

    if loadLaunchAgent {
      let domain = "gui/\(getuid())"
      _ = runLaunchctl(["bootout", "\(domain)/\(agentLabel)"])
      _ = runLaunchctl(["bootstrap", domain, plistURL.path])
    }
    return true
  }

  static func uninstallWatcher(
    homeDirectory: URL = FileManager.default.homeDirectoryForCurrentUser,
    keepSupportDirectory: Bool = false,
    bootoutLaunchAgent: Bool = true
  ) {
    let plistURL = launchAgentPlistURL(homeDirectory: homeDirectory)
    try? FileManager.default.removeItem(at: plistURL)
    try? FileManager.default.removeItem(at: targetFileURL(homeDirectory: homeDirectory))
    if !keepSupportDirectory {
      try? FileManager.default.removeItem(at: watcherExecutableURL(homeDirectory: homeDirectory))
      try? FileManager.default.removeItem(at: uninstallerArchiveURL(homeDirectory: homeDirectory))
      try? FileManager.default.removeItem(at: supportDirectory(homeDirectory: homeDirectory))
    }
    if bootoutLaunchAgent {
      let domain = "gui/\(getuid())"
      _ = runLaunchctl(["bootout", "\(domain)/\(agentLabel)"])
    }
  }

  private static func copyAtomic(from source: URL, to destination: URL, permissions: Int) throws {
    let parent = destination.deletingLastPathComponent()
    let temp = parent.appendingPathComponent(".\(destination.lastPathComponent).\(UUID().uuidString.lowercased()).tmp")
    defer { try? FileManager.default.removeItem(at: temp) }
    try FileManager.default.copyItem(at: source, to: temp)
    try FileManager.default.setAttributes([.posixPermissions: permissions], ofItemAtPath: temp.path)
    _ = try FileManager.default.replaceItemAt(destination, withItemAt: temp)
  }

  @discardableResult
  private static func runLaunchctl(_ arguments: [String]) -> Int32 {
    let process = Process()
    process.executableURL = URL(fileURLWithPath: "/bin/launchctl")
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
