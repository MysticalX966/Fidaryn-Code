#pragma once

#include "HybridFidarynHighlightsSpec.hpp"

namespace margelo::nitro::fidarynhighlights {

class HybridFidarynHighlights : public HybridFidarynHighlightsSpec {
public:
  HybridFidarynHighlights() : HybridObject(TAG) {}

  std::optional<std::shared_ptr<ArrayBuffer>> tokenize(SourceText source,
                                                       double language) override;
};

} // namespace margelo::nitro::fidarynhighlights
