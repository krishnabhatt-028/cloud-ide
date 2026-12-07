import { useState } from 'react';
import { templates } from '../templates';

export default function NewWorkspaceModal({ initialTemplate = 'javascript', onCreate, onClose }) {
  const [name, setName] = useState('');
  const [tpl, setTpl] = useState(initialTemplate);

  function submit(e) {
    e.preventDefault();
    onCreate(name.trim() || 'Untitled project', tpl);
  }

  return (
    <div className="d-overlay" onClick={onClose}>
      <form className="d-modal" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h3>New workspace</h3>
        <input
          className="d-input"
          autoFocus
          placeholder="Workspace name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <div className="d-pick">
          {Object.entries(templates).map(([key, t]) => (
            <button
              type="button"
              key={key}
              className={'d-pick-item' + (tpl === key ? ' on' : '')}
              onClick={() => setTpl(key)}
            >
              <span className="d-badge" style={{ background: t.color }}>{t.badge}</span>
              <span>{t.label}</span>
            </button>
          ))}
        </div>
        <div className="d-modal-actions">
          <button type="button" className="d-btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="d-btn primary">Create</button>
        </div>
      </form>
    </div>
  );
}