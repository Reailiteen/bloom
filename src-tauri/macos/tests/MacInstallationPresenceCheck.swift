import Foundation

@main struct MacInstallationPresenceCheck {
  static func main() {
    let allowed = ["/Applications/Bloom.app", "/Users/test/Applications/Renamed Bloom.app"]
    let ignored = ["/Users/test/.Trash/Bloom.app", "/Volumes/Installer/Applications/Bloom.app",
      "/Applications/.Trash/Bloom.app", "/Applications/Bloom.app/Contents/MacOS/BloomAppMonitor"]
    for path in allowed {
      precondition(MacInstallationPresence.isApplicationsPath(URL(fileURLWithPath: path)))
    }
    for path in ignored {
      precondition(!MacInstallationPresence.isApplicationsPath(URL(fileURLWithPath: path)))
    }
    precondition(MacInstallationPresence.validLease(boot: 1, deadline: 5_010, currentBoot: 1, now: 10))
    precondition(!MacInstallationPresence.validLease(boot: 1, deadline: 5_010, currentBoot: 2, now: 10))
    precondition(!MacInstallationPresence.validLease(boot: 1, deadline: 5_011, currentBoot: 1, now: 10))
    precondition(!MacInstallationPresence.validLease(boot: 1, deadline: 5_010, currentBoot: 1, now: 5_010))
    precondition(!MacInstallationPresence.validLease(boot: 1, deadline: .infinity, currentBoot: 1, now: 10))
    print("macOS installation presence checks passed")
  }
}
