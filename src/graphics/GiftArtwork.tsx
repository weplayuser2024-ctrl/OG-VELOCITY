import React, { useEffect, useRef, useState } from 'react';
import { Gift } from 'lucide-react';
import type { GiftId, VirtualGift } from '../types';
import { getGraphicsProfile, notifyGraphicsFrameDrop } from '../utils/graphicsQuality';

interface ChromaVideoProps {
  src: string;
  width?: number;
  height?: number;
  responsive?: boolean;
  loop?: boolean;
  onEnded?: () => void;
  onVideoDuration?: (durationMs: number) => void;
  className?: string;
}

const VERTEX_SHADER_SRC = `
  attribute vec2 a_pos;
  attribute vec2 a_uv;
  varying vec2 v_uv;
  void main() {
    v_uv = a_uv;
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

// GPU fragment shader chroma-keying: eliminates per-frame CPU getImageData/putImageData stalls on Android
const FRAGMENT_SHADER_SRC = `
  precision mediump float;
  uniform sampler2D u_tex;
  uniform vec3 u_keyColor;
  uniform int u_mode; // 0 = green, 1 = dark, 2 = solid color
  varying vec2 v_uv;
  void main() {
    vec4 c = texture2D(u_tex, v_uv);
    float alpha = c.a;
    vec3 rgb = c.rgb;
    if (u_mode == 0) {
      float maxRB = max(rgb.r, rgb.b);
      float greenDom = rgb.g - maxRB;
      if (greenDom > 0.215 && rgb.g > 0.35) {
        alpha = 0.0;
      } else if (greenDom > 0.094 && rgb.g > 0.27) {
        alpha *= clamp(1.0 - (greenDom - 0.094) / 0.141, 0.0, 1.0);
        rgb.g = min(rgb.g, maxRB);
      }
    } else if (u_mode == 1) {
      float lum = dot(rgb, vec3(0.299, 0.587, 0.114));
      if (lum < 0.07) {
        alpha = 0.0;
      } else if (lum < 0.165) {
        alpha *= (lum - 0.07) / 0.095;
      }
    } else {
      vec3 diff = abs(rgb - u_keyColor);
      float dist = diff.r + diff.g + diff.b;
      if (dist < 0.255) {
        alpha = 0.0;
      } else if (dist < 0.431) {
        alpha *= (dist - 0.255) / 0.176;
      }
    }
    gl_FragColor = vec4(rgb * alpha, alpha);
  }
`;

function compileGlProgram(gl: WebGLRenderingContext): WebGLProgram | null {
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  };
  const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
  const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
  if (!vs || !fs) return null;
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function detectChromaMode(video: HTMLVideoElement): { mode: 0 | 1 | 2; rgb: [number, number, number] } {
  try {
    const probe = document.createElement('canvas');
    probe.width = 4;
    probe.height = 4;
    const pctx = probe.getContext('2d', { willReadFrequently: true });
    if (!pctx) return { mode: 0, rgb: [0, 1, 0] };
    pctx.drawImage(video, 0, 0, 4, 4);
    const px = pctx.getImageData(0, 0, 1, 1).data;
    const r0 = px[0];
    const g0 = px[1];
    const b0 = px[2];
    const isGreenScreen = g0 > 120 && g0 > r0 * 1.35 && g0 > b0 * 1.35;
    const isSolidDark = r0 < 24 && g0 < 24 && b0 < 24;
    const isSolidWhite = r0 > 235 && g0 > 235 && b0 > 235;
    if (isGreenScreen) return { mode: 0, rgb: [r0 / 255, g0 / 255, b0 / 255] };
    if (isSolidDark) return { mode: 1, rgb: [r0 / 255, g0 / 255, b0 / 255] };
    if (isSolidWhite) return { mode: 2, rgb: [r0 / 255, g0 / 255, b0 / 255] };
    return { mode: 0, rgb: [0, 1, 0] };
  } catch {
    return { mode: 0, rgb: [0, 1, 0] };
  }
}

/**
 * Plays .mp4 custom gift animations through a GPU-accelerated WebGL fragment shader
 * chroma-key pipeline (with automatic fallback to throttled 2D canvas or raw <video>).
 * Adapts resolution and frame rate cleanly to Android hardware tiers.
 */
export const ChromaKeyVideo: React.FC<ChromaVideoProps> = ({
  src,
  width = 180,
  height = 180,
  responsive = false,
  loop = true,
  onEnded,
  onVideoDuration,
  className = '',
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [fallbackRaw, setFallbackRaw] = useState(false);

  useEffect(() => {
    setFallbackRaw(false);
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const gfx = getGraphicsProfile();
    const minFrameIntervalMs = Math.max(20, gfx.frameIntervalMs);
    let rafId = 0;
    let cancelled = false;
    let lastProcessAt = 0;
    let slowFrameSum = 0;
    let slowFrameSamples = 0;

    // Attempt GPU WebGL chroma-key renderer first
    const gl = gfx.preferWebGlChroma
      ? (canvas.getContext('webgl', {
          alpha: true,
          premultipliedAlpha: true,
          antialias: false,
          depth: false,
          stencil: false,
          powerPreference: gfx.tier === 'battery' ? 'low-power' : 'high-performance',
        }) as WebGLRenderingContext | null)
      : null;

    if (gl) {
      const program = compileGlProgram(gl);
      if (program) {
        gl.useProgram(program);
        const posBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
          gl.STATIC_DRAW
        );
        const posLoc = gl.getAttribLocation(program, 'a_pos');
        gl.enableVertexAttribArray(posLoc);
        gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

        const uvBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([0, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 0]),
          gl.STATIC_DRAW
        );
        const uvLoc = gl.getAttribLocation(program, 'a_uv');
        gl.enableVertexAttribArray(uvLoc);
        gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 0, 0);

        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

        const uKeyColor = gl.getUniformLocation(program, 'u_keyColor');
        const uMode = gl.getUniformLocation(program, 'u_mode');
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.clearColor(0, 0, 0, 0);

        let sampledKey = false;
        let mode: 0 | 1 | 2 = 0;
        let keyRgb: [number, number, number] = [0, 1, 0];

        const renderWebGl = (now = 0) => {
          if (cancelled) return;
          if (typeof document !== 'undefined' && document.hidden) {
            rafId = requestAnimationFrame(renderWebGl);
            return;
          }
          if (lastProcessAt > 0 && now - lastProcessAt < minFrameIntervalMs) {
            rafId = requestAnimationFrame(renderWebGl);
            return;
          }
          if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0 && !video.paused) {
            const frameStart = performance.now();
            lastProcessAt = now;
            const maxW = responsive ? gfx.videoMaxWidth : Math.min(width * gfx.maxDpr, gfx.videoMaxWidth);
            const targetW = Math.max(120, Math.round(Math.min(maxW, video.videoWidth)));
            const targetH = Math.max(
              120,
              Math.round((targetW * video.videoHeight) / Math.max(1, video.videoWidth))
            );
            if (canvas.width !== targetW || canvas.height !== targetH) {
              canvas.width = targetW;
              canvas.height = targetH;
              gl.viewport(0, 0, targetW, targetH);
            }
            if (!sampledKey) {
              const detected = detectChromaMode(video);
              mode = detected.mode;
              keyRgb = detected.rgb;
              sampledKey = true;
            }
            try {
              gl.clear(gl.COLOR_BUFFER_BIT);
              gl.bindTexture(gl.TEXTURE_2D, tex);
              gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
              gl.uniform1i(uMode, mode);
              gl.uniform3f(uKeyColor, keyRgb[0], keyRgb[1], keyRgb[2]);
              gl.drawArrays(gl.TRIANGLES, 0, 6);
            } catch {
              setFallbackRaw(true);
              return;
            }
            const elapsed = performance.now() - frameStart;
            slowFrameSum += elapsed;
            slowFrameSamples += 1;
            if (slowFrameSamples >= 20) {
              notifyGraphicsFrameDrop(slowFrameSum / slowFrameSamples);
              slowFrameSum = 0;
              slowFrameSamples = 0;
            }
          }
          rafId = requestAnimationFrame(renderWebGl);
        };

        void video.play().catch(() => {});
        rafId = requestAnimationFrame(renderWebGl);
        return () => {
          cancelled = true;
          cancelAnimationFrame(rafId);
          try {
            gl.deleteTexture(tex);
            gl.deleteBuffer(posBuf);
            gl.deleteBuffer(uvBuf);
            gl.deleteProgram(program);
          } catch {
            // ignore WebGL cleanup errors
          }
        };
      }
    }

    // Fallback: throttled 2D canvas chroma-keying when WebGL is unavailable
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      setFallbackRaw(true);
      return;
    }

    let keyR = 0;
    let keyG = 255;
    let keyB = 0;
    let sampledKey = false;
    const cpuFrameIntervalMs = Math.max(40, gfx.frameIntervalMs);

    const renderFrame = (now = 0) => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.hidden) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }
      if (lastProcessAt > 0 && now - lastProcessAt < cpuFrameIntervalMs) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }
      if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0 && !video.paused) {
        lastProcessAt = now;
        const targetW = responsive
          ? Math.min(280, Math.max(180, video.videoWidth))
          : Math.min(width, 220);
        const targetH = responsive
          ? Math.round((targetW * video.videoHeight) / Math.max(1, video.videoWidth))
          : Math.round((targetW * height) / Math.max(1, width));

        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        try {
          ctx.clearRect(0, 0, targetW, targetH);
          ctx.drawImage(video, 0, 0, targetW, targetH);
          const frame = ctx.getImageData(0, 0, targetW, targetH);
          const data = frame.data;

          if (!sampledKey) {
            const r0 = data[0];
            const g0 = data[1];
            const b0 = data[2];
            const isGreenScreen = g0 > 120 && g0 > r0 * 1.35 && g0 > b0 * 1.35;
            const isSolidDark = r0 < 24 && g0 < 24 && b0 < 24;
            const isSolidWhite = r0 > 235 && g0 > 235 && b0 > 235;
            if (isGreenScreen || isSolidDark || isSolidWhite) {
              keyR = r0;
              keyG = g0;
              keyB = b0;
            }
            sampledKey = true;
          }

          const isGreenKey = keyG > 120 && keyG > keyR * 1.3 && keyG > keyB * 1.3;
          const isDarkKey = keyR < 26 && keyG < 26 && keyB < 26;

          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];

            if (isGreenKey) {
              const greenDom = g - Math.max(r, b);
              if (greenDom > 55 && g > 90) {
                data[i + 3] = 0;
              } else if (greenDom > 24 && g > 70) {
                data[i + 3] = Math.round(data[i + 3] * Math.max(0, 1 - (greenDom - 24) / 36));
                data[i + 1] = Math.min(g, Math.max(r, b));
              }
            } else if (isDarkKey) {
              const lum = r * 0.299 + g * 0.587 + b * 0.114;
              if (lum < 18) {
                data[i + 3] = 0;
              } else if (lum < 42) {
                data[i + 3] = Math.round(((lum - 18) / 24) * data[i + 3]);
              }
            } else {
              const dist = Math.abs(r - keyR) + Math.abs(g - keyG) + Math.abs(b - keyB);
              if (dist < 65) {
                data[i + 3] = 0;
              } else if (dist < 110) {
                data[i + 3] = Math.round(((dist - 65) / 45) * data[i + 3]);
              }
            }
          }

          ctx.putImageData(frame, 0, 0);
        } catch {
          setFallbackRaw(true);
          return;
        }
      }
      rafId = requestAnimationFrame(renderFrame);
    };

    void video.play().catch(() => {});
    rafId = requestAnimationFrame(renderFrame);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [src, width, height, responsive]);

  return (
    <div
      style={responsive ? undefined : { width, height }}
      className={`relative select-none ${
        responsive ? 'flex h-full w-full items-center justify-center overflow-hidden' : 'shrink-0'
      } ${className}`}
    >
      <video
        ref={videoRef}
        src={src}
        crossOrigin="anonymous"
        autoPlay
        loop={loop}
        muted
        playsInline
        onLoadedMetadata={(e) => {
          const dur = e.currentTarget.duration;
          if (Number.isFinite(dur) && dur > 0) {
            onVideoDuration?.(Math.round(dur * 1000));
          }
        }}
        onEnded={() => onEnded?.()}
        className={
          fallbackRaw
            ? 'h-full w-full object-contain'
            : 'pointer-events-none absolute h-0 w-0 opacity-0'
        }
      />
      {!fallbackRaw && (
        <canvas
          ref={canvasRef}
          style={responsive ? undefined : { width, height }}
          className={
            responsive
              ? 'max-h-full max-w-full h-full w-full object-contain'
              : 'h-full w-full rounded-xl bg-transparent object-contain'
          }
        />
      )}
    </div>
  );
};

interface GiftArtworkProps {
  giftId: GiftId;
  gift?: VirtualGift;
  size?: number;
  className?: string;
}

export const GiftArtwork: React.FC<GiftArtworkProps> = ({
  gift,
  size = 64,
  className = '',
}) => {
  if (gift?.customArtworkUrl && (size < 120 || !gift?.customVideoUrl)) {
    return (
      <img
        src={gift.customArtworkUrl}
        alt={gift.name}
        style={{ height: size, width: size }}
        className={`shrink-0 rounded-xl bg-transparent object-contain select-none ${className}`}
        draggable={false}
      />
    );
  }
  if (gift?.customVideoUrl) {
    return (
      <ChromaKeyVideo
        src={gift.customVideoUrl}
        width={size}
        height={size}
        className={className}
      />
    );
  }
  if (gift?.customArtworkUrl) {
    return (
      <img
        src={gift.customArtworkUrl}
        alt={gift.name}
        style={{ height: size, width: size }}
        className={`shrink-0 rounded-xl bg-transparent object-contain select-none ${className}`}
        draggable={false}
      />
    );
  }
  return (
    <div
      style={{
        height: size,
        width: size,
        background: gift
          ? `linear-gradient(135deg, ${gift.primaryColor}33, ${gift.secondaryColor}33)`
          : 'rgba(6, 182, 212, 0.16)',
        borderColor: gift?.primaryColor || 'rgba(34, 211, 238, 0.45)',
      }}
      className={`flex shrink-0 items-center justify-center rounded-xl border select-none ${className}`}
    >
      <Gift
        style={{
          height: Math.round(size * 0.52),
          width: Math.round(size * 0.52),
          color: gift?.secondaryColor || '#22D3EE',
        }}
      />
    </div>
  );
};
