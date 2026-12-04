"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff } from "lucide-react";

type DetectedCode = { rawValue?: string };
type Detector = { detect: (source: HTMLVideoElement) => Promise<DetectedCode[]> };
type DetectorConstructor = new (options: { formats: string[] }) => Detector;
type BarcodeWindow = Window & { BarcodeDetector?: DetectorConstructor };

export function QrCodeCapture({ onValue, disabled = false }: { onValue: (value: string) => void; disabled?: boolean }) {
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const onValueRef = useRef(onValue);
  onValueRef.current = onValue;

  useEffect(() => {
    if (!scanning || !video) return;
    const Barcode = (window as BarcodeWindow).BarcodeDetector;
    if (!Barcode) {
      setError("QR scanning is not supported in this browser. Enter the server-issued token manually.");
      setScanning(false);
      return;
    }
    let active = true;
    let timer = 0;
    let stream: MediaStream | null = null;
    const detector = new Barcode({ formats: ["qr_code"] });
    const scan = async () => {
      if (!active || !stream || !video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
        if (active) timer = window.setTimeout(() => void scan(), 250);
        return;
      }
      try {
        const [result] = await detector.detect(video);
        if (result?.rawValue?.trim()) {
          onValueRef.current(result.rawValue.trim());
          setScanning(false);
          return;
        }
      } catch { /* Keep scanning while the camera focuses or the frame is unavailable. */ }
      if (active) timer = window.setTimeout(() => void scan(), 250);
    };
    const getUserMedia = navigator.mediaDevices?.getUserMedia;
    if (!getUserMedia) {
      setError("Camera access is not available. Enter the server-issued token manually.");
      setScanning(false);
      return;
    }
    getUserMedia.call(navigator.mediaDevices, { video: { facingMode: { ideal: "environment" } }, audio: false }).then((camera) => {
      if (!active) { camera.getTracks().forEach((track) => track.stop()); return; }
      stream = camera;
      video.srcObject = camera;
      return video.play().then(() => { if (active) void scan(); });
    }).catch((cause: unknown) => {
      if (!active) return;
      setError(cause instanceof Error ? cause.message : "Camera access is unavailable. Enter the QR token manually.");
      setScanning(false);
    });
    return () => {
      active = false;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
      if (video.srcObject === stream) video.srcObject = null;
    };
  }, [scanning, video]);

  const toggle = () => { setError(""); setScanning((value) => !value); };
  return <div className="qr-capture">
    <button type="button" className="button button-secondary" onClick={toggle} disabled={disabled}>{scanning ? <CameraOff size={13} /> : <Camera size={13} />}{scanning ? "Stop camera" : "Scan QR with camera"}</button>
    {scanning && <video ref={setVideo} className="qr-capture-video" muted playsInline aria-label="QR code camera preview" />}
    {error && <span className="small-muted" role="status">{error}</span>}
  </div>;
}
