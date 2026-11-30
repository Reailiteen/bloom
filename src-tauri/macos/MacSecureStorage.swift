import Foundation
import Security

enum MacSecureStorage {
  private static let service = "app.bloom.exercise"

  enum StorageError: LocalizedError {
    case operation(OSStatus)
    case invalidData

    var errorDescription: String? {
      switch self {
      case .operation(let status): return "Could not access Bloom’s secure session storage (Keychain status \(status))."
      case .invalidData: return "Bloom’s secure session data is invalid."
      }
    }
  }

  private static func query(for key: String) -> [String: Any] {
    [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
      kSecAttrAccount as String: key,
    ]
  }

  static func get(_ key: String) throws -> String? {
    var lookup = query(for: key)
    lookup[kSecReturnData as String] = true
    lookup[kSecMatchLimit as String] = kSecMatchLimitOne

    var result: CFTypeRef?
    let status = SecItemCopyMatching(lookup as CFDictionary, &result)
    if status == errSecItemNotFound { return nil }
    guard status == errSecSuccess, let data = result as? Data else {
      throw StorageError.operation(status)
    }
    guard let value = String(data: data, encoding: .utf8) else {
      throw StorageError.invalidData
    }
    return value
  }

  static func set(_ key: String, value: String) throws {
    let itemQuery = query(for: key)
    let attributes = [kSecValueData as String: Data(value.utf8)] as CFDictionary
    let updateStatus = SecItemUpdate(itemQuery as CFDictionary, attributes)
    if updateStatus == errSecSuccess { return }
    guard updateStatus == errSecItemNotFound else {
      throw StorageError.operation(updateStatus)
    }

    var newItem = itemQuery
    newItem[kSecValueData as String] = Data(value.utf8)
    let addStatus = SecItemAdd(newItem as CFDictionary, nil)
    if addStatus == errSecSuccess { return }
    if addStatus == errSecDuplicateItem {
      let retryStatus = SecItemUpdate(itemQuery as CFDictionary, attributes)
      guard retryStatus == errSecSuccess else { throw StorageError.operation(retryStatus) }
      return
    }
    throw StorageError.operation(addStatus)
  }

  static func delete(_ key: String) throws {
    let status = SecItemDelete(query(for: key) as CFDictionary)
    guard status == errSecSuccess || status == errSecItemNotFound else {
      throw StorageError.operation(status)
    }
  }
}
