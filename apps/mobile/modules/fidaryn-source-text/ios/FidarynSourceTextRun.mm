#import "FidarynSourceTextRun.h"
#import <React/RCTFabricComponentsPlugins.h>
#import "FidarynSourceTextRunComponentDescriptor.h"
#import <react/renderer/components/FidarynSourceTextSpec/Props.h>
#import <react/renderer/components/FidarynSourceTextSpec/RCTComponentViewHelpers.h>

using namespace facebook::react;

@interface FidarynSourceTextRun () <RCTT3SourceTextRunViewProtocol>

@end

@implementation FidarynSourceTextRun {
  NSString *_text;
}

+ (ComponentDescriptorProvider)componentDescriptorProvider {
  return concreteComponentDescriptorProvider<
      FidarynSourceTextRunComponentDescriptor>();
}

- (instancetype)initWithFrame:(CGRect)frame {
  if (self = [super initWithFrame:frame]) {
    static const auto defaultProps =
        std::make_shared<const FidarynSourceTextRunProps>();
    _props = defaultProps;
  }
  return self;
}

- (void)updateProps:(Props::Shared const &)props
           oldProps:(Props::Shared const &)oldProps {
  const auto &oldViewProps =
      *std::static_pointer_cast<FidarynSourceTextRunProps const>(_props);
  const auto &newViewProps =
      *std::static_pointer_cast<FidarynSourceTextRunProps const>(props);

  if (newViewProps.text != oldViewProps.text) {
    NSString *text = [NSString stringWithUTF8String:newViewProps.text.c_str()];
    _text = text;
  }

  [super updateProps:props oldProps:oldProps];
}

+ (BOOL)shouldBeRecycled {
  return NO;
}

Class<RCTComponentViewProtocol> FidarynSourceTextRunCls(void) {
  return FidarynSourceTextRun.class;
}

@end
