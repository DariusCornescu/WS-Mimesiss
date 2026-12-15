export function neuralStagePriority(progress: number) {
  const current = progress > .79 ? 3 : progress > .55 ? 2 : progress > .31 ? 1 : 0
  return [...new Set([current, current - 1, current + 1, 0, 1, 2, 3])].filter(index => index >= 0 && index < 4)
}

export function shouldPrepareNeuralStage(index: number, progress: number) {
  return index < 2 || progress > (index === 2 ? .15 : .45)
}

export function requiredNeuralStages(progress: number) {
  if (progress < .05) return [0, 1]
  const current = neuralStagePriority(progress)[0]
  const arrival = [.19, .43, .67, .9][current]
  return current > 0 && progress < arrival ? [current - 1, current] : [current]
}

/** How long the scroll story waits for the 3D scene before showing the static layout instead. */
export const SCENE_READY_TIMEOUT_MS = 4000

export type ConnectionHint = { saveData?: boolean; effectiveType?: string } | null | undefined

/** Data saver or a 2G-class connection gets the static story straight away (Network Information API). */
export function prefersStaticStory(connection: ConnectionHint): boolean {
  if (!connection) return false
  return connection.saveData === true || connection.effectiveType === 'slow-2g' || connection.effectiveType === '2g'
}

/**
 * Index of the chapter a reader has reached at a given story progress, or -1
 * while the opening copy is still showing. Used to keep their place when the
 * story falls back to the static layout.
 */
export function reachedChapter(progress: number, arrivals: readonly number[]): number {
  return arrivals.filter(arrival => progress >= arrival).length - 1
}

export function afterScenePaint(signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(new DOMException('Scene loading cancelled', 'AbortError')); return }
    let frame = 0
    const abort = () => { cancelAnimationFrame(frame); reject(new DOMException('Scene loading cancelled', 'AbortError')) }
    signal.addEventListener('abort', abort, { once: true })
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => { signal.removeEventListener('abort', abort); resolve() })
    })
  })
}
