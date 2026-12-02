import { playCue } from '../../shared/audio'

/** Map basketball SFX names onto main’s existing cues — do not edit shared audio. */
export function playBasketCue(
  cue:
    | 'whoosh'
    | 'swish'
    | 'cheer'
    | 'rim'
    | 'villager'
    | 'lose'
    | 'go'
    | 'finish'
    | 'click',
) {
  switch (cue) {
    case 'whoosh':
    case 'rim':
    case 'villager':
      playCue('beep')
      break
    case 'swish':
    case 'cheer':
      playCue('win')
      break
    case 'lose':
      playCue('finish')
      break
    case 'go':
      playCue('go')
      break
    case 'finish':
      playCue('finish')
      break
    case 'click':
      playCue('click')
      break
  }
}
