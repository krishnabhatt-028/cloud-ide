export const USER = { name: 'Krishna Bhatt', first: 'Krishna', initials: 'KB' };

export const LIMITS = {
  workspaces: 50,
  executions: 500,
  storageBytes: 50 * 1024 * 1024, // 50 MB
};

export const LINKS = {
  github: 'https://github.com/krishnabhatt-028/cloud-ide',
  docs: 'https://github.com/krishnabhatt-028/cloud-ide#readme',
};
// Peers find each other through a signaling server.
// Same-browser tabs work without one. For two devices, use a server that is running.
// To run your own locally:  PORT=4444 node node_modules/y-webrtc/bin/server.js
// then use ['ws://localhost:4444'] here.
export const SIGNALING = ['wss://signaling.yjs.dev'];