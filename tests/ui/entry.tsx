import '../../src/renderer/main'
import { actions, getState } from '../../src/renderer/store'
import { newClip } from '../../src/shared/model'
import { importMedia } from '../../src/renderer/media'
import { exportQueue } from '../../src/renderer/exportRunner'
import { playback } from '../../src/renderer/playback'
import * as T from '../../src/engine/timeline'
;(window as any).E = { actions, getState, newClip, importMedia, exportQueue, playback, T }
