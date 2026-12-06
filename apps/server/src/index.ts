import { buildApp } from './app.js';
import { loadEnv } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './db/connection.js';
import { attachWebSocketServer } from './ws/wsServer.js';

async function main() {
  const env = loadEnv();
  await connectDatabase(env.MONGODB_URI);

  let getOnline = () => 0;
  let isOnline = (_id: string) => false;

  const app = await buildApp({
    googleClientId: env.GOOGLE_CLIENT_ID,
    jwtSecret: env.JWT_SECRET,
    corsOrigin: env.CORS_ORIGIN,
    getOnlineCount: () => getOnline(),
    isUserOnline: (id) => isOnline(id)
  });

  const wsHub = attachWebSocketServer(app);
  getOnline = wsHub.getOnlineCount;
  isOnline = wsHub.isUserOnline;

  const address = await app.listen({ port: env.PORT, host: '0.0.0.0' });
  console.log(`[deadshot-oss-server] listening on ${address}`);

  const shutdown = async () => {
    wsHub.close();
    await app.close();
    await disconnectDatabase();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
