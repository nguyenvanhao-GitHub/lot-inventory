'use client';

import jsQR from 'jsqr';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { parseLotQr } from '@/lib/format';
import { ErrorNote } from './ui';

const SCAN_EVERY_MS = 150;
/** Camera thấy cùng một nhãn nhiều lần mỗi giây, nên bỏ qua nhãn vừa đọc. */
const SAME_CODE_MS = 2500;
/** Thu nhỏ ảnh trước khi tìm mã, vì ảnh camera điện thoại rất lớn và làm máy chậm. */
const MAX_WIDTH = 640;

/** Quét liên tục, mỗi nhãn gọi onScan một lần với id của lô. */
export function QrScanner({ onScan }: { onScan: (lotId: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const last = useRef({ text: '', at: 0 });
  const [problem, setProblem] = useState('');

  const handleText = useEffectEvent((text: string) => {
    const now = Date.now();
    if (text === last.current.text && now - last.current.at < SAME_CODE_MS) return;
    last.current = { text, at: now };
    const lotId = parseLotQr(text);
    setProblem(lotId ? '' : 'Mã này không phải nhãn lô của kho.');
    if (lotId) {
      navigator.vibrate?.(80);
      onScan(lotId);
    }
  });

  useEffect(() => {
    const video = videoRef.current!;
    const canvas = document.createElement('canvas');
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    let stopped = false;

    const start = async () => {
      if (!navigator.mediaDevices) {
        setProblem('Trình duyệt chỉ cho dùng camera khi mở web bằng https hoặc localhost.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        // Người dùng đã rời đi trong lúc chờ cấp quyền: tắt camera ngay.
        if (stopped) return stopCamera(stream);
        video.srcObject = stream;
        await video.play();
        timer = setInterval(() => {
          const text = readQr(video, canvas);
          if (text) handleText(text);
        }, SCAN_EVERY_MS);
      } catch (error) {
        if (!stopped) setProblem(cameraProblem(error));
      }
    };
    void start();

    return () => {
      stopped = true;
      clearInterval(timer);
      stopCamera(stream);
    };
  }, []);

  return (
    <div className="space-y-2">
      <video
        ref={videoRef}
        muted
        playsInline
        aria-label="Hình từ camera"
        className="aspect-square w-full max-w-sm bg-ink object-cover"
      />
      {problem ? <ErrorNote>{problem}</ErrorNote> : <p>Đưa mã QR trên nhãn lô vào khung hình.</p>}
    </div>
  );
}

function readQr(video: HTMLVideoElement, canvas: HTMLCanvasElement): string | undefined {
  if (!video.videoWidth) return undefined;
  const scale = Math.min(1, MAX_WIDTH / video.videoWidth);
  const width = Math.round(video.videoWidth * scale);
  const height = Math.round(video.videoHeight * scale);
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(video, 0, 0, width, height);
  const { data } = context.getImageData(0, 0, width, height);
  return jsQR(data, width, height, { inversionAttempts: 'dontInvert' })?.data;
}

const stopCamera = (stream?: MediaStream) => stream?.getTracks().forEach((track) => track.stop());

const cameraProblem = (error: unknown): string =>
  error instanceof DOMException && error.name === 'NotAllowedError'
    ? 'Bạn chưa cho phép dùng camera. Mở quyền camera trong trình duyệt rồi thử lại.'
    : 'Không mở được camera. Bạn có thể tìm lô bằng mã.';
