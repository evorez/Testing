#import <React/RCTBridgeModule.h>

/**
 * Exposes the Swift DeviceMemory module to React Native.
 *
 * The Swift class is annotated with @objc(DeviceMemory); this file bridges
 * it into the RCTBridgeModule registry.
 */
@interface RCT_EXTERN_MODULE (DeviceMemory, NSObject)

RCT_EXTERN_METHOD(getInfo
                  : (RCTPromiseResolveBlock)resolve rejecter
                  : (RCTPromiseRejectBlock)reject)

@end
