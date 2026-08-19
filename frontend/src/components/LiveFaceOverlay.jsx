import { useEffect, useRef } from 'react';

/**
 * LiveFaceOverlay
 * Draws color-coded bounding boxes on top of webcam feed in real-time.
 * Uses LERP position smoothing so reticles track moving heads quickly and smoothly.
 * 🟢 Green Box: Recognized Student (Name, USN, Confidence %, Status)
 * 🔴 Red Box: Unknown Person / Unregistered (Unknown)
 * 🔵 Blue Box: Already Marked Student (Name, Already Marked)
 */
export default function LiveFaceOverlay({ videoRef, faces = [], width = 1280, height = 720 }) {
  const canvasRef = useRef(null);
  const smoothBoxesRef = useRef({});

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    let animationFrameId;

    const drawOverlay = () => {
      // Sync canvas resolution with underlying video stream dimensions if available
      if (videoRef && videoRef.current && videoRef.current.videoWidth > 0 && videoRef.current.videoHeight > 0) {
        if (canvas.width !== videoRef.current.videoWidth) canvas.width = videoRef.current.videoWidth;
        if (canvas.height !== videoRef.current.videoHeight) canvas.height = videoRef.current.videoHeight;
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (faces && faces.length > 0) {
        const currentIds = new Set();

        faces.forEach((face, idx) => {
          const { bbox, status, name, usn, confidence, alreadyMarked } = face;
          if (!bbox) return;

          let rawX, rawY, rawW, rawH;
          if (Array.isArray(bbox)) {
            rawX = bbox[0];
            rawY = bbox[1];
            rawW = bbox[2] - bbox[0];
            rawH = bbox[3] - bbox[1];
          } else {
            rawX = bbox.x;
            rawY = bbox.y;
            rawW = bbox.width;
            rawH = bbox.height;
          }

          // Determine source frame dimensions (where face detector ran)
          let srcW = face.sourceWidth || face.source_width;
          let srcH = face.sourceHeight || face.source_height;

          if (!srcW || !srcH) {
            const maxX = Array.isArray(bbox) ? bbox[2] : (bbox.x + bbox.width);
            const maxY = Array.isArray(bbox) ? bbox[3] : (bbox.y + bbox.height);
            if (maxX <= 645 && maxY <= 365) {
              srcW = 640;
              srcH = 360;
            } else {
              srcW = canvas.width;
              srcH = canvas.height;
            }
          }

          const scaleX = canvas.width / srcW;
          const scaleY = canvas.height / srcH;

          let tx = rawX * scaleX;
          let ty = rawY * scaleY;
          let tw = rawW * scaleX;
          let th = rawH * scaleY;

          const faceKey = usn || name || `face_${idx}`;
          currentIds.add(faceKey);

          // Interpolate with previous frame position for 60fps smooth tracking
          const prev = smoothBoxesRef.current[faceKey] || { x: tx, y: ty, w: tw, h: th };
          const alpha = 0.45; // LERP speed factor (higher = faster, lower = smoother)
          const x = prev.x + (tx - prev.x) * alpha;
          const y = prev.y + (ty - prev.y) * alpha;
          const w = prev.w + (tw - prev.w) * alpha;
          const h = prev.h + (th - prev.h) * alpha;

          smoothBoxesRef.current[faceKey] = { x, y, w, h };

          // Determine box color and style
          let boxColor = '#10b981'; // 🟢 Green default for recognized
          let statusText = status || 'Present';

          if (alreadyMarked) {
            boxColor = '#3b82f6'; // 🔵 Blue for already marked
            statusText = 'Already Marked';
          } else if (status === 'unknown' || !name || name === 'Unknown') {
            boxColor = '#ef4444'; // 🔴 Red for unknown / unregistered
            statusText = 'Unregistered';
          }

          // 1. Draw Bounding Box Reticles
          ctx.strokeStyle = boxColor;
          ctx.lineWidth = 3;
          ctx.shadowColor = boxColor;
          ctx.shadowBlur = 8;

          ctx.strokeRect(x, y, w, h);
          ctx.fillStyle = boxColor + '18'; // 18% opacity fill
          ctx.fillRect(x, y, w, h);

          // 2. Corner Reticle Accents
          const cornerLen = Math.min(w, h) * 0.22;
          ctx.lineWidth = 4;
          // Top-left
          ctx.beginPath(); ctx.moveTo(x, y + cornerLen); ctx.lineTo(x, y); ctx.lineTo(x + cornerLen, y); ctx.stroke();
          // Top-right
          ctx.beginPath(); ctx.moveTo(x + w - cornerLen, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + cornerLen); ctx.stroke();
          // Bottom-left
          ctx.beginPath(); ctx.moveTo(x, y + h - cornerLen); ctx.lineTo(x, y + h); ctx.lineTo(x + cornerLen, y + h); ctx.stroke();
          // Bottom-right
          ctx.beginPath(); ctx.moveTo(x + w - cornerLen, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h - cornerLen); ctx.stroke();

          ctx.shadowBlur = 0;

          // 3. Label Card above box
          const labelPadding = 6;
          const line1 = alreadyMarked
            ? `${name || 'Student'}`
            : (statusText === 'Unregistered' ? 'Unregistered Student' : `${name || 'Student'}`);
          const line2 = alreadyMarked
            ? `🔵 Already Marked`
            : (statusText === 'Unregistered'
                ? `🔴 Unregistered Face`
                : `🟢 USN: ${usn || 'N/A'} • ${confidence || 95}% Match`);

          ctx.font = 'bold 12px Inter, sans-serif';
          const textWidth = Math.max(ctx.measureText(line1).width, ctx.measureText(line2).width) + 20;
          const cardHeight = 36;
          const cardY = Math.max(y - cardHeight - 8, 10);

          ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
          ctx.beginPath();
          ctx.roundRect(x, cardY, textWidth, cardHeight, 8);
          ctx.fill();
          ctx.strokeStyle = boxColor;
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 12px Inter, sans-serif';
          ctx.fillText(line1, x + labelPadding + 4, cardY + 15);

          ctx.fillStyle = boxColor;
          ctx.font = '500 10px Inter, sans-serif';
          ctx.fillText(line2, x + labelPadding + 4, cardY + 29);
        });

        // Clean up stale face keys
        Object.keys(smoothBoxesRef.current).forEach((k) => {
          if (!currentIds.has(k)) delete smoothBoxesRef.current[k];
        });
      }

      animationFrameId = requestAnimationFrame(drawOverlay);
    };

    drawOverlay();

    return () => {
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
    };
  }, [faces, width, height]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className="absolute inset-0 w-full h-full pointer-events-none z-10"
    />
  );
}
