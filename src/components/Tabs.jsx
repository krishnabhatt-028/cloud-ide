// Tabs displays the open files and highlights the active file.
export default function Tabs({ openFiles, activePath, onSelect, onClose }) {
  return (
    <div className="tabs">
      {/* Render one tab for each open file path. */}
      {openFiles.map((path) => (
        <div
          key={path}
          // Add the active class when this file is selected.
          className={'tab' + (path === activePath ? ' active' : '')}
          // Select the file when its tab is clicked.
          onClick={() => onSelect(path)}
          title={path}
        >
          {/* Show only the file name, not the full path. */}
          <span>{path.split('/').pop()}</span>
          <button
            onClick={(e) => {
              e.stopPropagation(); // don't also select the tab
              // Close this file's tab.
              onClose(path);
            }}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}