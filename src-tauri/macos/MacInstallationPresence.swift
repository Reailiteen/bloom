import Foundation
import Security

/// Tracks the installation that launched this process, even when Finder renames
/// it. A different copy discovered by Launch Services cannot renew protection.
final class MacInstallationPresence {
  static let shared = MacInstallationPresence()
  static let bundleID = "com.focusflow.focusFlowFlutter"
  static let leaseMillis = 5_000.0

  private let original: URL?
  private let bookmark: Data?
  private let requirement: SecRequirement?

  init(executable: URL? = Bundle.main.executableURL, team: String? = nil) {
    var bundle = executable?.deletingLastPathComponent()
    while let candidate = bundle, candidate.pathExtension != "app" {
      let parent = candidate.deletingLastPathComponent()
      bundle = parent == candidate ? nil : parent
    }
    original = bundle?.standardizedFileURL
    bookmark = try? original?.bookmarkData()
    let signingTeam = team ?? SecTaskCreateFromSelf(kCFAllocatorDefault).flatMap { task -> String? in
      if let value = SecTaskCopyValueForEntitlement(task, "com.apple.developer.team-identifier" as CFString, nil) as? String {
        return value
      }
      let groups = SecTaskCopyValueForEntitlement(task, "com.apple.security.application-groups" as CFString, nil) as? [String]
      return groups?.first?.components(separatedBy: ".").first
    }
    var expected: SecRequirement?
    if let signingTeam, signingTeam.range(of: "^[A-Z0-9]{10}$", options: .regularExpression) != nil {
      SecRequirementCreateWithString(
        "identifier \"\(Self.bundleID)\" and anchor apple generic and certificate leaf[subject.OU] = \"\(signingTeam)\"" as CFString,
        [], &expected)
    }
    requirement = expected
  }

  static func isApplicationsPath(_ url: URL) -> Bool {
    let parts = url.standardizedFileURL.pathComponents
    guard url.pathExtension.lowercased() == "app", parts.count >= 3,
          !parts.contains(where: { [".trash", ".trashes"].contains($0.lowercased()) }) else { return false }
    return parts[1] == "Applications" ||
      (parts.count >= 5 && parts[1] == "Users" && parts[3] == "Applications")
  }

  private var candidates: [URL] {
    var stale = false
    let moved = bookmark.flatMap {
      try? URL(resolvingBookmarkData: $0, options: [.withoutUI, .withoutMounting],
        relativeTo: nil, bookmarkDataIsStale: &stale)
    }
    return [original, moved].compactMap { $0 }
  }

  var confirmedAbsent: Bool {
    guard let original, Self.isApplicationsPath(original) else { return false }
    return candidates.allSatisfy { url in
      if url.pathComponents.contains(where: { [".trash", ".trashes"].contains($0.lowercased()) }) { return true }
      do {
        _ = try FileManager.default.attributesOfItem(atPath: url.path)
        return false
      } catch let error as NSError {
        return error.domain == NSCocoaErrorDomain && error.code == NSFileNoSuchFileError
      }
    }
  }

  var installed: Bool {
    guard let requirement else { return false }
    for candidate in candidates {
      let path = candidate.resolvingSymlinksInPath()
      guard Self.isApplicationsPath(path) else { continue }
      var code: SecStaticCode?
      if SecStaticCodeCreateWithPath(path as CFURL, [], &code) == errSecSuccess, let code,
         SecStaticCodeCheckValidity(code, SecCSFlags(rawValue: kSecCSDoNotValidateResources), requirement) == errSecSuccess {
        return true
      }
    }
    return false
  }

  static func validLease(boot: Int64, deadline: Double, currentBoot: Int64?, now: Double) -> Bool {
    guard let currentBoot, currentBoot > 0, boot == currentBoot, now.isFinite, now >= 0, deadline.isFinite else { return false }
    return deadline > now && deadline - now <= leaseMillis
  }
}
