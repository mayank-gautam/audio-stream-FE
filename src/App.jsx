import React, { useState, useRef, useEffect } from "react";
import { Mic, MicOff, Wifi, WifiOff } from "lucide-react";

export default function AudioStreamingApp() {
  const [isRecording, setIsRecording] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState("Disconnected");
  const [audioLevel, setAudioLevel] = useState(0);

  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const wsRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const animationFrameRef = useRef(null);

  const connectWebSocket = () => {
    try {
      wsRef.current = new WebSocket("ws://localhost:3001");

      wsRef.current.onopen = () => {
        setIsConnected(true);
        setConnectionStatus("Connected");
      };

      wsRef.current.onclose = () => {
        setIsConnected(false);
        setConnectionStatus("Disconnected");
      };

      wsRef.current.onerror = () => {
        setIsConnected(false);
        setConnectionStatus("Error");
      };
    } catch (error) {
      setConnectionStatus("Error");
    }
  };

  const disconnectWebSocket = () => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { sampleRate: 44100, channelCount: 1, echoCancellation: true },
      });

      streamRef.current = stream;
      audioContextRef.current = new (window.AudioContext ||
        window.webkitAudioContext)();
      analyserRef.current = audioContextRef.current.createAnalyser();
      const source = audioContextRef.current.createMediaStreamSource(stream);
      source.connect(analyserRef.current);
      analyserRef.current.fftSize = 256;

      monitorAudioLevel();

      mediaRecorderRef.current = new MediaRecorder(stream, {
        mimeType: "audio/webm;codecs=opus",
      });

      mediaRecorderRef.current.ondataavailable = (event) => {
        if (
          event.data.size > 0 &&
          wsRef.current &&
          wsRef.current.readyState === WebSocket.OPEN
        ) {
          event.data.arrayBuffer().then((buffer) => {
            wsRef.current.send(
              JSON.stringify({
                type: "audio_data",
                data: Array.from(new Uint8Array(buffer)),
                timestamp: Date.now(),
              })
            );
          });
        }
      };

      mediaRecorderRef.current.start(100);
      setIsRecording(true);
    } catch {
      alert("Could not access microphone. Please check permissions.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }
    setAudioLevel(0);
  };

  const monitorAudioLevel = () => {
    if (!analyserRef.current) return;

    const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);

    const updateLevel = () => {
      if (!analyserRef.current) return;

      analyserRef.current.getByteFrequencyData(dataArray);
      const average = dataArray.reduce((a, b) => a + b) / dataArray.length;
      setAudioLevel(Math.min(100, (average / 255) * 100));

      animationFrameRef.current = requestAnimationFrame(updateLevel);
    };

    updateLevel();
  };

  const toggleRecording = () => {
    if (isRecording) {
      stopRecording();
    } else {
      if (!isConnected) {
        alert("Please connect to the server first");
        return;
      }
      startRecording();
    }
  };

  useEffect(() => {
    return () => {
      stopRecording();
      disconnectWebSocket();
    };
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-800 via-purple-800 to-pink-700 p-6">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl p-8">
        {/* Header */}
        <h1 className="text-3xl font-extrabold text-center text-gray-800 mb-8">
          🎙️ Live Audio Stream
        </h1>

        {/* Connection Status */}
        <div className="mb-6">
          <div className="flex justify-between items-center mb-3">
            <span className="text-gray-600 font-medium">Connection</span>
            <div className="flex items-center space-x-2">
              {isConnected ? (
                <Wifi className="w-5 h-5 text-green-500" />
              ) : (
                <WifiOff className="w-5 h-5 text-red-500" />
              )}
              <span
                className={`font-semibold ${
                  isConnected ? "text-green-600" : "text-red-600"
                }`}
              >
                {connectionStatus}
              </span>
            </div>
          </div>

          <div className="flex gap-3">
            <button
              onClick={connectWebSocket}
              disabled={isConnected}
              className="flex-1 py-2 rounded-xl bg-green-500 hover:bg-green-600 disabled:bg-gray-300 text-white font-semibold shadow transition"
            >
              Connect
            </button>
            <button
              onClick={disconnectWebSocket}
              disabled={!isConnected}
              className="flex-1 py-2 rounded-xl bg-red-500 hover:bg-red-600 disabled:bg-gray-300 text-white font-semibold shadow transition"
            >
              Disconnect
            </button>
          </div>
        </div>

        {/* Audio Level */}
        {isRecording && (
          <div className="mb-8">
            <div className="flex justify-between text-sm mb-2 text-gray-600">
              <span>Audio Level</span>
              <span>{Math.round(audioLevel)}%</span>
            </div>
            <div className="w-full h-3 bg-gray-200 rounded-full overflow-hidden">
              <div
                className="h-3 bg-gradient-to-r from-green-400 to-blue-500 transition-all duration-200"
                style={{ width: `${audioLevel}%` }}
              />
            </div>
          </div>
        )}

        {/* Record Button */}
        <div className="text-center">
          <button
            onClick={toggleRecording}
            disabled={!isConnected}
            className={`w-24 h-24 rounded-full flex items-center justify-center text-white transition transform hover:scale-110 disabled:opacity-40 shadow-xl ${
              isRecording
                ? "bg-red-500 animate-pulse hover:bg-red-600"
                : "bg-green-500 hover:bg-green-600"
            }`}
          >
            {isRecording ? (
              <MicOff className="w-10 h-10" />
            ) : (
              <Mic className="w-10 h-10" />
            )}
          </button>

          <p
            className={`mt-4 text-lg font-bold ${
              isRecording ? "text-red-600" : "text-gray-700"
            }`}
          >
            {isRecording ? "Recording..." : "Tap to Start"}
          </p>
          <p className="text-sm text-gray-500">
            {isRecording
              ? "Streaming audio to server"
              : "Connect to server to begin"}
          </p>
        </div>

        {/* Status */}
        <div className="mt-8 bg-gray-50 rounded-xl p-4 text-sm text-gray-700 border">
          <h3 className="font-semibold mb-2 text-gray-800">Status Info</h3>
          <p>
            WebSocket:{" "}
            <span
              className={isConnected ? "text-green-600" : "text-red-600"}
            >
              {connectionStatus}
            </span>
          </p>
          <p>
            Microphone:{" "}
            <span className={isRecording ? "text-green-600" : "text-gray-500"}>
              {isRecording ? "Active" : "Inactive"}
            </span>
          </p>
          <p>Server: ws://localhost:3001</p>
        </div>
      </div>
    </div>
  );
}
