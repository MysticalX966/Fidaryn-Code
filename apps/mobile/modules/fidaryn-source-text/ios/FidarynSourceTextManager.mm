#import <React/RCTUIManager.h>
#import <React/RCTViewManager.h>

@interface FidarynSourceTextManager : RCTViewManager
@end

@implementation FidarynSourceTextManager

RCT_EXPORT_MODULE(FidarynSourceText)

- (UIView *)view {
  return [[UIView alloc] init];
}

@end

@interface FidarynSourceTextRunManager : RCTViewManager
@end

@implementation FidarynSourceTextRunManager

RCT_EXPORT_MODULE(FidarynSourceTextRun)

- (UIView *)view {
  return nil;
}

@end
