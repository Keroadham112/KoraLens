/** Turns the raw error stored on a failed match into a message a user can act on. */

const RULES: { test: RegExp; message: string }[] = [
  {
    // CUDA OOM, Windows "bad allocation", OpenBLAS/NumPy allocation failures, and OpenCV's
    // "<built-in function resize> returned a result with an exception set" (a MemoryError inside cv2).
    test: /out of memory|OutOfMemoryError|MemoryError|bad allocation|memory allocation|malloc .* failed|cudaErrorMemoryAllocation|returned a result with an exception set/i,
    message: 'Analysis failed: the machine ran out of memory. Close other apps and retry.',
  },
  {
    test: /interrupted by service restart|lost this job/i,
    message: 'Analysis was interrupted because the analysis service restarted. Retry to run it again.',
  },
  {
    test: /Not enough player detections/i,
    message: 'Analysis failed: not enough players were detected to tell the two teams apart. Try a clip from the main broadcast camera.',
  },
  {
    test: /ffmpeg|CalledProcessError/i, // after the memory rule: ffmpeg's malloc failures count as memory
    message: 'Analysis finished but the annotated video could not be encoded. Retry, and check that ffmpeg is installed.',
  },
]

export const GENERIC_FAILURE = 'Analysis failed because of an unexpected error. Retry, or open the details below.'

export function describeFailure(raw: string | null): string {
  if (!raw) return GENERIC_FAILURE
  return RULES.find((r) => r.test.test(raw))?.message ?? GENERIC_FAILURE
}
