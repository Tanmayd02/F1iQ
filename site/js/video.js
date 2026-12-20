// Record a canvas animation to a downloadable video (WebM, or MP4 where supported).

export function canRecord(canvas) {
  return typeof MediaRecorder !== "undefined" && typeof canvas.captureStream === "function";
}

function pickType() {
  const types = ["video/mp4;codecs=avc1", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
  return types.find((t) => MediaRecorder.isTypeSupported?.(t)) || "";
}

/** Start recording. Returns a function that stops and downloads the file. */
export function startRecording(canvas, filename, fps = 30) {
  const stream = canvas.captureStream(fps);
  const mimeType = pickType();
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: 6_000_000 } : undefined);
  const chunks = [];
  recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
  const done = new Promise((resolve) => {
    recorder.onstop = () => {
      const type = recorder.mimeType || "video/webm";
      const blob = new Blob(chunks, { type });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${filename}.${type.includes("mp4") ? "mp4" : "webm"}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      resolve();
    };
  });
  recorder.start(250);
  return () => {
    if (recorder.state !== "inactive") recorder.stop();
    stream.getTracks().forEach((t) => t.stop());
    return done;
  };
}
