enum BloomFilterActivationPolicy {
  struct InstalledExtensionRecord: Equatable {
    let bundleShortVersion: String
    let bundleVersion: String
    let isEnabled: Bool
    let isAwaitingUserApproval: Bool
    let isUninstalling: Bool
  }

  static func shouldSubmitRequest(alreadyActive: Bool) -> Bool {
    !alreadyActive
  }

  static func hasActiveOrPendingExtension(_ records: [InstalledExtensionRecord]) -> Bool {
    records.contains { !$0.isUninstalling }
  }

  static func needsInstalledExtensionUpgrade(
    records: [InstalledExtensionRecord],
    bundledShortVersion: String,
    bundledVersion: String
  ) -> Bool {
    let active = records.filter { !$0.isUninstalling }
    guard !active.isEmpty, !bundledShortVersion.isEmpty, !bundledVersion.isEmpty else {
      return false
    }
    let hasMatchingEnabled = active.contains {
      $0.isEnabled
        && $0.bundleShortVersion == bundledShortVersion
        && $0.bundleVersion == bundledVersion
    }
    let hasPendingApproval = active.contains { !$0.isEnabled && $0.isAwaitingUserApproval }
    return !hasMatchingEnabled || hasPendingApproval
  }
}
