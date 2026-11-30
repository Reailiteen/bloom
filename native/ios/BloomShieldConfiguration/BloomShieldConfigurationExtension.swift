import DeviceActivity
import FamilyControls
import ManagedSettings
import ManagedSettingsUI
import SafariServices
import UIKit

final class BloomShieldConfigurationExtension: ShieldConfigurationDataSource {
  override func configuration(shielding application: Application) -> ShieldConfiguration {
    makeConfiguration(targetName: application.localizedDisplayName ?? "This app")
  }

  override func configuration(shielding application: Application, in category: ActivityCategory) -> ShieldConfiguration {
    makeConfiguration(targetName: application.localizedDisplayName ?? category.localizedDisplayName ?? "This app")
  }

  override func configuration(shielding webDomain: WebDomain) -> ShieldConfiguration {
    makeConfiguration(targetName: webDomain.domain ?? "This website")
  }

  override func configuration(shielding webDomain: WebDomain, in category: ActivityCategory) -> ShieldConfiguration {
    makeConfiguration(targetName: webDomain.domain ?? category.localizedDisplayName ?? "This website")
  }

  private func makeConfiguration(targetName: String) -> ShieldConfiguration {
    let defaults = BloomBreakEngine.appGroupDefaults()
    let isChild = BloomBreakEngine.isChildProfile(defaults)
    let canBreak = BloomBreakEngine.canOfferBreak(defaults: defaults)
    let configuredMinutes = BloomBreakEngine.configuredMinutes(defaults: defaults)

    let backdrop = UIColor(red: 16 / 255.0, green: 22 / 255.0, blue: 43 / 255.0, alpha: 0.92)
    let titleColor = UIColor(red: 244 / 255.0, green: 246 / 255.0, blue: 255 / 255.0, alpha: 1.0)
    let subtitleColor = UIColor(red: 192 / 255.0, green: 200 / 255.0, blue: 224 / 255.0, alpha: 1.0)
    let actionBlue = UIColor(red: 36 / 255.0, green: 123 / 255.0, blue: 255 / 255.0, alpha: 1.0)
    let softActionBlue = UIColor(red: 141 / 255.0, green: 179 / 255.0, blue: 255 / 255.0, alpha: 1.0)

    let subtitle: String
    if isChild {
      subtitle = "Protected by your family’s Bloom Focus rules. Open Bloom to view your progress."
    } else if canBreak {
      subtitle = "Protected by Bloom Focus. Return to Bloom to use earned screen time, or take a mindful break."
    } else {
      subtitle = "Protected by Bloom Focus. Stay with what matters, or open Bloom to manage your session."
    }

    let secondaryLabel: ShieldConfiguration.Label?
    if canBreak {
      let text = configuredMinutes == 1 ? "Take a 1-minute break" : "Take a \(configuredMinutes)-minute break"
      secondaryLabel = ShieldConfiguration.Label(text: text, color: softActionBlue)
    } else {
      secondaryLabel = nil
    }

    if #available(iOS 26.4, *), canBreak {
      let submenuItems = BloomBreakEngine.submenuMinutes(configured: configuredMinutes).map { minutes in
        minutes == 1 ? "1 minute break" : "\(minutes) minute break"
      }
      return ShieldConfiguration(
        backgroundBlurStyle: .systemMaterialDark,
        backgroundColor: backdrop,
        icon: makeShieldEmblem(size: 88),
        title: ShieldConfiguration.Label(text: "\(targetName) is paused", color: titleColor),
        subtitle: ShieldConfiguration.Label(text: subtitle, color: subtitleColor),
        primaryButtonLabel: ShieldConfiguration.Label(text: "Open Bloom", color: .white),
        primaryButtonBackgroundColor: actionBlue,
        secondaryButtonLabel: ShieldConfiguration.Label(text: "Take a break (\(configuredMinutes)m)", color: softActionBlue),
        secondaryButtonSubmenuItems: submenuItems
      )
    }

    return ShieldConfiguration(
      backgroundBlurStyle: .systemMaterialDark,
      backgroundColor: backdrop,
      icon: makeShieldEmblem(size: 88),
      title: ShieldConfiguration.Label(text: "\(targetName) is paused", color: titleColor),
      subtitle: ShieldConfiguration.Label(text: subtitle, color: subtitleColor),
      primaryButtonLabel: ShieldConfiguration.Label(text: "Open Bloom", color: .white),
      primaryButtonBackgroundColor: actionBlue,
      secondaryButtonLabel: secondaryLabel
    )
  }

  private func makeShieldEmblem(size: CGFloat) -> UIImage {
    let renderer = UIGraphicsImageRenderer(size: CGSize(width: size, height: size))
    if let logo = UIImage(named: "BloomMark", in: Bundle(for: Self.self), compatibleWith: nil) {
      return renderer.image { _ in
        logo.draw(in: CGRect(x: 0, y: 0, width: size, height: size))
      }.withRenderingMode(.alwaysOriginal)
    }
    return renderer.image { context in
      let rect = CGRect(x: 2, y: 2, width: size - 4, height: size - 4)
      let path = UIBezierPath(roundedRect: rect, cornerRadius: size * 0.28)
      UIColor(red: 24 / 255.0, green: 33 / 255.0, blue: 58 / 255.0, alpha: 1.0).setFill()
      path.fill()
      UIColor(red: 52 / 255.0, green: 65 / 255.0, blue: 95 / 255.0, alpha: 1.0).setStroke()
      path.lineWidth = 2
      path.stroke()

      let config = UIImage.SymbolConfiguration(pointSize: size * 0.44, weight: .semibold)
      if let symbol = UIImage(systemName: "shield.lefthalf.filled", withConfiguration: config)?
        .withTintColor(UIColor(red: 36 / 255.0, green: 123 / 255.0, blue: 255 / 255.0, alpha: 1.0), renderingMode: .alwaysOriginal) {
        let symbolSize = symbol.size
        let drawOrigin = CGPoint(
          x: (size - symbolSize.width) / 2,
          y: (size - symbolSize.height) / 2
        )
        symbol.draw(at: drawOrigin)
      }
      _ = context
    }
  }
}
