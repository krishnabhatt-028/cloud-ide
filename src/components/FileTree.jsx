import { Tree } from 'react-arborist';
import { useEffect, useMemo, useState } from 'react';
import { buildTree } from '../lib/fs';

function Node({ node, style, dragHandle }) {
  return (
    <div
      ref={dragHandle}
      style={style}
      className={'node' + (node.isSelected ? ' selected' : '')}
      onClick={() => node.isInternal && node.toggle()}
    >
      <span>{node.isInternal ? (node.isOpen ? '📂' : '📁') : '📄'}</span>{' '}
      {node.data.name}
    </div>
  );
}


export default function FileTree({ files, activePath, onOpen }) {
  const data = useMemo(() => buildTree(files), [files]);
  const [height, setHeight] = useState(window.innerHeight - 140);

  useEffect(() => {
    const onResize = () => setHeight(window.innerHeight - 140);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return (
    <Tree
      data={data}
      width={240}
      height={height}
      rowHeight={28}
      indent={16}
      openByDefault
      disableDrag
      disableDrop
      selection={activePath ?? undefined}
      onActivate={(node) => node.isLeaf && onOpen(node.id)}
    >
      {Node}
    </Tree>
  );
}