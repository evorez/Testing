import Foundation
import UIKit
import React

/**
 * DeviceMemory — the iOS counterpart of the Android native module.
 *
 * Reports the real physical memory of the device so the JS layer can tell
 * the user which models will actually fit.
 *
 * iOS doesn't expose "available RAM" the way Android does: there's no API
 * for free memory, and `os_proc_available_memory()` only works on macOS.
 * What we can get is:
 *   - total physical memory (`ProcessInfo.physicalMemory`)
 *   - the device's memory footprint class, which Apple publishes as a
 *     coarse hardware tier
 *
 * "Expanded"/virtual RAM doesn't exist on iOS in the Android sense, so
 * there's no swap trap to warn about here.
 */
@objc(DeviceMemory)
class DeviceMemory: NSObject {

  @objc
  func getInfo(_ resolve: @escaping RCTPromiseResolveBlock,
               rejecter reject: @escaping RCTPromiseRejectBlock) {
    let info = ProcessInfo.processInfo

    let totalRamMb = Int(info.physicalMemory / (1024 * 1024))
    let totalRamGb = Double(info.physicalMemory) / (1024 * 1024 * 1024)

    // iOS gives an app roughly 50–70% of physical RAM before jetsam kills
    // it under memory pressure. 65% is the conservative, widely used figure.
    let usableRamMb = max(512, min(Int(totalRamGb * 0.65 * 1024), totalRamMb))

    let result: [String: Any] = [
      "totalRamMb": totalRamMb,
      "availableRamMb": usableRamMb,
      "lowMemory": 0,
      "cores": Int(info.activeProcessorCount),
      "soc": deviceModelIdentifier(),
      "apiLevel": "iOS " + UIDevice.current.systemVersion,
      "model": UIDevice.current.model,
      "isTablet": UIDevice.current.userInterfaceIdiom == .pad,
    ]

    resolve(result)
  }

  /// e.g. "iPhone16,2" — identifies the chipset generation.
  private func deviceModelIdentifier() -> String {
    var systemInfo = utsname()
    uname(&systemInfo)
    let mirror = Mirror(reflecting: systemInfo.machine)
    let identifier = mirror.children.reduce(into: "") { partial, element in
      guard let value = element.value as? Int8, value != 0 else { return }
      partial.append(Character(UnicodeScalar(UInt8(value))))
    }
    return identifier.isEmpty ? "unknown" : identifier
  }
}
