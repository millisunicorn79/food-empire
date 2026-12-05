import { StartupError } from './startup-error.ts'

const root = document.documentElement
const send = (name: string, detail?: string) =>
  document.dispatchEvent(new CustomEvent(`food-empire:${name}`, { detail }))

async function boot() {
  const game = document.getElementById('game')!
  try {
    const [main] = await Promise.all([
      import('./main.ts').catch(cause => { throw new StartupError('files', cause) }),
      import('./style.css').catch(cause => { throw new StartupError('styles', cause) }),
    ])
    if (root.dataset.boot !== 'loading') return

    if (getComputedStyle(game).getPropertyValue('--food-empire-css').trim() !== 'ready') {
      throw new StartupError('styles')
    }
    send('phase', 'Запускаем 3D-сцену…')
    game.hidden = false
    const canvas = main.start()
    canvas.addEventListener('webglcontextlost', () => send('failure', 'webgl'), { once: true })
    send('ready')
  } catch (error) {
    console.error(error)
    send('failure', error instanceof StartupError ? error.phase : 'scene')
  }
}

void boot()
