// =====================================================================
//  faceEngine.js  -  wraps @vladmandic/face-api (loaded via CDN)
//  Loads models, opens the webcam, produces 128-d descriptors, and
//  exposes landmark data used for liveness + on-screen overlay.
// =====================================================================

const MODEL_URL = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model/";

const FaceEngine = {
  ready: false,
  _rafId: null,

  // Load networks: detector, 68-point landmarks, recognition, expressions
  async loadModels(statusEl) {
    if (this.ready) return;
    const set = (t) => { if (statusEl) statusEl.textContent = t; };
    set("Loading face models…");
    await faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL);
    await faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL);
    await faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL);
    this.ready = true;
    set("Models ready.");
  },

  async startCamera(videoEl) {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: 480, height: 360 },
      audio: false,
    });
    videoEl.srcObject = stream;
    await videoEl.play();
    return stream;
  },

  stopCamera(videoEl) {
    if (this._rafId) cancelAnimationFrame(this._rafId);
    const s = videoEl.srcObject;
    if (s) s.getTracks().forEach((t) => t.stop());
    videoEl.srcObject = null;
  },

  // Full single-face detection incl. landmarks + descriptor.
  // Returns the raw face-api result (or null).
  async detect(sourceEl) {
    return await faceapi
      .detectSingleFace(sourceEl)
      .withFaceLandmarks()
      .withFaceDescriptor();
  },

  // Convenience: descriptor only (128-d Array) with quality gate.
  async getQualityDescriptor(sourceEl, cfg) {
    const r = await this.detect(sourceEl);
    if (!r) return { ok: false, reason: "No face detected" };
    const box = r.detection.box;
    if (r.detection.score < cfg.MIN_DETECTION_SCORE)
      return { ok: false, reason: "Low confidence — face the camera" };
    if (Math.min(box.width, box.height) < cfg.MIN_FACE_SIZE)
      return { ok: false, reason: "Move closer to the camera" };
    return { ok: true, descriptor: Array.from(r.descriptor), result: r };
  },

  // ---- Liveness helpers ------------------------------------------
  // Eye Aspect Ratio (EAR): small when the eye is closed (a blink).
  eyeAspectRatio(eye) {
    const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const v = d(eye[1], eye[5]) + d(eye[2], eye[4]);
    const h = 2 * d(eye[0], eye[3]);
    return h === 0 ? 1 : v / h;
  },

  // Average EAR across both eyes for a landmark set.
  earFromLandmarks(landmarks) {
    return (
      this.eyeAspectRatio(landmarks.getLeftEye()) +
      this.eyeAspectRatio(landmarks.getRightEye())
    ) / 2;
  },

  // Horizontal head-turn ratio: nose position relative to face width.
  // 0 = centred, negative = looking left, positive = looking right.
  headTurnRatio(landmarks, box) {
    const nose = landmarks.getNose()[3]; // nose tip
    const centre = box.x + box.width / 2;
    return (nose.x - centre) / box.width;
  },

  // ---- Overlay ---------------------------------------------------
  // Continuously draw the detection box + landmarks onto a canvas
  // that sits over the mirrored video.
  startOverlay(videoEl, canvasEl) {
    const draw = async () => {
      if (!videoEl.srcObject) return;
      const dims = { width: videoEl.videoWidth, height: videoEl.videoHeight };
      if (dims.width) {
        faceapi.matchDimensions(canvasEl, dims);
        const r = await this.detect(videoEl);
        const ctx = canvasEl.getContext("2d");
        ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
        if (r) {
          const resized = faceapi.resizeResults(r, dims);
          const box = resized.detection.box;
          ctx.strokeStyle = "#38bdf8";
          ctx.lineWidth = 2;
          ctx.strokeRect(box.x, box.y, box.width, box.height);
          faceapi.draw.drawFaceLandmarks(canvasEl, resized);
        }
      }
      this._rafId = requestAnimationFrame(draw);
    };
    draw();
  },
};

window.FaceEngine = FaceEngine;
