import DeviceActivity
import FamilyControls
import Foundation
import ManagedSettings
import SafariServices

private enum BloomBreakEngine {
  static let enabledKey = "bloom_break_enabled"
  static let durationKey = "bloom_break_duration_minutes"
  static let endKey = "bloom_break_end"
  static let childProfileKey = "bloom_is_child_profile"
  static let openFocusKey = "bloom_shield_open_focus_requested_at"
  static let activityName = DeviceActivityName("bloom.break.expiry")

  private struct UsageSnapshot: Decodable {
    let closed: Bool
    let expiry: Date
  }

  private struct ScheduledRoutineSnapshot: Decodable {
    let id: String
    let enabled: Bool
    let startMinute: Int
    let endMinute: Int
    let days: [Int]

    func isActive(now: Date = Date()) -> Bool {
      guard enabled else { return false }
      let calendar = Calendar.current
      let day = calendar.component(.weekday, from: now) - 1
      let minute = calendar.component(.hour, from: now) * 60 + calendar.component(.minute, from: now)
      if startMinute < endMinute {
        return days.contains(day) && minute >= startMinute && minute < endMinute
      }
      return (days.contains(day) && minute >= startMinute)
        || (days.contains((day + 6) % 7) && minute < endMinute)
    }
  }

  static func appGroupId() -> String? {
    Bundle.main.object(forInfoDictionaryKey: "BloomAppGroup") as? String
  }

  static func appGroupDefaults() -> UserDefaults? {
    guard let group = appGroupId(),
          FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) != nil else {
      return nil
    }
    return UserDefaults(suiteName: group)
  }

  static func hostAppBundleId() -> String? {
    guard let bundleId = Bundle.main.bundleIdentifier else { return nil }
    let suffixes = [
      ".DeviceActivityMonitorExtension",
      ".ShieldActionExtension",
      ".ShieldConfigurationExtension",
      ".SafariContentBlocker",
    ]
    for suffix in suffixes where bundleId.hasSuffix(suffix) {
      return String(bundleId.dropLast(suffix.count))
    }
    return bundleId
  }

  static func clampMinutes(_ value: Int) -> Int {
    min(15, max(1, value))
  }

  static func submenuMinutes(configured: Int) -> [Int] {
    let c = clampMinutes(configured)
    if c == 1 || c == 5 || c == 15 { return [1, 5, 15] }
    if c < 5 { return [1, c, 10] }
    return [1, 5, c]
  }

  static func isBreakEnabled(_ defaults: UserDefaults?) -> Bool {
    guard let defaults else { return false }
    if defaults.object(forKey: enabledKey) == nil { return true }
    return defaults.bool(forKey: enabledKey)
  }

  static func configuredMinutes(defaults: UserDefaults?) -> Int {
    guard let defaults else { return 5 }
    let stored = defaults.integer(forKey: durationKey)
    return stored > 0 ? clampMinutes(stored) : 5
  }

  static func isChildProfile(_ defaults: UserDefaults?) -> Bool {
    defaults?.bool(forKey: childProfileKey) == true
  }

  static func breakRemainingSeconds(defaults: UserDefaults?, now: Date = Date()) -> TimeInterval {
    guard let end = defaults?.object(forKey: endKey) as? Date else { return 0 }
    return max(0, end.timeIntervalSince(now))
  }

  static func isBreakActive(defaults: UserDefaults?, now: Date = Date()) -> Bool {
    breakRemainingSeconds(defaults: defaults, now: now) > 0
  }

  static func canOfferBreak(defaults: UserDefaults?, now: Date = Date()) -> Bool {
    guard let defaults else { return false }
    return !isChildProfile(defaults) && isBreakEnabled(defaults) && !isBreakActive(defaults: defaults, now: now)
  }

  static func recordOpenFocusRequest(now: Date = Date()) {
    guard let defaults = appGroupDefaults() else { return }
    defaults.set(now.timeIntervalSince1970, forKey: openFocusKey)
    defaults.synchronize()
  }

  static func consumeOpenFocusRequest(now: Date = Date()) -> Bool {
    guard let defaults = appGroupDefaults() else { return false }
    let requestedAt = defaults.double(forKey: openFocusKey)
    defaults.removeObject(forKey: openFocusKey)
    guard requestedAt > 0 else { return false }
    return now.timeIntervalSince1970 - requestedAt <= 30
  }

  static func startBreak(minutes: Int, appBundleId: String?) throws {
    guard let defaults = appGroupDefaults() else {
      throw NSError(domain: "BloomBreakEngine", code: 1, userInfo: [NSLocalizedDescriptionKey: "App Group unavailable."])
    }
    guard !isChildProfile(defaults), isBreakEnabled(defaults) else {
      throw NSError(domain: "BloomBreakEngine", code: 2, userInfo: [NSLocalizedDescriptionKey: "Quick breaks are disabled."])
    }
    let clamped = clampMinutes(minutes)
    let end = Date(timeIntervalSince1970: floor(Date().addingTimeInterval(Double(clamped * 60)).timeIntervalSince1970))
    let calendar = Calendar.current
    let components: Set<Calendar.Component> = [.calendar, .timeZone, .year, .month, .day, .hour, .minute, .second]
    let schedule = DeviceActivitySchedule(
      intervalStart: calendar.dateComponents(components, from: end),
      intervalEnd: calendar.dateComponents(components, from: end.addingTimeInterval(16 * 60)),
      repeats: false
    )

    defaults.set(end, forKey: endKey)
    defaults.set(clamped, forKey: durationKey)
    defaults.synchronize()

    do {
      try DeviceActivityCenter().startMonitoring(activityName, during: schedule)
      suspendPersonalRestrictions(defaults: defaults, appBundleId: appBundleId)
    } catch {
      defaults.removeObject(forKey: endKey)
      defaults.synchronize()
      DeviceActivityCenter().stopMonitoring([activityName])
      throw error
    }
  }

  static func endBreak(force: Bool, appBundleId: String?, now: Date = Date()) {
    guard let defaults = appGroupDefaults(),
          let end = defaults.object(forKey: endKey) as? Date else { return }
    if !force {
      guard end <= now.addingTimeInterval(1) else { return }
    }
    defaults.removeObject(forKey: endKey)
    defaults.synchronize()
    DeviceActivityCenter().stopMonitoring([activityName])
    restorePersonalRestrictions(defaults: defaults, appBundleId: appBundleId, now: now)
  }

  static func suspendPersonalRestrictions(defaults: UserDefaults, appBundleId: String?) {
    clearShields(store: ManagedSettingsStore())
    clearShields(store: ManagedSettingsStore(named: ManagedSettingsStore.Name("bloom.manual.focus")))
    if let schedAccount = defaults.string(forKey: "bloom_scheduled_focus_account"),
       let data = defaults.data(forKey: "bloom_scheduled_focus_routines:" + schedAccount),
       let routines = try? JSONDecoder().decode([ScheduledRoutineSnapshot].self, from: data) {
      for routine in routines {
        clearShields(store: ManagedSettingsStore(named: ManagedSettingsStore.Name("bloom.sched." + schedAccount + "." + routine.id)))
      }
    }
    syncManagedWebsiteFilter(defaults: defaults, now: Date())
    reloadSafariBlocker(appBundleId: appBundleId)
  }

  static func restorePersonalRestrictions(defaults: UserDefaults, appBundleId: String?, now: Date = Date()) {
    let countdownActive = (defaults.object(forKey: "bloom_countdown_end") as? Date).map { $0 > now } ?? false
    let usageActive = hasOpenUsageSession(now: now)
    let accessActive = countdownActive || usageActive

    if !accessActive {
      if defaults.bool(forKey: "bloom_blocking_active"),
         let data = defaults.data(forKey: "bloom_family_activity_selection"),
         let selection = try? JSONDecoder().decode(FamilyActivitySelection.self, from: data) {
        applyShields(selection, store: ManagedSettingsStore())
      }
      if defaults.bool(forKey: "bloom_safari_focus_suspended") {
        defaults.set(false, forKey: "bloom_safari_focus_suspended")
      }
    }

    if let manualAccount = defaults.string(forKey: "bloom_manual_active_account"),
       let data = defaults.data(forKey: "bloom_manual_selection:" + manualAccount),
       let selection = try? JSONDecoder().decode(FamilyActivitySelection.self, from: data) {
      applyShields(selection, store: ManagedSettingsStore(named: ManagedSettingsStore.Name("bloom.manual.focus")))
    }

    if let schedAccount = defaults.string(forKey: "bloom_scheduled_focus_account"),
       let data = defaults.data(forKey: "bloom_scheduled_focus_routines:" + schedAccount),
       let routines = try? JSONDecoder().decode([ScheduledRoutineSnapshot].self, from: data) {
      for routine in routines where routine.isActive(now: now) {
        let key = "bloom_scheduled_focus_selection:" + schedAccount + ":" + routine.id
        if let selData = defaults.data(forKey: key),
           let selection = try? JSONDecoder().decode(FamilyActivitySelection.self, from: selData) {
          applyShields(selection, store: ManagedSettingsStore(named: ManagedSettingsStore.Name("bloom.sched." + schedAccount + "." + routine.id)))
        }
      }
    }

    syncManagedWebsiteFilter(defaults: defaults, now: now)
    reloadSafariBlocker(appBundleId: appBundleId)
  }

  static func syncManagedWebsiteFilter(defaults: UserDefaults, now: Date = Date()) {
    let always = (defaults.stringArray(forKey: "bloom_safari_always_domains") ?? []).map(filterRootDomain)
    let focusActive = defaults.bool(forKey: "bloom_safari_focus_active")
      && !defaults.bool(forKey: "bloom_safari_focus_suspended")
      && !isBreakActive(defaults: defaults, now: now)
    let focus = focusActive ? (defaults.stringArray(forKey: "bloom_safari_focus_domains") ?? []).map(filterRootDomain) : []

    var seen = Set<String>()
    var ordered: [String] = []
    for domain in always where seen.insert(domain).inserted {
      ordered.append(domain)
    }
    for domain in focus where seen.insert(domain).inserted {
      ordered.append(domain)
    }

    let capped = Array(ordered.prefix(50))
    let store = ManagedSettingsStore(named: ManagedSettingsStore.Name("bloom.always.website.rules"))
    if capped.isEmpty {
      store.webContent.blockedByFilter = nil
    } else {
      store.webContent.blockedByFilter = .auto(Set(capped.map { WebDomain(domain: $0) }))
    }
  }

  private static func hasOpenUsageSession(now: Date) -> Bool {
    guard let group = appGroupId(),
          let dir = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) else { return false }
    let url = dir.appendingPathComponent("bloom-usage.json")
    guard let data = try? Data(contentsOf: url),
          let usage = try? JSONDecoder().decode(UsageSnapshot.self, from: data) else { return false }
    return !usage.closed && usage.expiry > now
  }

  private static func applyShields(_ selection: FamilyActivitySelection, store: ManagedSettingsStore) {
    store.shield.applications = selection.applicationTokens.isEmpty ? nil : selection.applicationTokens
    store.shield.applicationCategories = selection.categoryTokens.isEmpty ? nil : .specific(selection.categoryTokens)
    store.shield.webDomains = selection.webDomainTokens.isEmpty ? nil : selection.webDomainTokens
    store.shield.webDomainCategories = selection.categoryTokens.isEmpty ? nil : .specific(selection.categoryTokens)
  }

  private static func clearShields(store: ManagedSettingsStore) {
    store.shield.applications = nil
    store.shield.applicationCategories = nil
    store.shield.webDomains = nil
    store.shield.webDomainCategories = nil
  }

  private static func reloadSafariBlocker(appBundleId: String?) {
    guard let appBundleId else { return }
    SFContentBlockerManager.reloadContentBlocker(withIdentifier: appBundleId + ".SafariContentBlocker") { _ in }
  }

  private static func filterRootDomain(_ domain: String) -> String {
    let lower = domain.lowercased()
    if lower.hasPrefix("www.") {
      let stripped = String(lower.dropFirst(4))
      if stripped.split(separator: ".", omittingEmptySubsequences: false).count >= 2 {
        return stripped
      }
    }
    return lower
  }
}
