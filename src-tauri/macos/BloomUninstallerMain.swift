import AppKit
import Foundation

@main struct BloomUninstallerMain {
  @MainActor static func main() async {
    NSApplication.shared.setActivationPolicy(.accessory)
    let outcome = await MacUninstaller.runHeadlessTrashCleanup()
    exit(outcome == .cleanedHeadless ? 0 : 1)
  }
}
