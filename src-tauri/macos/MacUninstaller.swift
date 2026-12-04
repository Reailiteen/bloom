import AppKit
import Foundation

@MainActor enum MacUninstaller {
  enum Outcome: String {
    case trashed
    case cleanedHeadless
    case cancelled
    case cleanupPending
  }

  enum UninstallError: LocalizedError {
    case invalidBundle
    case hostsServiceUnavailable
    case hostsUncertain
    case hostsUnsafe
    case needsApproval
    case storageCleanupFailed

    var errorDescription: String? {
      switch self {
      case .invalidBundle:
        return "Move Bloom into Applications before uninstalling it."
      case .hostsServiceUnavailable:
        return "Bloom could not contact its approved hosts service. Check Background Items in System Settings."
      case .hostsUncertain:
        return "Bloom could not confirm hosts cleanup. Check Website fallback and recovery before retrying."
      case .hostsUnsafe:
        return "Bloom could not safely inspect /private/etc/hosts."
      case .needsApproval:
        return "Approve Bloom’s extension removal in macOS, then choose Uninstall Bloom again."
      case .storageCleanupFailed:
        return "Bloom could not clear all protected session items."
      }
    }
  }

  static func runInteractiveUninstall() async throws -> Outcome {
    let app = Bundle.main.bundleURL.standardizedFileURL
    guard Bundle.main.bundleIdentifier == MacInstallationPresence.bundleID,
          MacInstallationPresence.isApplicationsPath(app) else {
      throw UninstallError.invalidBundle
    }

    let alert = NSAlert()
    alert.messageText = "Uninstall Bloom from this Mac?"
    alert.informativeText = "This removes Bloom’s network filter, background services, browser bridges, saved credentials, and local data, then moves Bloom to Trash."
    alert.addButton(withTitle: "Uninstall Bloom")
    alert.addButton(withTitle: "Cancel")
    guard alert.runModal() == .alertFirstButtonReturn else {
      return .cancelled
    }

    MacTrashWatcherInstaller.uninstallWatcher(keepSupportDirectory: true, bootoutLaunchAgent: true)

    let broker = BloomPolicyBrokerController.shared
    let group = BloomAppGroup.identifier.flatMap(UserDefaults.init(suiteName:))
    let hasManagedRules = !(group?.stringArray(forKey: "managedDomains") ?? []).isEmpty
      || !(group?.stringArray(forKey: "managedApps") ?? []).isEmpty

    let hostsURL = URL(fileURLWithPath: "/private/etc/hosts")
    let hostsFile = try FileHandle(forReadingFrom: hostsURL)
    defer { try? hostsFile.close() }
    let hosts = try hostsFile.read(upToCount: 1_048_577) ?? Data()
    guard hosts.count <= 1_048_576 else { throw UninstallError.hostsUnsafe }

    var needsHostsCleanup = group?.bool(forKey: "hostsFallbackExpected") == true
      || String(decoding: hosts, as: UTF8.self).localizedCaseInsensitiveContains("# BEGIN BLOOM MANAGED")
      || FileManager.default.fileExists(atPath: "/private/etc/.bloom-hosts")

    if broker.status() == "active" {
      guard try await broker.ensureRegistered() == "active" else { throw UninstallError.hostsServiceUnavailable }
      let status = await withCheckedContinuation { continuation in
        MacPolicyBrokerClient.shared.hostsCleanupNeeded { continuation.resume(returning: $0) }
      }
      guard status == "clear" || status == "needed" else { throw UninstallError.hostsUncertain }
      needsHostsCleanup = needsHostsCleanup || status == "needed"
    }

    if needsHostsCleanup {
      guard try await broker.ensureRegistered() == "active" else { throw UninstallError.hostsServiceUnavailable }
      let grant = try MacHostsAdminGrant.request()
      let authorization = try grant.externalForm()
      let result = await withCheckedContinuation { continuation in
        MacPolicyBrokerClient.shared.purgeHostsForUninstall(authorization: authorization) { continuation.resume(returning: $0) }
      }
      withExtendedLifetime(grant) {}
      guard result == "cleaned" else { throw UninstallError.hostsUncertain }
    } else if hasManagedRules {
      _ = try MacHostsAdminGrant.request()
    }

    let filter = BloomFilterController.shared
    try await filter.removeConfigurationForUninstall()

    if await filter.hasInstalledExtension() {
      let result = try await filter.deactivateForUninstall()
      guard result != .needsApproval else { throw UninstallError.needsApproval }
    }

    try MacBrowserBridgeInstaller.removeOwnedRegistrations()
    try await BloomAppController.shared.unregisterMonitorForUninstall()
    try await broker.unregisterForUninstall()
    try MacSecureStorage.deleteAll()

    let profileEnforced = MacBrowserPolicyProfile.hasAnyEnforcedPolicy(
      extensionIds: MacBrowserBridgeInstaller.allowedExtensionIds(includeDev: false)
    )
    MacLocalDataCleaner.purgeUserData(preservingBloomAppSupport: false)

    try FileManager.default.trashItem(at: app, resultingItemURL: nil)

    if profileEnforced {
      promptBrowserProfileRemoval()
    }
    return .trashed
  }

  static func runHeadlessTrashCleanup() async -> Outcome {
    let broker = BloomPolicyBrokerController.shared
    let group = BloomAppGroup.identifier.flatMap(UserDefaults.init(suiteName:))
    let hostsData = try? Data(contentsOf: URL(fileURLWithPath: "/private/etc/hosts"))
    let hostsText = hostsData.map { String(decoding: $0, as: UTF8.self) } ?? ""
    let needsHostsCleanup = group?.bool(forKey: "hostsFallbackExpected") == true
      || hostsText.localizedCaseInsensitiveContains("# BEGIN BLOOM MANAGED")
      || FileManager.default.fileExists(atPath: "/private/etc/.bloom-hosts")

    if needsHostsCleanup {
      guard broker.status() == "active",
            let grant = try? MacHostsAdminGrant.request(),
            let authorization = try? grant.externalForm() else {
        return .cleanupPending
      }
      let result = await withCheckedContinuation { continuation in
        MacPolicyBrokerClient.shared.purgeHostsForUninstall(authorization: authorization) { continuation.resume(returning: $0) }
      }
      withExtendedLifetime(grant) {}
      guard result == "cleaned" else { return .cleanupPending }
    }

    let filter = BloomFilterController.shared
    do {
      try await filter.removeConfigurationForUninstall()
      if await filter.hasInstalledExtension() {
        guard try await filter.deactivateForUninstall() == .active else { return .cleanupPending }
      }
      try MacBrowserBridgeInstaller.removeOwnedRegistrations()
      try await BloomAppController.shared.unregisterMonitorForUninstall()
      try await broker.unregisterForUninstall()
      try MacSecureStorage.deleteAll()
    } catch {
      return .cleanupPending
    }

    let profileEnforced = MacBrowserPolicyProfile.hasAnyEnforcedPolicy(
      extensionIds: MacBrowserBridgeInstaller.allowedExtensionIds(includeDev: false)
    )
    MacLocalDataCleaner.purgeUserData(preservingBloomAppSupport: true)

    if profileEnforced {
      promptBrowserProfileRemoval()
    }
    return .cleanedHeadless
  }

  private static func promptBrowserProfileRemoval() {
    if let url = URL(string: "x-apple.systempreferences:com.apple.Profiles-Settings.extension") {
      _ = NSWorkspace.shared.open(url)
    }
    let alert = NSAlert()
    alert.messageText = "Remove Bloom Browser Profile"
    alert.informativeText = "Bloom’s optional Device Management browser profile is still installed. Remove “Bloom All-Profile Browser Protection” in System Settings → Device Management / Profiles."
    alert.addButton(withTitle: "OK")
    alert.runModal()
  }
}
