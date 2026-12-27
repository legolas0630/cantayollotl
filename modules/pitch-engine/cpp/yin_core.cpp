// CantaYollotl pitch engine — YIN core
// NOTE: Pitch math, RMS gating, and median-smoothing invariants live here.
// Do not alter the DSP invariants. This file is a buildable stub; the
// real C++ implementation must be supplied before native compilation.

#include <cstdint>
#include <vector>

namespace yin {

// Returns the estimated fundamental frequency (Hz) for a frame of PCM samples.
// sampleRate: samples per second.  samples: interleaved mono PCM int16 frame.
// Returns 0 when no pitch is detected (below RMS gate).
double detect_pitch(const int16_t* samples, int num_samples, int sample_rate);

// RMS energy of the frame (0.0 to 1.0). Used for gating silence.
double compute_rms(const int16_t* samples, int num_samples);

// Median-smoothed pitch history buffer accessor.
// Callers should not bypass this smoothing when rendering the ribbon.
const std::vector<double>& smoothed_history();

}  // namespace yin
