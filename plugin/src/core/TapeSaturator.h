#pragma once

#include "SoulTypes.h"

#include <cmath>

namespace kyro::soul
{
//==============================================================================
/**
    Tape-style asymmetric saturation with first-order antiderivative
    antialiasing (ADAA1).

    The shaper is

        g(x) = tanh(x) + asymmetry * x^2

    whose antiderivative is available in closed form, so ADAA1 can average the
    curve across the sample interval exactly. That keeps the added harmonics
    from folding back as digital grit without any oversampling latency, which
    is what a zero-latency insert needs. The x^2 term is what gives the stage
    its even-order tape colour; the DC blocker after it removes the offset that
    asymmetry produces.
*/
class TapeSaturator
{
public:
    void prepare (double sampleRate) noexcept
    {
        // ~8 Hz DC blocker: below the musical band, above any transport drift.
        dcCoefficient = float (1.0 - 2.0 * 3.14159265358979323846 * 8.0 / sampleRate);
        reset();
    }

    void reset() noexcept
    {
        previousInput = 0.0f;
        dcPreviousInput = 0.0f;
        dcPreviousOutput = 0.0f;
    }

    void setAsymmetry (float amount) noexcept
    {
        asymmetry = amount < 0.0f ? 0.0f : (amount > 0.5f ? 0.5f : amount);
    }

    /** `input` is already driven; the stage only shapes. */
    inline float process (float input) noexcept
    {
        // Evaluate the ADAA quotient in double precision. For quiet material
        // the two antiderivatives are nearly equal, and subtracting float
        // precision log(cosh) values there would bury the signal in rounding
        // noise (a low-level hiss). The closed form is also evaluated with a
        // small-argument series so log(cosh) keeps full relative accuracy near
        // zero instead of cancelling |x| - ln 2.
        const auto x = double (flushDenormal (input));
        const auto previous = double (previousInput);
        const auto delta = x - previous;

        double shaped;

        if (std::fabs (delta) > 1.0e-6)
            shaped = (antiderivative (x) - antiderivative (previous)) / delta;
        else
        {
            const auto mid = 0.5 * (x + previous);
            shaped = std::tanh (mid) + double (asymmetry) * mid * mid;
        }

        previousInput = float (x);

        // One-pole DC blocker, so asymmetry never leaves an offset on the bus.
        const auto blocked = shaped - double (dcPreviousInput)
                             + double (dcCoefficient) * double (dcPreviousOutput);
        dcPreviousInput = flushDenormal (float (shaped));
        dcPreviousOutput = flushDenormal (float (blocked));

        return dcPreviousOutput;
    }

private:
    inline double antiderivative (double x) const noexcept
    {
        const auto a = std::fabs (x);
        double logCosh;

        if (a < 0.25)
        {
            // log(cosh(x)) = x^2/2 - x^4/12 + x^6/45 - 17x^8/2520 + ...
            const auto a2 = a * a;
            logCosh = a2 * (0.5 + a2 * (-1.0 / 12.0
                                        + a2 * (1.0 / 45.0
                                                + a2 * (-17.0 / 2520.0
                                                        + a2 * (31.0 / 14175.0
                                                                - a2 * (691.0 / 935550.0))))));
        }
        else
        {
            // log(cosh(x)) written so it cannot overflow for large driven samples.
            logCosh = a + std::log1p (std::exp (-2.0 * a)) - 0.693147180559945309417232121458176568;
        }

        return logCosh + double (asymmetry) * x * x * x * (1.0 / 3.0);
    }

    float asymmetry = 0.0f;
    float previousInput = 0.0f;
    float dcCoefficient = 0.999f;
    float dcPreviousInput = 0.0f;
    float dcPreviousOutput = 0.0f;
};
} // namespace kyro::soul
