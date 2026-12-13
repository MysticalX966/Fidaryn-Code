#pragma once

#include <react/renderer/components/FidarynSourceTextSpec/EventEmitters.h>
#include <react/renderer/components/FidarynSourceTextSpec/Props.h>
#include <react/renderer/components/FidarynSourceTextSpec/States.h>
#include <react/renderer/components/view/ConcreteViewShadowNode.h>

namespace facebook::react {
extern const char FidarynSourceTextRunComponentName[];

using FidarynSourceTextRunShadowNode =
    ConcreteViewShadowNode<FidarynSourceTextRunComponentName, FidarynSourceTextRunProps,
                           FidarynSourceTextRunEventEmitter, FidarynSourceTextRunState>;
} // namespace facebook::react
