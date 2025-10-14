import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  Mic,
  MicOff,
  Wifi,
  WifiOff,
  FileText,
  Search,
  X,
  Filter,
} from "lucide-react";

export default function App() {
  // --- Audio/WebSocket States ---
  const [isRecording, setIsRecording] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState("Disconnected"); // --- Log States ---

  const [logs, setLogs] = useState([]);
  const [filteredLogs, setFilteredLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedLog, setSelectedLog] = useState(null);
  const [logContent, setLogContent] = useState("");
  const [contentLoading, setContentLoading] = useState(false);
  const [error, setError] = useState(null);
  const [chunks, setChunks] = useState([]);
  const [showChunks, setShowChunks] = useState(false); // --- Filter States ---

  const [searchTerm, setSearchTerm] = useState("");
  const [filterType, setFilterType] = useState("all"); // all, recent, errors
  const [showFilters, setShowFilters] = useState(false); // --- Live Stream States ---

  const [liveChunks, setLiveChunks] = useState([]);
  const [showLiveStream, setShowLiveStream] = useState(false);
  const [liveStreamPaused, setLiveStreamPaused] = useState(false); // --- Refs ---

  const streamRef = useRef(null);
  const wsRef = useRef(null);
  const audioContextRef = useRef(null);
  const processorRef = useRef(null);
  const contentRef = useRef(null);
  const liveStreamRef = useRef(null); // ============================== // 🔍 FILTERING LOGIC // ==============================

  const applyFilters = useCallback(() => {
    let filtered = [...logs]; // Text search filter

    if (searchTerm.trim()) {
      filtered = filtered.filter((log) =>
        log.key.toLowerCase().includes(searchTerm.toLowerCase())
      );
    } // Type filter

    switch (filterType) {
      case "recent":
        filtered = filtered.slice(0, 10); // Show last 10 logs
        break;
      case "errors":
        filtered = filtered.filter(
          (log) =>
            log.key.toLowerCase().includes("error") ||
            log.key.toLowerCase().includes("fail")
        );
        break;
      default:
        break;
    }

    setFilteredLogs(filtered);
  }, [logs, searchTerm, filterType]);

  useEffect(() => {
    applyFilters();
  }, [applyFilters]);

  const clearFilters = () => {
    setSearchTerm("");
    setFilterType("all");
  }; // ============================== // 🔗 WEBSOCKET HANDLERS // ==============================

  const connectWebSocket = () => {
    try {
      const callId = `call-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
      const url = `ws://127.0.0.1:3001/ws?call_id=${callId}`;
      wsRef.current = new WebSocket(url);

      wsRef.current.onopen = () => {
        setIsConnected(true);
        setConnectionStatus("Connected");
      };

      wsRef.current.onmessage = (event) => {
        // Handle live streaming chunks here
        if (!liveStreamPaused) {
          const timestamp = new Date().toLocaleTimeString();
          const newChunk = {
            id: Date.now() + Math.random(),
            data: event.data,
            timestamp,
            size: event.data.length,
            type: typeof event.data === "string" ? "text" : "binary",
          }; // Auto-scroll live stream

          if (liveStreamRef.current && showLiveStream) {
            liveStreamRef.current.scrollTop = 0;
          }
        }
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
  }; // ============================== // 🎤 AUDIO STREAMING // ==============================

  function int16ToBase64(pcmData) {
    const bytes = new Uint8Array(pcmData.buffer);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { sampleRate: 44100, channelCount: 1, echoCancellation: true },
      });

      streamRef.current = stream;
      audioContextRef.current = new (window.AudioContext ||
        window.webkitAudioContext)({ sampleRate: 44100 });
      const source = audioContextRef.current.createMediaStreamSource(stream);

      processorRef.current = audioContextRef.current.createScriptProcessor(
        4096,
        1,
        1
      ); // Update the audio processing handler

      processorRef.current.onaudioprocess = (event) => {
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          const inputBuffer = event.inputBuffer;
          const inputData = inputBuffer.getChannelData(0);
          const pcmData = new Int16Array(inputData.length);
          for (let i = 0; i < inputData.length; i++) {
            pcmData[i] = Math.max(
              -32768,
              Math.min(32767, inputData[i] * 32767)
            );
          }
          const buffer = pcmData.buffer;
          wsRef.current.send(buffer); // Convert to base64 for display

          const encodedData = int16ToBase64(pcmData);
          console.log(encodedData); // Create proper chunk object for live streaming display

          const timestamp = new Date().toLocaleTimeString();
          const newChunk = {
            id: Date.now() + Math.random(),
            data: encodedData,
            timestamp,
            size: encodedData.length,
            type: "base64-pcm",
            rawSize: buffer.byteLength,
          };

          setLiveChunks((prev) => {
            const updated = [newChunk, ...prev];
            return updated.slice(0, 50);
          });
        }
      };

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
    if (isRecording) stopRecording();
    else {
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
  }, []); // ============================== // 📜 FETCH LOGS // ==============================

  const fetchLogs = async () => {
    try {
      setLoading(true);
      const res = await fetch("http://localhost:3001/api/logs");
      const data = await res.json();
      setLogs(data.logs || []);
      setError(null);
    } catch (err) {
      console.error("Error fetching logs:", err);
      setError("Failed to load logs.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const extractKeyFromPath = useCallback((fullKey) => {
    return fullKey.substring(
      fullKey.lastIndexOf("/") + 1,
      fullKey.lastIndexOf(".")
    );
  }, []);

  const handleClick = useCallback(
    async (fullKey) => {
      try {
        setSelectedLog(fullKey);
        setContentLoading(true);
        setLogContent("");
        setChunks([]);
        setShowChunks(false);
        setError(null);

        const key = extractKeyFromPath(fullKey);
        const res = await fetch(`http://localhost:3001/api/logs/${key}`);

        if (!res.ok) {
          throw new Error(`API error: ${res.status}`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let fullContent = "";
        let chunkCount = 0;
        const newChunks = [];

        while (true) {
          const { done, value } = await reader.read();

          if (done) break;

          const chunk = decoder.decode(value, { stream: true });
          fullContent += chunk;
          chunkCount++;

          const chunkInfo = {
            id: chunkCount,
            size: value.byteLength,
            content:
              chunk.substring(0, 200) + (chunk.length > 200 ? "..." : ""),
            timestamp: new Date().toLocaleTimeString(),
          };

          newChunks.push(chunkInfo);
          setChunks([...newChunks]);
          setLogContent(fullContent);

          if (contentRef.current) {
            contentRef.current.scrollTop = contentRef.current.scrollHeight;
          }
        }

        const finalChunk = decoder.decode();
        if (finalChunk) {
          fullContent += finalChunk;
          setLogContent(fullContent);
        }

        setContentLoading(false);
      } catch (err) {
        console.error("Error loading log content:", err);
        setLogContent("");
        setError("Failed to load log content.");
        setContentLoading(false);
      }
    },
    [extractKeyFromPath]
  ); // ============================== // 🖥️ UI // ==============================

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex flex-col md:flex-row p-4 gap-6">
            {/* LEFT PANEL: AUDIO STREAMING */}     {" "}
      <div className="w-full md:w-1/3 bg-white rounded-xl shadow-lg p-6">
               {" "}
        <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center gap-2">
                    <Mic className="w-5 h-5 text-blue-500" />          Audio
          Streaming        {" "}
        </h2>
                {/* Connection */}       {" "}
        <div className="flex items-center justify-between mb-4">
                    <span className="text-gray-600">Connection:</span>         {" "}
          <div className="flex items-center space-x-2">
                       {" "}
            {isConnected ? (
              <Wifi className="w-4 h-4 text-green-500" />
            ) : (
              <WifiOff className="w-4 h-4 text-red-500" />
            )}
                       {" "}
            <span className={isConnected ? "text-green-600" : "text-red-600"}>
                            {connectionStatus}           {" "}
            </span>
                     {" "}
          </div>
                 {" "}
        </div>
                {/* Buttons */}       {" "}
        <div className="grid grid-cols-2 gap-2 mb-4">
                   {" "}
          <button
            onClick={connectWebSocket}
            disabled={isConnected}
            className="py-2 px-4 bg-green-500 hover:bg-green-600 disabled:bg-gray-300 text-white rounded"
          >
                        Connect          {" "}
          </button>
                   {" "}
          <button
            onClick={disconnectWebSocket}
            disabled={!isConnected}
            className="py-2 px-4 bg-red-500 hover:bg-red-600 disabled:bg-gray-300 text-white rounded"
          >
                        Disconnect          {" "}
          </button>
                 {" "}
        </div>
                {/* Live Stream Controls */}       {" "}
        <div className="mb-4 space-y-2">
                   {" "}
          <button
            onClick={() => setShowLiveStream(!showLiveStream)}
            className="w-full py-2 px-4 bg-purple-500 hover:bg-purple-600 text-white rounded"
          >
                        {showLiveStream ? "Hide" : "Show"} Live Stream          {" "}
          </button>
                   {" "}
          {showLiveStream && (
            <div className="flex gap-2">
                           {" "}
              <button
                onClick={() => setLiveStreamPaused(!liveStreamPaused)}
                className={`flex-1 py-1 px-3 text-sm rounded ${
                  liveStreamPaused
                    ? "bg-green-500 hover:bg-green-600"
                    : "bg-yellow-500 hover:bg-yellow-600"
                } text-white`}
              >
                                {liveStreamPaused ? "Resume" : "Pause"}         
                   {" "}
              </button>
                           {" "}
              <button
                onClick={() => setLiveChunks([])}
                className="flex-1 py-1 px-3 text-sm bg-gray-500 hover:bg-gray-600 text-white rounded"
              >
                                Clear              {" "}
              </button>
                         {" "}
            </div>
          )}
                 {" "}
        </div>
                {/* Recording Control */}       {" "}
        <div className="text-center mb-4">
                   {" "}
          <button
            onClick={toggleRecording}
            disabled={!isConnected}
            className={`w-16 h-16 rounded-full flex items-center justify-center text-white disabled:opacity-40 ${
              isRecording
                ? "bg-red-500 hover:bg-red-600"
                : "bg-blue-500 hover:bg-blue-600"
            }`}
          >
                       {" "}
            {isRecording ? (
              <MicOff className="w-6 h-6" />
            ) : (
              <Mic className="w-6 h-6" />
            )}
                     {" "}
          </button>
                   {" "}
          <p className="mt-2 font-medium">
                        {isRecording ? "Recording..." : "Start Recording"}     
               {" "}
          </p>
                 {" "}
        </div>
                {/* Status Box */}       {" "}
        <div className="bg-gray-50 rounded p-3 text-sm">
                   {" "}
          <div className="flex justify-between">
                        <span>Status:</span>           {" "}
            <span className={isRecording ? "text-green-600" : "text-gray-500"}>
                            {isRecording ? "Streaming" : "Idle"}           {" "}
            </span>
                     {" "}
          </div>
                   {" "}
          <div className="flex justify-between mt-1">
                        <span>Server:</span>           {" "}
            <span className="text-gray-600">ws://localhost:3001</span>         {" "}
          </div>
                   {" "}
          <div className="flex justify-between mt-1">
                        <span>Live Chunks:</span>           {" "}
            <span className="text-blue-600">{liveChunks.length}</span>         {" "}
          </div>
                 {" "}
        </div>
                {/* Live Stream Panel */}       {" "}
        {showLiveStream && (
          <div className="mt-4 bg-gray-50 rounded-lg p-3 max-h-64 overflow-hidden">
                       {" "}
            <div className="flex items-center justify-between mb-2">
                           {" "}
              <h3 className="font-semibold text-gray-700">Live Stream</h3>     
                     {" "}
              <span
                className={`text-sm px-2 py-1 rounded ${
                  liveStreamPaused
                    ? "bg-yellow-100 text-yellow-800"
                    : "bg-green-100 text-green-800"
                }`}
              >
                                {liveStreamPaused ? "Paused" : "Live"}         
                   {" "}
              </span>
                         {" "}
            </div>
                       {" "}
            <div
              ref={liveStreamRef}
              className="space-y-1 overflow-y-auto max-h-48"
            >
                           {" "}
              {liveChunks.length === 0 ? (
                <p className="text-gray-500 text-sm text-center py-4">
                                    No live data received yet                {" "}
                </p>
              ) : (
                liveChunks.map((chunk) => (
                  <div
                    key={chunk.id}
                    className="text-xs bg-white border border-gray-200 rounded p-2"
                  >
                                       {" "}
                    <div className="flex justify-between items-center mb-1">
                                           {" "}
                      <span className="font-medium text-blue-600">
                                                {chunk.type}                   
                         {" "}
                      </span>
                                           {" "}
                      <span className="text-gray-500">{chunk.timestamp}</span> 
                                       {" "}
                    </div>
                                       {" "}
                    <div className="text-gray-600 mb-1">
                                           {" "}
                      <div className="flex justify-between">
                                               {" "}
                        <span>Encoded: {chunk.size} chars</span>               
                                <span>Raw: {chunk.rawSize} bytes</span>         
                                   {" "}
                      </div>
                                         {" "}
                    </div>
                                       {" "}
                    <div className="bg-gray-50 p-2 rounded border border-gray-200 max-h-16 overflow-y-auto">
                                           {" "}
                      <div className="font-mono text-xs text-gray-700 break-words">
                                                {chunk.data.substring(0, 200)} 
                                             {" "}
                        {chunk.data.length > 200 && (
                          <span className="text-blue-500">
                                                        ... (+
                            {chunk.data.length - 200} more chars)              
                                       {" "}
                          </span>
                        )}
                                             {" "}
                      </div>
                                         {" "}
                    </div>
                                       {" "}
                    <div className="mt-1 flex justify-end">
                                           {" "}
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(chunk.data);
                        }}
                        className="text-xs text-blue-500 hover:text-blue-700"
                      >
                                                Copy Full Data                  
                           {" "}
                      </button>
                                         {" "}
                    </div>
                                     {" "}
                  </div>
                ))
              )}
                         {" "}
            </div>
                     {" "}
          </div>
        )}
             {" "}
      </div>
            {/* RIGHT PANEL: LOGS */}     {" "}
      <div className="flex-1 bg-white rounded-xl shadow-lg p-6 overflow-hidden flex flex-col">
               {" "}
        <div className="flex items-center justify-between mb-4">
                   {" "}
          <h2 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                        <FileText className="w-5 h-5 text-indigo-500" />       
                Logs Viewer          {" "}
          </h2>
                   {" "}
          <div className="flex gap-2">
                       {" "}
            <button
              onClick={() => setShowFilters(!showFilters)}
              className="px-3 py-1 bg-gray-500 text-white rounded hover:bg-gray-600 flex items-center gap-1"
            >
                            <Filter className="w-4 h-4" />              Filters
                         {" "}
            </button>
                       {" "}
            <button
              onClick={fetchLogs}
              className="px-3 py-1 bg-blue-500 text-white rounded hover:bg-blue-600"
            >
                            Refresh            {" "}
            </button>
                     {" "}
          </div>
                 {" "}
        </div>
                {/* Filter Panel */}       {" "}
        {showFilters && (
          <div className="mb-4 p-4 bg-gray-50 rounded-lg border">
                       {" "}
            <div className="flex flex-col md:flex-row gap-4">
                            {/* Search Input */}             {" "}
              <div className="flex-1">
                               {" "}
                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Search Logs                {" "}
                </label>
                               {" "}
                <div className="relative">
                                   {" "}
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
                                   {" "}
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search by filename..."
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                                   {" "}
                  {searchTerm && (
                    <button
                      onClick={() => setSearchTerm("")}
                      className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    >
                                            <X className="w-4 h-4" />           
                             {" "}
                    </button>
                  )}
                                 {" "}
                </div>
                             {" "}
              </div>
                            {/* Filter Type */}             {" "}
              <div>
                               {" "}
                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Filter Type                {" "}
                </label>
                               {" "}
                <select
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                                    <option value="all">All Logs</option>       
                            <option value="recent">Recent (10)</option>         
                          <option value="errors">Errors Only</option>           
                     {" "}
                </select>
                             {" "}
              </div>
                            {/* Clear Filters */}             {" "}
              <div className="flex items-end">
                               {" "}
                <button
                  onClick={clearFilters}
                  className="px-4 py-2 bg-gray-500 text-white rounded hover:bg-gray-600"
                >
                                    Clear                {" "}
                </button>
                             {" "}
              </div>
                         {" "}
            </div>
                        {/* Filter Results Info */}           {" "}
            <div className="mt-2 text-sm text-gray-600">
                            Showing {filteredLogs.length} of {logs.length} logs
                            {searchTerm && ` matching "${searchTerm}"`}         
               {" "}
            </div>
                     {" "}
          </div>
        )}
                {/* Tabs */}       {" "}
        <div className="flex gap-2 mb-4 bg-gray-100 p-1 rounded-lg">
                   {" "}
          <button
            onClick={() => setShowChunks(false)}
            className={`px-4 py-2 rounded transition-colors font-medium ${
              !showChunks
                ? "bg-blue-500 text-white"
                : "text-gray-600 hover:bg-gray-200"
            }`}
          >
                        Full Content          {" "}
          </button>
                   {" "}
          <button
            onClick={() => setShowChunks(true)}
            className={`px-4 py-2 rounded transition-colors font-medium ${
              showChunks
                ? "bg-blue-500 text-white"
                : "text-gray-600 hover:bg-gray-200"
            }`}
          >
                        Chunks ({chunks.length})          {" "}
          </button>
                 {" "}
        </div>
               {" "}
        <div className="flex flex-col md:flex-row gap-6 flex-1 overflow-hidden">
                    {/* Logs List */}         {" "}
          <div className="w-full md:w-1/3 bg-gray-50 rounded-lg p-3 border overflow-hidden flex flex-col">
                       {" "}
            <ul className="space-y-2 overflow-y-auto">
                           {" "}
              {loading ? (
                <p className="text-gray-500">Loading logs...</p>
              ) : filteredLogs.length === 0 ? (
                <p className="text-gray-500">
                                   {" "}
                  {logs.length === 0
                    ? "No logs found."
                    : "No logs match your filters."}
                                 {" "}
                </p>
              ) : (
                filteredLogs.map((log) => (
                  <li
                    key={log.key}
                    onClick={() => handleClick(log.key)}
                    className={`p-2 rounded-lg border cursor-pointer transition-colors ${
                      selectedLog === log.key
                        ? "bg-blue-100 border-blue-300"
                        : "hover:bg-gray-100 border-gray-200"
                    }`}
                  >
                                       {" "}
                    <p className="text-sm text-gray-700 font-medium truncate">
                                            {log.key}                   {" "}
                    </p>
                                     {" "}
                  </li>
                ))
              )}
                         {" "}
            </ul>
                     {" "}
          </div>
                    {/* Log Details or Chunks */}         {" "}
          {!showChunks ? (
            <div className="flex-1 bg-gray-50 p-3 rounded-lg border overflow-y-auto font-mono text-sm whitespace-pre-wrap flex flex-col">
                           {" "}
              {error && (
                <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded text-red-700 text-sm">
                                    {error}               {" "}
                </div>
              )}
                           {" "}
              <div ref={contentRef} className="flex-1 overflow-y-auto">
                               {" "}
                {contentLoading ? (
                  <div className="flex items-center justify-center h-full text-gray-500">
                                       {" "}
                    <div className="text-center">
                                           {" "}
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto mb-2"></div>
                                            <p>Streaming content...</p>         
                               {" "}
                    </div>
                                     {" "}
                  </div>
                ) : selectedLog ? (
                  logContent || "No content available."
                ) : (
                  <div className="flex items-center justify-center h-full text-gray-500">
                                        <p>Select a log to view its details.</p>
                                     {" "}
                  </div>
                )}
                             {" "}
              </div>
                         {" "}
            </div>
          ) : (
            /* Chunks View */
            <div className="flex-1 bg-gray-50 p-3 rounded-lg border overflow-y-auto flex flex-col">
                           {" "}
              <h3 className="font-semibold text-gray-800 mb-2">
                                Streamed Chunks              {" "}
              </h3>
                           {" "}
              <div className="flex-1 space-y-2 overflow-y-auto">
                               {" "}
                {chunks.length === 0 ? (
                  <p className="text-gray-500 text-center py-8">
                                        No chunks received yet.                
                     {" "}
                  </p>
                ) : (
                  chunks.map((chunk) => (
                    <div
                      key={chunk.id}
                      className="bg-white border border-gray-200 rounded p-2 hover:bg-gray-50 transition-colors"
                    >
                                           {" "}
                      <div className="flex items-center justify-between mb-1">
                                               {" "}
                        <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-1 rounded">
                                                    Chunk #{chunk.id}           
                                     {" "}
                        </span>
                                               {" "}
                        <div className="flex gap-2 text-xs text-gray-500">
                                                   {" "}
                          <span>{chunk.size} bytes</span>                       
                            <span>{chunk.timestamp}</span>                     
                           {" "}
                        </div>
                                             {" "}
                      </div>
                                           {" "}
                      <div className="text-xs font-mono text-gray-600 bg-gray-50 p-2 rounded border border-gray-200 break-words max-h-20 overflow-y-auto">
                                                {chunk.content}                 
                           {" "}
                      </div>
                                         {" "}
                    </div>
                  ))
                )}
                             {" "}
              </div>
                           {" "}
              {contentLoading && (
                <div className="mt-2 p-2 bg-blue-50 border border-blue-200 rounded text-blue-700 text-xs flex items-center gap-2">
                                   {" "}
                  <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-blue-500"></div>
                                    <span>Streaming in progress...</span>       
                         {" "}
                </div>
              )}
                         {" "}
            </div>
          )}
                 {" "}
        </div>
             {" "}
      </div>
         {" "}
    </div>
  );
}
