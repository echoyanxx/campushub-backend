import { app } from './app';
import { connectToDatabase } from './config/database';
import { getEnv } from './config/env';

const { PORT } = getEnv();

const startServer = async (): Promise<void> => {
  try {
    await connectToDatabase();
    app.listen(PORT, '0.0.0.0', (): void => {
      console.log(`[campushub-backend] listening on port ${PORT}`);
    });
  } catch {
    console.error('[campushub-backend] Unable to connect to MongoDB. Check MONGODB_URI.');
    process.exitCode = 1;
  }
};

void startServer();
