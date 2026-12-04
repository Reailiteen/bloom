@main struct BloomFilterActivationPolicyCheck {
  static func main() {
    precondition(BloomFilterActivationPolicy.shouldSubmitRequest(alreadyActive: false))
    precondition(!BloomFilterActivationPolicy.shouldSubmitRequest(alreadyActive: true))

    let v125 = BloomFilterActivationPolicy.InstalledExtensionRecord(
      bundleShortVersion: "1.1.25", bundleVersion: "1.1.25",
      isEnabled: true, isAwaitingUserApproval: false, isUninstalling: false)
    let v123 = BloomFilterActivationPolicy.InstalledExtensionRecord(
      bundleShortVersion: "1.1.23", bundleVersion: "1.1.23",
      isEnabled: true, isAwaitingUserApproval: false, isUninstalling: false)
    let v125Disabled = BloomFilterActivationPolicy.InstalledExtensionRecord(
      bundleShortVersion: "1.1.25", bundleVersion: "1.1.25",
      isEnabled: false, isAwaitingUserApproval: false, isUninstalling: false)
    let v125Pending = BloomFilterActivationPolicy.InstalledExtensionRecord(
      bundleShortVersion: "1.1.25", bundleVersion: "1.1.25",
      isEnabled: false, isAwaitingUserApproval: true, isUninstalling: false)
    let uninstalling = BloomFilterActivationPolicy.InstalledExtensionRecord(
      bundleShortVersion: "1.1.23", bundleVersion: "1.1.23",
      isEnabled: false, isAwaitingUserApproval: false, isUninstalling: true)

    precondition(!BloomFilterActivationPolicy.hasActiveOrPendingExtension([]))
    precondition(!BloomFilterActivationPolicy.hasActiveOrPendingExtension([uninstalling]))
    precondition(BloomFilterActivationPolicy.hasActiveOrPendingExtension([v123]))

    precondition(!BloomFilterActivationPolicy.needsInstalledExtensionUpgrade(records: [], bundledShortVersion: "1.1.25", bundledVersion: "1.1.25"))
    precondition(!BloomFilterActivationPolicy.needsInstalledExtensionUpgrade(records: [uninstalling], bundledShortVersion: "1.1.25", bundledVersion: "1.1.25"))
    precondition(!BloomFilterActivationPolicy.needsInstalledExtensionUpgrade(records: [v125], bundledShortVersion: "1.1.25", bundledVersion: "1.1.25"))
    precondition(BloomFilterActivationPolicy.needsInstalledExtensionUpgrade(records: [v123], bundledShortVersion: "1.1.25", bundledVersion: "1.1.25"))
    precondition(BloomFilterActivationPolicy.needsInstalledExtensionUpgrade(records: [v125Disabled], bundledShortVersion: "1.1.25", bundledVersion: "1.1.25"))
    precondition(BloomFilterActivationPolicy.needsInstalledExtensionUpgrade(records: [v125Pending], bundledShortVersion: "1.1.25", bundledVersion: "1.1.25"))

    print("macOS extension activation request policy checks passed")
  }
}
