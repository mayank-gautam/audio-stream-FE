import React, { useState, useRef, useEffect } from "react";
import { Mic, MicOff, Wifi, WifiOff } from "lucide-react";

export default function SimpleAudioStreamingApp() {
  const [isRecording, setIsRecording] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState("Disconnected");

  const streamRef = useRef(null);
  const wsRef = useRef(null);
  const audioContextRef = useRef(null);
  const processorRef = useRef(null);

  const connectWebSocket = () => {
    try {
      wsRef.current = new WebSocket("ws://127.0.0.1:3001/ws");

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

      // Create AudioContext for PCM processing
      audioContextRef.current = new (window.AudioContext ||
        window.webkitAudioContext)({
        sampleRate: 44100,
      });

      const source = audioContextRef.current.createMediaStreamSource(stream);

      // Create ScriptProcessorNode for PCM data
      processorRef.current = audioContextRef.current.createScriptProcessor(
        4096,
        1,
        1
      );

      processorRef.current.onaudioprocess = (event) => {
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          const inputBuffer = event.inputBuffer;
          const inputData = inputBuffer.getChannelData(0); // Get first channel

          // Convert Float32Array to Int16Array (PCM 16-bit)
          const pcmData = new Int16Array(inputData.length);
          for (let i = 0; i < inputData.length; i++) {
            pcmData[i] = Math.max(
              -32768,
              Math.min(32767, inputData[i] * 32767)
            );
          }

          wsRef.current.send(
            JSON.stringify({
              type: "audio_data",
              format: "pcm16",
              data: Array.from(pcmData),
              sampleRate: audioContextRef.current.sampleRate,
              channels: 1,
              bitDepth: 16,
              timestamp: Date.now(),
            })
          );
        }
      };

      // Connect the audio processing chain
      source.connect(processorRef.current);
      processorRef.current.connect(audioContextRef.current.destination);

      setIsRecording(true);
    } catch (error) {
      console.error("Microphone access error:", error);
      alert("Could not access microphone. Please check permissions.");
    }
  };

  const stopRecording = () => {
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current = null;
    }

    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    setIsRecording(false);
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
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100 p-4">
      <div className="w-full max-w-sm bg-white rounded-lg shadow-lg p-6">
        <h1 className="text-xl font-bold text-center text-gray-800 mb-6">
          Audio Stream
        </h1>

        {/* Connection Status */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-3">
            <span className="text-gray-600">Connection:</span>
            <div className="flex items-center space-x-2">
              {isConnected ? (
                <Wifi className="w-4 h-4 text-green-500" />
              ) : (
                <WifiOff className="w-4 h-4 text-red-500" />
              )}
              <span className={isConnected ? "text-green-600" : "text-red-600"}>
                {connectionStatus}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={connectWebSocket}
              disabled={isConnected}
              className="py-2 px-4 bg-green-500 hover:bg-green-600 disabled:bg-gray-300 text-white rounded"
            >
              Connect
            </button>
            <button
              onClick={disconnectWebSocket}
              disabled={!isConnected}
              className="py-2 px-4 bg-red-500 hover:bg-red-600 disabled:bg-gray-300 text-white rounded"
            >
              Disconnect
            </button>
          </div>
        </div>

        {/* Recording Control */}
        <div className="text-center mb-6">
          <button
            onClick={toggleRecording}
            disabled={!isConnected}
            className={`w-16 h-16 rounded-full flex items-center justify-center text-white disabled:opacity-40 ${
              isRecording
                ? "bg-red-500 hover:bg-red-600"
                : "bg-blue-500 hover:bg-blue-600"
            }`}
          >
            {isRecording ? (
              <MicOff className="w-6 h-6" />
            ) : (
              <Mic className="w-6 h-6" />
            )}
          </button>

          <p className="mt-2 font-medium">
            {isRecording ? "Recording" : "Start Recording"}
          </p>
        </div>

        {/* Status */}
        <div className="bg-gray-50 rounded p-3 text-sm">
          <div className="flex justify-between">
            <span>Status:</span>
            <span className={isRecording ? "text-green-600" : "text-gray-500"}>
              {isRecording ? "Streaming" : "Idle"}
            </span>
          </div>
          <div className="flex justify-between mt-1">
            <span>Server:</span>
            <span className="text-gray-600">ws://localhost:3001</span>
          </div>
        </div>
      </div>
    </div>
  );
}
