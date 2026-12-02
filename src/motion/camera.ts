export type CameraHandle = {
  video: HTMLVideoElement
  stream: MediaStream
  stop: () => void
}

function friendlyCameraError(error: unknown): Error {
  const name =
    error && typeof error === 'object' && 'name' in error
      ? String((error as { name?: string }).name)
      : ''
  const message =
    error instanceof Error ? error.message : 'Could not open the camera.'

  if (
    name === 'NotFoundError' ||
    /Requested device not found/i.test(message) ||
    /not found/i.test(message)
  ) {
    return new Error(
      'No webcam found on this device. Use Play with keyboard, or plug in a camera.',
    )
  }
  if (name === 'NotAllowedError' || /Permission|denied/i.test(message)) {
    return new Error(
      'Camera permission blocked. Allow the camera in Chrome, or use keyboard.',
    )
  }
  if (name === 'NotReadableError') {
    return new Error(
      'Webcam is busy in another app. Close it and try again, or use keyboard.',
    )
  }
  return error instanceof Error ? error : new Error(message)
}

export async function connectCamera(
  constraints: MediaStreamConstraints = {
    audio: false,
    video: {
      facingMode: 'user',
      width: { ideal: 640 },
      height: { ideal: 480 },
      frameRate: { ideal: 30 },
    },
  },
): Promise<CameraHandle> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Camera access needs a secure context (localhost or HTTPS).')
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia(constraints)
    const video = document.createElement('video')
    video.playsInline = true
    video.muted = true
    video.autoplay = true
    video.srcObject = stream

    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve()
      video.onerror = () =>
        reject(new Error('Could not start the webcam stream.'))
    })
    await video.play()

    return {
      video,
      stream,
      stop: () => {
        for (const track of stream.getTracks()) track.stop()
        video.srcObject = null
      },
    }
  } catch (error) {
    throw friendlyCameraError(error)
  }
}
