import Foundation

@main
struct MacSecureStorageCheck {
  static func main() throws {
    let key = "bloom.secure-storage-test.\(UUID().uuidString.lowercased())"
    let value = String(repeating: "s", count: 16_384)
    defer { try? MacSecureStorage.delete(key) }

    try MacSecureStorage.set(key, value: value)
    guard try MacSecureStorage.get(key) == value else {
      fatalError("Keychain did not return the complete stored session value.")
    }

    try MacSecureStorage.delete(key)
    guard try MacSecureStorage.get(key) == nil else {
      fatalError("Keychain item remained after deletion.")
    }

    let testService = "app.bloom.exercise.test.\(UUID().uuidString.lowercased())"
    defer { try? MacSecureStorage.deleteAll(service: testService) }
    try MacSecureStorage.set("k1", value: "v1", service: testService)
    try MacSecureStorage.set("k2", value: "v2", service: testService)
    guard try MacSecureStorage.get("k1", service: testService) == "v1",
          try MacSecureStorage.get("k2", service: testService) == "v2" else {
      fatalError("Isolated Keychain service items were not stored.")
    }
    try MacSecureStorage.deleteAll(service: testService)
    guard try MacSecureStorage.get("k1", service: testService) == nil,
          try MacSecureStorage.get("k2", service: testService) == nil else {
      fatalError("Keychain items remained after deleteAll.")
    }

    print("Mac Keychain storage round-trip passed for a 16 KB value.")
  }
}
