#include "BrandAssets.h"

#include <BinaryData.h>

#include <juce_core/juce_core.h>
#include <juce_graphics/juce_graphics.h>

namespace kyro::brand
{
namespace
{
juce::Image buildBrandLogo()
{
    auto source = juce::ImageFileFormat::loadFrom (KyroSoulBrandData::kyrolll_logo_jpeg,
                                                   KyroSoulBrandData::kyrolll_logo_jpegSize);

    if (source.isNull())
    {
        DBG ("kyrolll brand logo failed to load");
        return {};
    }

    const auto width = source.getWidth();
    const auto height = source.getHeight();
    juce::Image::BitmapData pixels (source, juce::Image::BitmapData::readOnly);

    auto alphaAt = [&pixels] (int x, int y)
    {
        const auto colour = pixels.getPixelColour (x, y);
        const auto luminance = (colour.getFloatRed()
                                + colour.getFloatGreen()
                                + colour.getFloatBlue()) / 3.0f;
        const auto contrast = juce::jlimit (0.0f, 1.0f,
                                            (luminance - 0.10f) / (0.82f - 0.10f));
        return colour.getFloatAlpha() * contrast;
    };

    // Trim the black field to the ink, keeping a small clear margin so no
    // anti-aliased edge can ever be clipped when the logo is drawn.
    int minX = width;
    int minY = height;
    int maxX = -1;
    int maxY = -1;

    for (int y = 0; y < height; ++y)
    {
        for (int x = 0; x < width; ++x)
        {
            if (alphaAt (x, y) > 0.01f)
            {
                minX = juce::jmin (minX, x);
                minY = juce::jmin (minY, y);
                maxX = juce::jmax (maxX, x);
                maxY = juce::jmax (maxY, y);
            }
        }
    }

    if (maxX < minX || maxY < minY)
        return {};

    constexpr int padding = 2;
    minX = juce::jmax (0, minX - padding);
    minY = juce::jmax (0, minY - padding);
    maxX = juce::jmin (width - 1, maxX + padding);
    maxY = juce::jmin (height - 1, maxY + padding);

    juce::Image logo (juce::Image::ARGB, maxX - minX + 1, maxY - minY + 1, true);
    juce::Image::BitmapData destination (logo, juce::Image::BitmapData::writeOnly);

    for (int y = minY; y <= maxY; ++y)
    {
        for (int x = minX; x <= maxX; ++x)
        {
            const auto alpha = alphaAt (x, y);

            if (alpha > 0.002f)
                destination.setPixelColour (x - minX, y - minY,
                                            juce::Colours::white.withAlpha (alpha));
        }
    }

    return logo;
}
} // namespace

const juce::Image& flowerMark()
{
    static const juce::Image image = []
    {
        auto loaded = juce::ImageFileFormat::loadFrom (KyroSoulBrandData::flower_mark_png,
                                                       KyroSoulBrandData::flower_mark_pngSize);

        if (loaded.isNull())
            DBG ("kyrolll flower emblem failed to load");

        return loaded;
    }();

    return image;
}

const juce::Image& brandLogo()
{
    static const juce::Image image = buildBrandLogo();
    return image;
}
} // namespace kyro::brand
