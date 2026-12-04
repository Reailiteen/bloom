import Foundation

@main struct MacLocalDataCleanerCheck {
  static func main() throws {
    let tempRoot = FileManager.default.temporaryDirectory
      .appendingPathComponent("bloom-cleaner-test-\(UUID().uuidString.lowercased())", isDirectory: true)
    defer { try? FileManager.default.removeItem(at: tempRoot) }

    let home = tempRoot.appendingPathComponent("home", isDirectory: true)
    let container = tempRoot.appendingPathComponent("group-container", isDirectory: true)
    let bundleId = "com.bloom.test.\(UUID().uuidString.lowercased())"
    let groupId = "group.com.bloom.test.\(UUID().uuidString.lowercased())"

    let library = home.appendingPathComponent("Library", isDirectory: true)
    let bloomSupport = library.appendingPathComponent("Application Support/Bloom", isDirectory: true)
    let bundleSupport = library.appendingPathComponent("Application Support/\(bundleId)", isDirectory: true)
    let otherSupport = library.appendingPathComponent("Application Support/UnrelatedApp", isDirectory: true)
    let webkitDir = library.appendingPathComponent("WebKit/\(bundleId)", isDirectory: true)
    let cachesDir = library.appendingPathComponent("Caches/\(bundleId)", isDirectory: true)
    let prefsDir = library.appendingPathComponent("Preferences", isDirectory: true)
    let prefsPlist = prefsDir.appendingPathComponent("\(bundleId).plist")

    for dir in [bloomSupport, bundleSupport, otherSupport, webkitDir, cachesDir, prefsDir, container] {
      try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    }

    try Data("watcher".utf8).write(to: bloomSupport.appendingPathComponent("BloomTrashWatcher"))
    try Data("data".utf8).write(to: bundleSupport.appendingPathComponent("state.db"))
    try Data("keep".utf8).write(to: otherSupport.appendingPathComponent("keep.txt"))
    try Data("wk".utf8).write(to: webkitDir.appendingPathComponent("cache"))
    try Data("c".utf8).write(to: cachesDir.appendingPathComponent("entry"))
    try Data("p".utf8).write(to: prefsPlist)
    try Data("{}".utf8).write(to: container.appendingPathComponent("bloom-usage.json"))
    try Data().write(to: container.appendingPathComponent("bloom-usage.lock"))

    let bundleDefaults = UserDefaults(suiteName: bundleId)!
    bundleDefaults.set("value", forKey: "testKey")
    let groupDefaults = UserDefaults(suiteName: groupId)!
    groupDefaults.set(true, forKey: "websiteBlockingEnabled")
    defer {
      MacLocalDataCleaner.clearPreferencesDomain(bundleId)
      MacLocalDataCleaner.clearPreferencesDomain(groupId)
    }

    // 1. preservingBloomAppSupport: true keeps Application Support/Bloom while removing everything else
    MacLocalDataCleaner.purgeUserData(
      homeDirectory: home,
      bundleIdentifier: bundleId,
      appGroupIdentifier: groupId,
      appGroupContainerURL: container,
      preservingBloomAppSupport: true
    )

    precondition(FileManager.default.fileExists(atPath: bloomSupport.path))
    precondition(!FileManager.default.fileExists(atPath: bundleSupport.path))
    precondition(!FileManager.default.fileExists(atPath: webkitDir.path))
    precondition(!FileManager.default.fileExists(atPath: cachesDir.path))
    precondition(!FileManager.default.fileExists(atPath: prefsPlist.path))
    precondition(!FileManager.default.fileExists(atPath: container.path))
    precondition(FileManager.default.fileExists(atPath: otherSupport.appendingPathComponent("keep.txt").path))
    precondition(UserDefaults(suiteName: bundleId)?.string(forKey: "testKey") == nil)
    precondition(UserDefaults(suiteName: groupId)?.object(forKey: "websiteBlockingEnabled") == nil)

    // 2. preservingBloomAppSupport: false removes Application Support/Bloom too
    MacLocalDataCleaner.purgeUserData(
      homeDirectory: home,
      bundleIdentifier: bundleId,
      appGroupIdentifier: groupId,
      appGroupContainerURL: container,
      preservingBloomAppSupport: false
    )
    precondition(!FileManager.default.fileExists(atPath: bloomSupport.path))
    precondition(FileManager.default.fileExists(atPath: otherSupport.appendingPathComponent("keep.txt").path))

    print("macOS local data cleaner checks passed")
  }
}
