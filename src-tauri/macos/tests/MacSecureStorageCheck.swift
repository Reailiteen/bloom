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

    print("Mac Keychain storage round-trip passed for a 16 KB value.")
  }
}
