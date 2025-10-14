import { useEffect, useState } from "react";

function Users() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedLog, setSelectedLog] = useState(null);
  const [logContent, setLogContent] = useState("");

  useEffect(() => {
    fetch("http://localhost:3001/api/logs")
      .then((res) => res.json())
      .then((data) => {
        setLogs(data.logs || []);
        setLoading(false);
      })
      .catch((err) => {
        console.error("Error fetching logs:", err);
        setLoading(false);
      });
  }, []);

  const handleClick = async (fullKey) => {
    try {
      setSelectedLog(fullKey);
      setLogContent("Loading...");

      const key = fullKey.substring(
        fullKey.lastIndexOf("/") + 1,
        fullKey.lastIndexOf(".")
      );

      const res = await fetch(`http://localhost:3001/api/logs/${key}`);
      if (!res.ok) throw new Error(`API error: ${res.status}`);

      const data = await res.text();
      setLogContent(data);
    } catch (err) {
      setLogContent("Error loading log content.");
      console.error("Error calling API:", err);
    }
  };

  if (loading)
    return (
      <div className="flex items-center justify-center h-screen text-gray-500 text-lg">
        Loading logs...
      </div>
    );

  return (
    <div className="flex flex-col md:flex-row gap-6 p-6">
      {/* Sidebar list */}
      <div className="w-full md:w-1/3 bg-white shadow rounded-xl p-4 border border-gray-100">
        <h2 className="text-xl font-semibold mb-4 text-gray-800">Log Files</h2>
        <ul className="space-y-2 max-h-[75vh] overflow-y-auto">
          {logs.length === 0 ? (
            <p className="text-gray-500">No logs found.</p>
          ) : (
            logs.map((log) => (
              <li
                key={log.key}
                onClick={() => handleClick(log.key)}
                className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                  selectedLog === log.key
                    ? "bg-blue-100 border-blue-300"
                    : "hover:bg-gray-50 border-gray-200"
                }`}
              >
                <p className="text-sm text-gray-700 font-medium truncate">
                  {log.key}
                </p>
              </li>
            ))
          )}
        </ul>
      </div>

      {/* Log content viewer */}
      <div className="flex-1 bg-white shadow rounded-xl p-4 border border-gray-100">
        <h2 className="text-xl font-semibold mb-4 text-gray-800">
          Log Details
        </h2>
        <div className="bg-gray-50 p-4 rounded-lg border border-gray-200 h-[75vh] overflow-y-auto text-sm font-mono whitespace-pre-wrap text-gray-700">
          {selectedLog ? logContent : "Select a log to view its details."}
        </div>
      </div>
    </div>
  );
}

export default Users;
