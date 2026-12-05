export type StartupFailure = 'files' | 'styles' | 'webgl' | 'scene'

export class StartupError extends Error {
  constructor(readonly phase: StartupFailure, cause?: unknown) {
    super(`Game startup failed: ${phase}`, { cause })
    this.name = 'StartupError'
  }
}
