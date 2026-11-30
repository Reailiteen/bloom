import DeviceActivity
import FamilyControls
import Foundation
import ManagedSettings
import SafariServices
import UserNotifications

final class BloomShieldActionExtension: ShieldActionDelegate {
  override func handle(
    action: ShieldAction,
    for application: ApplicationToken,
    completionHandler: @escaping (ShieldActionResponse) -> Void
  ) {
    handleShieldAction(action, completionHandler: completionHandler)
  }

  override func handle(
    action: ShieldAction,
    for category: ActivityCategoryToken,
    completionHandler: @escaping (ShieldActionResponse) -> Void
  ) {
    handleShieldAction(action, completionHandler: completionHandler)
  }

  override func handle(
    action: ShieldAction,
    for webDomain: WebDomainToken,
    completionHandler: @escaping (ShieldActionResponse) -> Void
  ) {
    handleShieldAction(action, completionHandler: completionHandler)
  }

  private func handleShieldAction(
    _ action: ShieldAction,
    completionHandler: @escaping (ShieldActionResponse) -> Void
  ) {
    let defaults = BloomBreakEngine.appGroupDefaults()
    let configured = BloomBreakEngine.configuredMinutes(defaults: defaults)
    let submenu = BloomBreakEngine.submenuMinutes(configured: configured)

    switch action {
    case .primaryButtonPressed:
      BloomBreakEngine.recordOpenFocusRequest()
      if #available(iOS 26.5, *) {
        completionHandler(.openParentalControlsApp)
        return
      }
      postOpenBloomNotificationIfAuthorized {
        completionHandler(.close)
      }

    case .secondaryButtonPressed:
      try? BloomBreakEngine.startBreak(minutes: configured, appBundleId: BloomBreakEngine.hostAppBundleId())
      completionHandler(.none)

    default:
      if #available(iOS 26.4, *) {
        switch action {
        case .firstSecondarySubmenuItemPressed:
          try? BloomBreakEngine.startBreak(minutes: submenu[0], appBundleId: BloomBreakEngine.hostAppBundleId())
          completionHandler(.none)
          return
        case .secondSecondarySubmenuItemPressed:
          try? BloomBreakEngine.startBreak(minutes: submenu[1], appBundleId: BloomBreakEngine.hostAppBundleId())
          completionHandler(.none)
          return
        case .thirdSecondarySubmenuItemPressed:
          try? BloomBreakEngine.startBreak(minutes: submenu[2], appBundleId: BloomBreakEngine.hostAppBundleId())
          completionHandler(.none)
          return
        default:
          break
        }
      }
      completionHandler(.close)
    }
  }

  private func postOpenBloomNotificationIfAuthorized(completion: @escaping () -> Void) {
    let center = UNUserNotificationCenter.current()
    center.getNotificationSettings { settings in
      guard settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional else {
        completion()
        return
      }
      let content = UNMutableNotificationContent()
      content.title = "Open Bloom"
      content.body = "Tap to open Focus settings in Bloom."
      let request = UNNotificationRequest(identifier: "bloom.shield.open-focus", content: content, trigger: nil)
      center.add(request) { _ in
        completion()
      }
    }
  }
}
