export type CameraHandle = {
  video: HTMLVideoElement
  stream: MediaStream
  stop: () => void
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

  const stream = await navigator.mediaDevices.getUserMedia(constraints)
  const video = document.createElement('video')
  video.playsInline = true
  video.muted = true
  video.autoplay = true
  video.srcObject = stream

  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve()
    video.onerror = () => reject(new Error('Could not start the webcam stream.'))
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
}
