#pragma once

#include <cmath>
#include <cstdint>

namespace kyro::soul
{
//==============================================================================
/** Parameter domain shared by the plug-in and the dependency-free DSP tests. */
inline constexpr float kSoulMin      = 0.0f;
inline constexpr float kSoulMax      = 100.0f;
inline constexpr float kSoulDefault  = 0.0f;

inline constexpr float kTrimDbMin    = -12.0f;
inline constexpr float kTrimDbMax    = 12.0f;
inline constexpr float kTrimDbDefault = 0.0f;

inline constexpr float kPi = 3.14159265358979323846f;

//==============================================================================
struct Parameters
{
    float soulPercent  = kSoulDefault;
    float outputTrimDb = kTrimDbDefault;
    bool  bypassed     = false;
};

//==============================================================================
inline float clamp01 (float value) noexcept
{
    return value < 0.0f ? 0.0f : (value > 1.0f ? 1.0f : value);
}

inline float soulUnit (float percent) noexcept
{
    return clamp01 (percent * 0.01f);
}

inline float dbToGain (float decibels) noexcept
{
    return std::pow (10.0f, decibels * 0.05f);
}

/** Transparent below `threshold`, smoothly asymptotic to 1.0 above it: a
    safety ceiling for hot material, never a distortion stage. */
inline float softLimit (float value, float threshold = 0.92f) noexcept
{
    const auto magnitude = std::fabs (value);

    if (magnitude <= threshold)
        return value;

    const auto excess = (magnitude - threshold) / (1.0f - threshold);
    const auto limited = threshold + (1.0f - threshold) * std::tanh (excess);

    return value < 0.0f ? -limited : limited;
}

/** Keeps sub-normal floats and the ultra-low tail out of every recursive
    stage, portably. -400 dB is far below any audible floor; single-state
    stages can truncate there and still land on exact digital silence. */
inline float flushDenormal (float value) noexcept
{
    return std::fabs (value) < 1.0e-20f ? 0.0f : value;
}

//==============================================================================
/** One-pole parameter ramp. Reaches ~99% of a jump in five time constants. */
class SmoothedValue
{
public:
    void prepare (double sampleRate, double timeSeconds) noexcept
    {
        const auto samples = sampleRate * timeSeconds;
        coefficient = samples > 1.0 ? float (1.0 - std::exp (-1.0 / samples)) : 1.0f;
    }

    void reset (float value) noexcept
    {
        current = value;
    }

    void setTarget (float value) noexcept
    {
        target = value;
    }

    inline float next() noexcept
    {
        current += (target - current) * coefficient;

        // A one-pole ramp in float arithmetic stalls a few ULPs short of its
        // target (the increment rounds to zero), which would leave a tiny wet
        // residue after a return to 0 % / bypass instead of the exact target.
        // Snap once the remaining gap is below -80 dB, which is also comfortably
        // larger than that float stalling gap.
        if (std::fabs (target - current) <= 1.0e-4f)
            current = target;

        current = flushDenormal (current);
        return current;
    }

    float getCurrent() const noexcept { return current; }

private:
    float coefficient = 1.0f;
    float current = 0.0f;
    float target  = 0.0f;
};

//==============================================================================
/** Small deterministic xorshift generator: every run sounds identical. */
class Random
{
public:
    explicit Random (std::uint32_t seedValue = 0x9e3779b9u) noexcept
        : state (seedValue == 0 ? 0x9e3779b9u : seedValue)
    {
    }

    void setSeed (std::uint32_t seedValue) noexcept
    {
        state = seedValue == 0 ? 0x9e3779b9u : seedValue;
    }

    inline std::uint32_t nextUInt() noexcept
    {
        state ^= state << 13;
        state ^= state >> 17;
        state ^= state << 5;
        return state;
    }

    /** Uniform in [0, 1). */
    inline float nextFloat() noexcept
    {
        return float (nextUInt() >> 8) * (1.0f / 16777216.0f);
    }

    /** Uniform in [-1, 1). */
    inline float nextBipolar() noexcept
    {
        return nextFloat() * 2.0f - 1.0f;
    }

private:
    std::uint32_t state;
};
} // namespace kyro::soul
