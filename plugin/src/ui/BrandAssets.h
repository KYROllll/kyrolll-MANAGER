#pragma once

#include <juce_graphics/juce_graphics.h>

namespace kyro::brand
{
/**
    The official kyrolll flower emblem, compiled into the binary from
    `assets/brand/flower_mark.png` at its native 352 × 352 resolution. Loaded
    once and cached.
*/
const juce::Image& flowerMark();

/**
    The official kyrolll brand logo, compiled into the binary from
    `assets/brand/kyrolll_logo.jpeg` (the original 1888 × 541 artwork). The
    cached image is keyed to pure white on transparent, with the black field
    removed and the ink tightly cropped with a small clear margin. Loaded once
    and cached.
*/
const juce::Image& brandLogo();

// Must match the BinaryData symbols generated for the brand assets.
constexpr char kFlowerMarkSymbol[] = "flower_mark";
constexpr char kBrandLogoSymbol[] = "kyrolll_logo";
} // namespace kyro::brand
