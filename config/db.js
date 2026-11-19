import mongoose from 'mongoose';

const connectDB = async () => {
  const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/vopro_portal';
  
  try {
    const conn = await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 2500
    });
    console.log(`[VoPro DB] MongoDB Connected to live instance: ${conn.connection.host}/${conn.connection.name}`);
    return conn;
  } catch (error) {
    console.warn(`[VoPro DB] Live MongoDB connection failed (${error.message}). Checking in-memory fallback...`);
    try {
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      const mongoServer = await MongoMemoryServer.create();
      const memoryUri = mongoServer.getUri();
      const conn = await mongoose.connect(memoryUri);
      console.log(`[VoPro DB] In-Memory MongoDB Connected successfully: ${memoryUri}`);
      global.__MONGO_MEMORY_SERVER__ = mongoServer;
      return conn;
    } catch (memError) {
      console.error(`[VoPro DB] Fatal Error: Could not connect to MongoDB or start in-memory fallback: ${memError.message}`);
      throw memError;
    }
  }
};

export default connectDB;
