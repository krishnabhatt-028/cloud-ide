export default function Tabs({ openFiles, activePath, onSelect, onClose }) {
  return (
    <div className="tabs">
      {openFiles.map((path) => (
        <div
          key={path}
          className={'tab' + (path === activePath ? ' active' : '')}
          onClick={() => onSelect(path)}
          title={path}
        >
          <span>{path.split('/').pop()}</span>
          <button
            onClick={(e) => {
              e.stopPropagation(); // don't also select the tab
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