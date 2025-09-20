import React, { useState, useRef, useEffect } from 'react';
import { Mic, MicOff, Wifi, WifiOff } from 'lucide-react';

export default function AudioStreamingApp() {
  const [isRecording, setIsRecording] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('Disconnected');
  const [audioLevel, setAudioLevel] = useState(0);
  
  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const wsRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const animationFrameRef = useRef(null);

  const connectWebSocket = () => {
    try {
      wsRef.current = new WebSocket('ws://localhost:3001');
      
      wsRef.current.onopen = () => {
        setIsConnected(true);
        setConnectionStatus('Connected');
        console.log('WebSocket connected');
      };
      
      wsRef.current.onclose = () => {
        setIsConnected(false);
        setConnectionStatus('Disconnected');
        console.log('WebSocket disconnected');
      };
      
      wsRef.current.onerror = (error) => {
        setIsConnected(false);
        setConnectionStatus('Error');
        console.error('WebSocket error:', error);
      };
      
      wsRef.current.onmessage = (event) => {
        console.log('Message from server:', event.data);
      };
    } catch (error) {
      console.error('Failed to connect WebSocket:', error);
      setConnectionStatus('Error');
    }
  };

  // Disconnect WebSocket
  const disconnectWebSocket = () => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
  };

  // Start audio recording
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          sampleRate: 44100,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true
        } 
      });
      
      streamRef.current = stream;
      
      // Set up audio context for visualization
      audioContextRef.current = new (window.AudioContext || window.webkitAudioContext)();
      analyserRef.current = audioContextRef.current.createAnalyser();
      const source = audioContextRef.current.createMediaStreamSource(stream);
      source.connect(analyserRef.current);
      analyserRef.current.fftSize = 256;
      
      // Start audio level monitoring
      monitorAudioLevel();
      
      // Set up MediaRecorder
      mediaRecorderRef.current = new MediaRecorder(stream, {
        mimeType: 'audio/webm;codecs=opus'
      });
      
      mediaRecorderRef.current.ondataavailable = (event) => {
        if (event.data.size > 0 && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          // Convert blob to array buffer and send
          event.data.arrayBuffer().then(buffer => {
            wsRef.current.send(JSON.stringify({
              type: 'audio_data',
              data: Array.from(new Uint8Array(buffer)),
              timestamp: Date.now()
            }));
          });
        }
      };
      
      // Start recording with small time slices for real-time streaming
      mediaRecorderRef.current.start(100); // 100ms chunks
      setIsRecording(true);
      
    } catch (error) {
      console.error('Error starting recording:', error);
      alert('Could not access microphone. Please check permissions.');
    }
  };

  // Stop audio recording
  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
    
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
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

  // Monitor audio level for visualization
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

  // Toggle recording
  const toggleRecording = () => {
    if (isRecording) {
      stopRecording();
    } else {
      if (!isConnected) {
        alert('Please connect to the server first');
        return;
      }
      startRecording();
    }
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopRecording();
      disconnectWebSocket();
    };
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-900 to-purple-900 p-8">
      <div className="max-w-md mx-auto bg-white rounded-2xl shadow-2xl p-8">
        <h1 className="text-3xl font-bold text-gray-800 text-center mb-8">
          Audio Stream
        </h1>
        
        {/* Connection Status */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <span className="text-gray-600 font-medium">Connection:</span>
            <div className="flex items-center space-x-2">
              {isConnected ? (
                <Wifi className="w-5 h-5 text-green-500" />
              ) : (
                <WifiOff className="w-5 h-5 text-red-500" />
              )}
              <span className={`font-semibold ${
                isConnected ? 'text-green-600' : 'text-red-600'
              }`}>
                {connectionStatus}
              </span>
            </div>
          </div>
          
          {/* Connection Controls */}
          <div className="flex space-x-3">
            <button
              onClick={connectWebSocket}
              disabled={isConnected}
              className="flex-1 bg-blue-500 hover:bg-blue-600 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-semibold py-2 px-4 rounded-lg transition-colors"
            >
              Connect
            </button>
            <button
              onClick={disconnectWebSocket}
              disabled={!isConnected}
              className="flex-1 bg-red-500 hover:bg-red-600 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-semibold py-2 px-4 rounded-lg transition-colors"
            >
              Disconnect
            </button>
          </div>
        </div>

        {/* Audio Level Indicator */}
        {isRecording && (
          <div className="mb-6">
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-600 text-sm">Audio Level</span>
              <span className="text-gray-800 text-sm font-mono">{Math.round(audioLevel)}%</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-3">
              <div 
                className="bg-gradient-to-r from-green-400 to-blue-500 h-3 rounded-full transition-all duration-100"
                style={{ width: `${audioLevel}%` }}
              ></div>
            </div>
          </div>
        )}

        {/* Recording Controls */}
        <div className="text-center">
          <button
            onClick={toggleRecording}
            disabled={!isConnected}
            className={`w-20 h-20 rounded-full flex items-center justify-center text-white font-bold text-lg transition-all duration-300 transform hover:scale-105 disabled:cursor-not-allowed disabled:opacity-50 ${
              isRecording 
                ? 'bg-red-500 hover:bg-red-600 animate-pulse' 
                : 'bg-green-500 hover:bg-green-600'
            }`}
          >
            {isRecording ? (
              <MicOff className="w-8 h-8" />
            ) : (
              <Mic className="w-8 h-8" />
            )}
          </button>
          
          <div className="mt-4">
            <p className={`text-lg font-semibold ${
              isRecording ? 'text-red-600' : 'text-gray-600'
            }`}>
              {isRecording ? 'Recording...' : 'Click to Start'}
            </p>
            <p className="text-sm text-gray-500 mt-1">
              {isRecording ? 'Audio is being streamed to server' : 'Connect to server first'}
            </p>
          </div>
        </div>

        {/* Status Information */}
        <div className="mt-8 p-4 bg-gray-50 rounded-lg">
          <h3 className="text-sm font-semibold text-gray-700 mb-2">Status:</h3>
          <div className="space-y-1 text-xs text-gray-600">
            <div>WebSocket: <span className={isConnected ? 'text-green-600' : 'text-red-600'}>{connectionStatus}</span></div>
            <div>Microphone: <span className={isRecording ? 'text-green-600' : 'text-gray-600'}>{isRecording ? 'Active' : 'Inactive'}</span></div>
            <div>Server: ws://localhost:3001</div>
          </div>
        </div>
      </div>
    </div>
  );
}