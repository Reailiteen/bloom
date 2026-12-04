import CoreFoundation
import Darwin
import Foundation

enum MacLocalDataCleaner {
  static func clearPreferencesDomain(_ domain: String) {
    guard !domain.isEmpty else { return }
    if let keys = CFPreferencesCopyKeyList(domain as CFString, kCFPreferencesCurrentUser, kCFPreferencesAnyHost) {
      CFPreferencesSetMultiple(nil, keys, domain as CFString, kCFPreferencesCurrentUser, kCFPreferencesAnyHost)
    }
    _ = CFPreferencesSynchronize(domain as CFString, kCFPreferencesCurrentUser, kCFPreferencesAnyHost)
  }

  static func removeOwnedItemIfSafe(_ url: URL, allowedParent: URL) {
    var linkInfo = stat()
    guard lstat(url.path, &linkInfo) == 0 else { return }

    let resolvedAllowed = allowedParent.resolvingSymlinksInPath().standardizedFileURL.path
    let resolvedParent = url.deletingLastPathComponent().resolvingSymlinksInPath().standardizedFileURL.path
    guard resolvedParent == resolvedAllowed || resolvedParent.hasPrefix(resolvedAllowed + "/") else {
      return
    }

    if (linkInfo.st_mode & mode_t(S_IFMT)) == mode_t(S_IFLNK) {
      _ = unlink(url.path)
      return
    }

    try? FileManager.default.removeItem(at: url)
  }

  static func purgeUserData(
    homeDirectory: URL = FileManager.default.homeDirectoryForCurrentUser,
    bundleIdentifier: String = MacInstallationPresence.bundleID,
    appGroupIdentifier: String? = BloomAppGroup.identifier,
    appGroupContainerURL: URL? = nil,
    preservingBloomAppSupport: Bool = false
  ) {
    if let group = appGroupIdentifier, !group.isEmpty {
      clearPreferencesDomain(group)
    }

    let container = appGroupContainerURL ?? appGroupIdentifier.flatMap {
      FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: $0)
    }
    if let container {
      if let children = try? FileManager.default.contentsOfDirectory(
        at: container,
        includingPropertiesForKeys: nil,
        options: []
      ) {
        for child in children {
          removeOwnedItemIfSafe(child, allowedParent: container)
        }
      }
      try? FileManager.default.removeItem(at: container)
    }

    clearPreferencesDomain(bundleIdentifier)

    let library = homeDirectory.appendingPathComponent("Library", isDirectory: true)
    let targets: [(URL, URL)] = [
      (library.appendingPathComponent("Preferences/\(bundleIdentifier).plist"), library.appendingPathComponent("Preferences", isDirectory: true)),
      (library.appendingPathComponent("Application Support/\(bundleIdentifier)", isDirectory: true), library.appendingPathComponent("Application Support", isDirectory: true)),
      (library.appendingPathComponent("Caches/\(bundleIdentifier)", isDirectory: true), library.appendingPathComponent("Caches", isDirectory: true)),
      (library.appendingPathComponent("HTTPStorages/\(bundleIdentifier)", isDirectory: true), library.appendingPathComponent("HTTPStorages", isDirectory: true)),
      (library.appendingPathComponent("WebKit/\(bundleIdentifier)", isDirectory: true), library.appendingPathComponent("WebKit", isDirectory: true)),
      (library.appendingPathComponent("WebKit/Bloom", isDirectory: true), library.appendingPathComponent("WebKit", isDirectory: true)),
      (library.appendingPathComponent("Saved Application State/\(bundleIdentifier).savedState", isDirectory: true), library.appendingPathComponent("Saved Application State", isDirectory: true)),
    ]

    for (target, parent) in targets {
      removeOwnedItemIfSafe(target, allowedParent: parent)
    }

    if !preservingBloomAppSupport {
      let appSupport = library.appendingPathComponent("Application Support", isDirectory: true)
      removeOwnedItemIfSafe(appSupport.appendingPathComponent("Bloom", isDirectory: true), allowedParent: appSupport)
    }
  }
}
