import { useEffect, useState } from 'react';
import Dashboard from './pages/Dashboard';
import IDE from './pages/IDE';

export default function App() {
  const [hash, setHash] = useState(window.location.hash);

  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  const m = hash.match(/^#\/ide\/(.+)$/);
  return m ? <IDE key={m[1]} workspaceId={m[1]} /> : <Dashboard />;
}