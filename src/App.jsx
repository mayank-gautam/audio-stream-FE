import React, { useState, useEffect } from 'react';
import AudioStreamingPanel from './components/AudioStreaming/AudioStreamingPanel';
import LogsViewer from './components/LogsViewer/LogsViewer';
import { useWebSocket } from './hooks/useWebSocket';
import { useAudioRecording } from './hooks/useAudioRecording';
import { useLogs } from './hooks/useLogs';
import { useFilters } from './hooks/useFilters';

export default function App() {
  const [showLiveStream, setShowLiveStream] = useState(false);

  // Custom hooks
  const {
    isConnected,
    connectionStatus,
    liveChunks,
    liveStreamPaused,
    wsRef,
    connectWebSocket,
    disconnectWebSocket,
    addLiveChunk,
    clearLiveChunks,
    toggleLiveStreamPause,
  } = useWebSocket();

  const { isRecording, startRecording, stopRecording } = useAudioRecording(
    wsRef,
    addLiveChunk
  );

  const {
    logs,
    selectedLog,
    logContent,
    chunks,
    loading,
    contentLoading,
    error,
    fetchLogs,
    loadLogContent,
  } = useLogs();

  const {
    filteredLogs,
    searchTerm,
    filterType,
    showFilters,
    setSearchTerm,
    setFilterType,
    setShowFilters,
    clearFilters,
  } = useFilters(logs);

  // Event handlers
  const handleToggleRecording = () => {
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

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopRecording();
      disconnectWebSocket();
    };
  }, [stopRecording, disconnectWebSocket]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex flex-col md:flex-row p-4 gap-6">
      <AudioStreamingPanel
        isRecording={isRecording}
        isConnected={isConnected}
        connectionStatus={connectionStatus}
        liveChunks={liveChunks}
        showLiveStream={showLiveStream}
        liveStreamPaused={liveStreamPaused}
        onConnect={connectWebSocket}
        onDisconnect={disconnectWebSocket}
        onToggleRecording={handleToggleRecording}
        onToggleLiveStream={() => setShowLiveStream(!showLiveStream)}
        onToggleLiveStreamPause={toggleLiveStreamPause}
        onClearLiveChunks={clearLiveChunks}
      />

      <LogsViewer
        logs={logs}
        filteredLogs={filteredLogs}
        selectedLog={selectedLog}
        logContent={logContent}
        chunks={chunks}
        loading={loading}
        contentLoading={contentLoading}
        error={error}
        searchTerm={searchTerm}
        filterType={filterType}
        showFilters={showFilters}
        onFetchLogs={fetchLogs}
        onLoadLogContent={loadLogContent}
        onSearchChange={setSearchTerm}
        onFilterTypeChange={setFilterType}
        onToggleFilters={() => setShowFilters(!showFilters)}
        onClearFilters={clearFilters}
      />
    </div>
  );
}
