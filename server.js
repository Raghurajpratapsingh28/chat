const express = require('express');
const WebSocket = require('ws');
const http = require('http');
const path = require('path');
const os = require('os');

const app = express();
const server = http.createServer(app);

// Serve static files
app.use(express.static(path.join(__dirname)));

// Create WebSocket server
const wss = new WebSocket.Server({ server });

// Store connected clients
const clients = new Map();
let messageHistory = [];

// Get local IP address
function getLocalIP() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return 'localhost';
}

// WebSocket connection handling
wss.on('connection', (ws, req) => {
  const clientIP = req.socket.remoteAddress;
  const clientId = Date.now() + Math.random();
  
  console.log(`New client connected: ${clientIP} (ID: ${clientId})`);
  
  // Store client info
  clients.set(clientId, {
    ws: ws,
    ip: clientIP,
    username: `User_${clientId.toString().slice(-4)}`,
    connectedAt: new Date()
  });

  // Send welcome message and message history
  ws.send(JSON.stringify({
    type: 'welcome',
    clientId: clientId,
    messageHistory: messageHistory.slice(-50), // Last 50 messages
    connectedUsers: Array.from(clients.values()).map(client => ({
      id: clientId,
      username: client.username,
      ip: client.ip
    }))
  }));

  // Broadcast new user joined
  broadcast({
    type: 'user_joined',
    username: clients.get(clientId).username,
    ip: clientIP,
    timestamp: new Date().toISOString()
  }, clientId);

  // Handle incoming messages
  ws.on('message', (data) => {
    try {
      const message = JSON.parse(data);
      
      switch (message.type) {
        case 'chat_message':
          handleChatMessage(clientId, message);
          break;
        case 'username_change':
          handleUsernameChange(clientId, message);
          break;
        case 'ping':
          ws.send(JSON.stringify({ type: 'pong' }));
          break;
      }
    } catch (error) {
      console.error('Error parsing message:', error);
    }
  });

  // Handle client disconnect
  ws.on('close', () => {
    const client = clients.get(clientId);
    if (client) {
      console.log(`Client disconnected: ${client.username} (${client.ip})`);
      
      // Broadcast user left
      broadcast({
        type: 'user_left',
        username: client.username,
        ip: client.ip,
        timestamp: new Date().toISOString()
      }, clientId);
      
      clients.delete(clientId);
    }
  });

  // Handle errors
  ws.on('error', (error) => {
    console.error('WebSocket error:', error);
    clients.delete(clientId);
  });
});

function handleChatMessage(clientId, message) {
  const client = clients.get(clientId);
  if (!client) return;

  const chatMessage = {
    type: 'chat_message',
    id: Date.now() + Math.random(),
    username: client.username,
    message: message.message,
    timestamp: new Date().toISOString(),
    ip: client.ip
  };

  // Store in history
  messageHistory.push(chatMessage);
  
  // Keep only last 100 messages
  if (messageHistory.length > 100) {
    messageHistory = messageHistory.slice(-100);
  }

  // Broadcast to all clients
  broadcast(chatMessage);
  
  console.log(`Message from ${client.username}: ${message.message}`);
}

function handleUsernameChange(clientId, message) {
  const client = clients.get(clientId);
  if (!client) return;

  const oldUsername = client.username;
  client.username = message.username || `User_${clientId.toString().slice(-4)}`;

  // Broadcast username change
  broadcast({
    type: 'username_changed',
    oldUsername: oldUsername,
    newUsername: client.username,
    ip: client.ip,
    timestamp: new Date().toISOString()
  });

  console.log(`Username changed: ${oldUsername} -> ${client.username}`);
}

function broadcast(message, excludeClientId = null) {
  const messageStr = JSON.stringify(message);
  
  clients.forEach((client, clientId) => {
    if (clientId !== excludeClientId && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(messageStr);
    }
  });
}

// Start server
const PORT = process.env.PORT || 3000;
const HOST = '0.0.0.0'; // Listen on all interfaces

server.listen(PORT, HOST, () => {
  const localIP = getLocalIP();
  console.log('🚀 TCP Chat Server Started!');
  console.log(`📡 Server running on:`);
  console.log(`   Local:   http://localhost:${PORT}`);
  console.log(`   Network: http://${localIP}:${PORT}`);
  console.log(`\n📱 Students can connect using: http://${localIP}:${PORT}`);
  console.log(`\n💡 This demonstrates TCP/IP networking concepts:`);
  console.log(`   - WebSocket connections over TCP`);
  console.log(`   - Real-time bidirectional communication`);
  console.log(`   - Network discovery and local IP addressing`);
  console.log(`   - Client-server architecture`);
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down server...');
  server.close(() => {
    console.log('✅ Server closed');
    process.exit(0);
  });
});
