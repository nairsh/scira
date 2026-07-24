// /components/chat-input/use-audio-transcription.ts
// Voice recording and transcription extracted from form-component.tsx

import { useState, useRef, useCallback, useEffect } from 'react';
import { sileo } from 'sileo';
import type { ComprehensiveUserData } from '@/hooks/use-user-data';

export interface UseAudioTranscriptionParams {
  user: ComprehensiveUserData | null;
  setInput: (input: string) => void;
  setShowSignInDialog: (open: boolean) => void;
  haptics: { trigger: (type: string) => void };
}

export function useAudioTranscription({
  user,
  setInput,
  setShowSignInDialog,
  haptics,
}: UseAudioTranscriptionParams) {
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioLinesRef = useRef<any>(null);

  const cleanupMediaRecorder = useCallback(() => {
    if (mediaRecorderRef.current?.stream) {
      mediaRecorderRef.current.stream.getTracks().forEach((track) => track.stop());
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
  }, []);

  // Cleanup media recorder on unmount
  useEffect(() => {
    return () => {
      cleanupMediaRecorder();
    };
  }, [cleanupMediaRecorder]);

  // Control audio lines animation
  useEffect(() => {
    if (audioLinesRef.current) {
      if (isRecording) {
        audioLinesRef.current.startAnimation();
      } else {
        audioLinesRef.current.stopAnimation();
      }
    }
  }, [isRecording]);

  const handleRecord = useCallback(async () => {
    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      cleanupMediaRecorder();
      haptics.trigger('selection');
    } else {
      try {
        // Check if user is signed in
        if (!user) {
          haptics.trigger('warning');
          setShowSignInDialog(true);
          return;
        }

        // Environment and feature checks
        if (typeof window === 'undefined') {
          haptics.trigger('error');
          sileo.error({ title: 'Voice recording is only available in the browser.' });
          return;
        }

        if (!navigator.mediaDevices?.getUserMedia) {
          haptics.trigger('error');
          sileo.error({ title: 'Voice recording is not supported in this browser.' });
          return;
        }

        // Best-effort permissions hint (not supported in all browsers)
        try {
          const permApi: any = (navigator as any).permissions;
          if (permApi?.query) {
            const status = await permApi.query({ name: 'microphone' as any });
            if (status?.state === 'denied') {
              haptics.trigger('error');
              sileo.error({ title: 'Microphone access is denied. Enable it in your browser settings.' });
              return;
            }
          }
        } catch {
          // Ignore permissions API errors; proceed to request directly
        }

        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

        // Pick a supported MIME type to maximize cross-browser compatibility (e.g., Safari)
        const candidateMimeTypes = [
          'audio/webm;codecs=opus',
          'audio/webm',
          'audio/mp4;codecs=mp4a.40.2',
          'audio/mp4',
          'audio/ogg;codecs=opus',
          'audio/mpeg',
        ];
        const isTypeSupported = (type: string) =>
          typeof MediaRecorder !== 'undefined' && (MediaRecorder as any).isTypeSupported?.(type);
        const selectedMimeType = candidateMimeTypes.find((t) => isTypeSupported(t));

        let recorder: MediaRecorder;
        try {
          recorder = selectedMimeType
            ? new MediaRecorder(stream, { mimeType: selectedMimeType })
            : new MediaRecorder(stream);
        } catch (e) {
          // Fallback: try without options
          recorder = new MediaRecorder(stream);
        }
        mediaRecorderRef.current = recorder;

        recorder.addEventListener('dataavailable', async (event) => {
          if (event.data.size > 0) {
            const audioBlob = event.data;

            try {
              const formData = new FormData();
              const extension = (() => {
                const type = (audioBlob?.type || '').toLowerCase();
                if (type.includes('mp4')) return 'mp4';
                if (type.includes('ogg')) return 'ogg';
                if (type.includes('mpeg')) return 'mp3';
                return 'webm';
              })();
              formData.append('audio', audioBlob, `recording.${extension}`);
              const response = await fetch('/api/transcribe', {
                method: 'POST',
                body: formData,
              });

              if (!response.ok) {
                throw new Error(`Transcription failed: ${response.statusText}`);
              }

              const data = await response.json();

              if (data.text) {
                setInput(data.text);
              } else {
                console.error('Transcription response did not contain text:', data);
              }
            } catch (error) {
              console.error('Error during transcription request:', error);
              haptics.trigger('error');
              sileo.error({ title: 'Failed to transcribe audio. Please try again.' });
            } finally {
              cleanupMediaRecorder();
            }
          }
        });

        recorder.addEventListener('error', (e) => {
          console.error('MediaRecorder error:', e);
          haptics.trigger('error');
          sileo.error({ title: 'Recording failed. Please try again or switch browser.' });
          cleanupMediaRecorder();
        });

        recorder.addEventListener('stop', () => {
          stream.getTracks().forEach((track) => track.stop());
        });

        recorder.start();
        setIsRecording(true);
        haptics.trigger('medium');
      } catch (error) {
        console.error('Error accessing microphone:', error);
        haptics.trigger('error');
        sileo.error({ title: 'Could not access microphone. Please allow mic permission.' });
        setIsRecording(false);
      }
    }
  }, [isRecording, cleanupMediaRecorder, setInput, user, setShowSignInDialog, haptics]);

  return {
    isRecording,
    audioLinesRef,
    handleRecord,
    cleanupMediaRecorder,
  };
}
