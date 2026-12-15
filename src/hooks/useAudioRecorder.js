import { useEffect, useRef, useCallback } from 'react';
import { blobToWav16kMono } from '../shared/audioUtils';

function pickSupportedMimeType() {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4'
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

export function useAudioRecorder() {
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const meterTimerRef = useRef(null);
  const chunksRef = useRef([]);
  const cancelFlagRef = useRef(false);

  const cleanupTracks = useCallback(() => {
    if (meterTimerRef.current) {
      clearInterval(meterTimerRef.current);
      meterTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    window.voiceflow.sendAudioLevel({ bars: new Array(16).fill(0), durationMs: 0 });
  }, []);

  const startCapture = useCallback(
    async ({ deviceId = 'default' } = {}) => {
      cleanupTracks();
      cancelFlagRef.current = false;
      chunksRef.current = [];

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        await window.voiceflow.reportRecordingError(
          'Microphone API is not available in this environment.'
        );
        return;
      }

      try {
        const audioConstraints = {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        };
        if (deviceId && deviceId !== 'default') {
          audioConstraints.deviceId = { exact: deviceId };
        }

        const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
        streamRef.current = stream;

        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        const audioCtx = new AudioCtx();
        audioCtxRef.current = audioCtx;

        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.72;
        source.connect(analyser);

        const freqData = new Uint8Array(analyser.frequencyBinCount);
        const startedAt = Date.now();

        meterTimerRef.current = setInterval(() => {
          analyser.getByteFrequencyData(freqData);
          const bars = [];
          const step = Math.max(1, Math.floor(freqData.length / 16));
          for (let i = 0; i < 16; i += 1) {
            const val = freqData[Math.min(freqData.length - 1, i * step)] || 0;
            bars.push(Number((val / 255).toFixed(3)));
          }
          window.voiceflow.sendAudioLevel({
            bars,
            durationMs: Date.now() - startedAt
          });
        }, 55);

        const mimeType = pickSupportedMimeType();
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);

        recorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            chunksRef.current.push(event.data);
          }
        };

        recorder.onstop = async () => {
          const wasCancelled = cancelFlagRef.current;
          const recordedChunks = chunksRef.current.slice();
          chunksRef.current = [];
          cleanupTracks();

          if (wasCancelled) {
            return;
          }

          if (recordedChunks.length === 0) {
            await window.voiceflow.reportRecordingError('No audio was captured.');
            return;
          }

          try {
            const blob = new Blob(recordedChunks, {
              type: recorder.mimeType || 'audio/webm'
            });
            const wavBytes = await blobToWav16kMono(blob);
            await window.voiceflow.processRecordedAudio(wavBytes);
          } catch (err) {
            await window.voiceflow.reportRecordingError(
              err.message || 'Failed to encode recorded audio.'
            );
          }
        };

        recorder.onerror = async (event) => {
          cleanupTracks();
          const msg = event?.error?.message || 'Microphone recording failed.';
          await window.voiceflow.reportRecordingError(msg);
        };

        recorderRef.current = recorder;
        recorder.start(200);
      } catch (err) {
        cleanupTracks();
        let message = err.message || 'Microphone access failed.';
        if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
          message = 'Microphone permission was denied. Allow microphone access in Windows Privacy settings.';
        } else if (err.name === 'NotFoundError' || err.name === 'OverconstrainedError') {
          message = 'Selected microphone was not found. Check your audio input device in Settings.';
        }
        await window.voiceflow.reportRecordingError(message);
      }
    },
    [cleanupTracks]
  );

  const stopCapture = useCallback(
    ({ cancel = false } = {}) => {
      cancelFlagRef.current = Boolean(cancel);
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          cleanupTracks();
        }
      } else {
        cleanupTracks();
      }
    },
    [cleanupTracks]
  );

  useEffect(() => {
    const unsubStart = window.voiceflow.onRecordingCommandStart((payload) => {
      startCapture(payload || {});
    });
    const unsubStop = window.voiceflow.onRecordingCommandStop((payload) => {
      stopCapture(payload || {});
    });

    return () => {
      unsubStart();
      unsubStop();
      cleanupTracks();
    };
  }, [startCapture, stopCapture, cleanupTracks]);
}
