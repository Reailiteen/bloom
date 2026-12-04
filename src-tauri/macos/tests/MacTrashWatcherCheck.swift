import Foundation

@main struct MacTrashWatcherCheck {
  static func main() throws {
    let plistData = try MacTrashWatcherInstaller.launchAgentPlistData(
      watcherExecutablePath: "/Users/test/Library/Application Support/Bloom/BloomTrashWatcher",
      appPath: "/Applications/Bloom.app"
    )
    let plist = try PropertyListSerialization.propertyList(from: plistData, format: nil) as? [String: Any]
    precondition(plist?["Label"] as? String == MacTrashWatcherInstaller.agentLabel)
    precondition((plist?["ProgramArguments"] as? [String]) == ["/Users/test/Library/Application Support/Bloom/BloomTrashWatcher"])
    precondition(plist?["RunAtLoad"] as? Bool == true)
    precondition(plist?["StartInterval"] as? Int == 30)
    precondition(plist?["KeepAlive"] as? Bool == false)
    precondition((plist?["WatchPaths"] as? [String]) == ["/Applications", "/Applications/Bloom.app"])
    precondition(MacTrashWatcherInstaller.shouldRemoveWatcherAfterUninstall(exitStatus: 0))
    precondition(!MacTrashWatcherInstaller.shouldRemoveWatcherAfterUninstall(exitStatus: 1))

    let tempRoot = FileManager.default.temporaryDirectory
      .appendingPathComponent("bloom-watcher-test-\(UUID().uuidString.lowercased())", isDirectory: true)
    defer { try? FileManager.default.removeItem(at: tempRoot) }

    let missingTarget = MacTrashWatcherInstaller.InstallTarget(
      appPath: "/Applications/BloomNonExistent-\(UUID().uuidString.lowercased()).app",
      bookmarkBase64: nil,
      teamIdentifier: nil
    )
    precondition(!MacTrashWatcherInstaller.isTargetInstalled(missingTarget))

    let trashedTarget = MacTrashWatcherInstaller.InstallTarget(
      appPath: "/Users/test/.Trash/Bloom.app",
      bookmarkBase64: nil,
      teamIdentifier: nil
    )
    precondition(!MacTrashWatcherInstaller.isTargetInstalled(trashedTarget))

    // Verify bookmark + InstallTarget round-trip and .Trash rejection on real temp bundle
    let fakeApp = tempRoot.appendingPathComponent("FakeBloom.app", isDirectory: true)
    try FileManager.default.createDirectory(at: fakeApp, withIntermediateDirectories: true)
    let bookmark = try fakeApp.bookmarkData()
    let encodedTarget = MacTrashWatcherInstaller.InstallTarget(
      appPath: fakeApp.path,
      bookmarkBase64: bookmark.base64EncodedString(),
      teamIdentifier: "SSYR69RTPK"
    )
    let encoded = try JSONEncoder().encode(encodedTarget)
    let decoded = try JSONDecoder().decode(MacTrashWatcherInstaller.InstallTarget.self, from: encoded)
    precondition(decoded == encodedTarget)
    // Temp directory is outside /Applications and ~/Applications, so isTargetInstalled must return false
    precondition(!MacTrashWatcherInstaller.isTargetInstalled(decoded))

    print("macOS trash watcher checks passed")
  }
}
