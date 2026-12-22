#include "FlowerEmblem.h"

#include <algorithm>

namespace kyro
{
//==============================================================================
FlowerEmblem::FlowerEmblem()
    : mark (brand::flowerMark())
{
    setOpaque (false);
    setInterceptsMouseClicks (false, false);

    buildPlate();
}

void FlowerEmblem::buildPlate()
{
    if (mark.isNull())
        return;

    // Keep the emblem at its native resolution: the cached plate has exactly
    // the source's pixel dimensions, so no resampling happens before the
    // panel draw and the mark stays sharp at every UI scale.
    const auto width = mark.getWidth();
    const auto height = mark.getHeight();

    plate = juce::Image (juce::Image::ARGB, width, height, true);

    juce::Image::BitmapData source (mark, juce::Image::BitmapData::readOnly);
    juce::Image::BitmapData destination (plate, juce::Image::BitmapData::writeOnly);

    for (int y = 0; y < height; ++y)
    {
        for (int x = 0; x < width; ++x)
        {
            const auto colour = source.getPixelColour (x, y);
            const auto sourceAlpha = colour.getFloatAlpha();

            if (sourceAlpha <= 0.001f)
                continue;

            // The supplied flower carries its line work and petal shading in
            // the grey RGB values (its alpha is nearly solid inside the
            // silhouette). Luminance -> alpha with a crisp contrast curve
            // keeps the black gaps, outlines and "<<" centre while printing
            // the petals in pure white on the black panel.
            const auto luminance = (colour.getFloatRed()
                                    + colour.getFloatGreen()
                                    + colour.getFloatBlue()) / 3.0f;
            const auto contrast = juce::jlimit (0.0f, 1.0f, (luminance - 0.22f) / (0.80f - 0.22f));
            const auto alpha = sourceAlpha * contrast;

            if (alpha <= 0.002f)
                continue;

            destination.setPixelColour (x, y, theme::white.withAlpha (alpha));
        }
    }
}

void FlowerEmblem::paint (juce::Graphics& graphics)
{
    const auto bounds = getLocalBounds().toFloat().reduced (1.0f);

    if (bounds.getWidth() < 8.0f || bounds.getHeight() < 8.0f)
        return;

    // A technical mount: one hairline square and its registration ticks.
    graphics.setColour (theme::hairline);
    graphics.drawRect (bounds, 1.0f);
    theme::paintCornerTicks (graphics, bounds.reduced (4.0f), 5.0f,
                             theme::white.withAlpha (0.40f));

    if (plate.isNull())
        return;

    const auto markArea = bounds.reduced (bounds.getWidth() * 0.16f);

    graphics.setImageResamplingQuality (juce::Graphics::highResamplingQuality);
    graphics.drawImage (plate, markArea);
}
} // namespace kyro
