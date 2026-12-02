import { createBoxingRecognizer, type MotionFrame } from './motion.ts';
import { createFootworkTracker } from './footwork.ts';
import { createPoseScale } from './poseScale.ts';
import type { BoxingAction, RingPosition } from './match.ts';

type Reading = { message: string; guard: boolean; action: BoxingAction | null; position: RingPosition | null };
export type CameraSession = { sample(now: number): Reading; reset(): void; stop(): void };
const JointIndexes = { leftShoulder: 11, rightShoulder: 12, leftWrist: 15, rightWrist: 16, leftElbow: 13, rightElbow: 14 } as const;
const idle = (message: string): Reading => ({ message, guard: false, action: null, position: null });


export async function openCamera(video: HTMLVideoElement, signal: AbortSignal): Promise<CameraSession> {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
    audio: false,
  });
  const stopTracks = () => stream.getTracks().forEach(track => track.stop());
  let closeDetector = () => {};
  const stop = () => {
    stopTracks();
    if (video.srcObject === stream) video.srcObject = null;
    closeDetector();
    closeDetector = () => {};
  };

  try {
    signal.throwIfAborted();
    signal.addEventListener('abort', stop, { once: true });
    video.srcObject = stream;
    await video.play();
    const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/core-tasks-vision');
    const base = import.meta.env.BASE_URL;
    const files = await FilesetResolver.forVisionTasks(base + 'vision/core-wasm');
    signal.throwIfAborted();
    const detector = await PoseLandmarker.createFromOptions(files, {
      baseOptions: {
        modelAssetPath: base + 'vision/pose_landmarker_lite.task',
      },
      runningMode: 'VIDEO',
      numPoses: 1,
    });
    closeDetector = () => detector.close();
    signal.throwIfAborted();

    const recognizer = createBoxingRecognizer({ swing: { range: 0.85, referenceSpeed: 2.0 } });
    const footwork = createFootworkTracker();
    const recover = 'Keep both shoulders and wrists in view. Start with your wrists apart near shoulder height.';
    let current = idle(recover);
    let lastVideoTime = -1;
    let previous: MotionFrame | null = null;
    let lastSample = -Infinity;
    let goodSince: number | null = null;
    let previousPosition: RingPosition | null = null;
    let steppingUntil = 0;

    function reset() {
      recognizer.reset();
      previous = null;
      goodSince = null;
      previousPosition = null;
      steppingUntil = 0;
      current = idle(recover);
    }

    return {
      reset() {
        reset();
        footwork.reset();
      },
      stop,
      sample(now) {
        if (video.readyState < 2 || video.currentTime === lastVideoTime || now - lastSample < 50) {
          if (now - lastSample > 150) reset();
          return { ...current, action: null };
        }
        lastVideoTime = video.currentTime;
        lastSample = now;
        try {
          const result = detector.detectForVideo(video, now);
          const pose = result.landmarks[0];
          const aspect = video.videoWidth / video.videoHeight;
          const scale = pose && createPoseScale(pose[11], pose[12], aspect);
          if (!scale ||
            [JointIndexes.leftShoulder, JointIndexes.rightShoulder].some(index => (pose[index].visibility ?? 0) < 0.6)) {
            reset();
            return current;
          }
          const frame: MotionFrame = { tMs: now, tracking: 'ready', joints: {} };
          const world = result.worldLandmarks?.[0];
          if (world?.[11] && world[12] && world[15] && world[16]) {
            const span = Math.hypot(world[11].x - world[12].x, world[11].y - world[12].y, world[11].z - world[12].z);
            if (span > 0.08) {
              const left = (world[11].z - world[15].z) / span;
              const right = (world[12].z - world[16].z) / span;
              if (Number.isFinite(left) && Number.isFinite(right)) frame.forwardReach = { left, right };
            }
            const distance = (a: typeof world[number], b: typeof world[number]) =>
              Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
            const armExtension: NonNullable<MotionFrame['armExtension']> = {};
            for (const [side, shoulder, elbow, wrist] of [['left', 11, 13, 15], ['right', 12, 14, 16]] as const) {
              if (!world[elbow] || [shoulder, elbow, wrist].some(index => (pose[index]?.visibility ?? 0) < 0.6)) continue;
              const armLength = distance(world[shoulder], world[elbow]) + distance(world[elbow], world[wrist]);
              const extension = distance(world[shoulder], world[wrist]) / armLength;
              if (armLength > 0.15 && Number.isFinite(extension)) armExtension[side] = extension;
            }
            frame.armExtension = armExtension;
          }
          const dt = previous ? (now - previous.tMs) / 1000 : 0;
          for (const name of Object.keys(JointIndexes) as (keyof typeof JointIndexes)[]) {
            const point = pose[JointIndexes[name]];
            const position = scale.normalize(point);
            const older = previous?.joints[name]?.position;
            const velocity = older && dt > 0 && dt <= 0.15
              ? { x: (position.x - older.x) / dt, y: (position.y - older.y) / dt }
              : { x: 0, y: 0 };
            frame.joints[name] = { position, velocity, confidence: point.visibility ?? 0 };
          }
          previous = frame;
          const position = footwork.update(now, pose[27], pose[28], scale.width, aspect);
          if (!position) steppingUntil = 0;
          if (position && previousPosition &&
            Math.hypot(position.x - previousPosition.x, position.z - previousPosition.z) >= 0.025) {
            steppingUntil = now + 180;
          }
          previousPosition = position;
          frame.stepping = now < steppingUntil;
          const input = recognizer.update(frame);
          const wristsVisible = (frame.joints.leftWrist?.confidence ?? 0) >= 0.6
            && (frame.joints.rightWrist?.confidence ?? 0) >= 0.6;
          goodSince = wristsVisible ? (goodSince ?? now) : null;
          const ready = position ? 'Footwork tracking active.' : 'Keep both ankles in view and stand still briefly to start moving.';
          current = { ...input, position, message: input.guard ? 'Guard active' : goodSince !== null && now - goodSince > 400 ? ready : recover };
          return current;
        } catch {
          reset();
          return current;
        }
      },
    };
  } catch (error) {
    stop();
    throw error;
  }
}
