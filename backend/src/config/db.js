import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import dns from 'dns';

let mongod = null;

export const connectDB = async () => {
  try {
    try {
      dns.setServers(['8.8.8.8', '1.1.1.1', '8.8.4.4']);
    } catch (e) {
      console.warn('Could not set custom DNS servers:', e.message);
    }

    if (!process.env.MONGODB_URI) {
      throw new Error('MONGODB_URI is not set in .env');
    }

    console.log('Connecting to MongoDB Atlas...');
    const conn = await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 30000,
      socketTimeoutMS: 45000,
      connectTimeoutMS: 30000,
      tls: true,
      tlsAllowInvalidCertificates: true,
      tlsAllowInvalidHostnames: true,
    });
    console.log(`MongoDB Connected (Atlas): ${conn.connection.host}`);

  } catch (error) {
    console.warn(`MongoDB Atlas FAILED: ${error.message}`);
    console.warn('⚠️  Your IP may not be whitelisted in Atlas Network Access.');
    console.warn('   Go to: https://cloud.mongodb.com → Network Access → Add IP → Allow from Anywhere (0.0.0.0/0)');
    console.log('Falling back to in-memory MongoDB (no persistent data)...');

    try {
      mongod = await MongoMemoryServer.create();
      const uri = mongod.getUri();
      await mongoose.connect(uri);
      console.log('MongoDB Connected (Memory - Atlas IP not whitelisted)');
    } catch (memErr) {
      console.error('MongoMemoryServer also failed:', memErr.message);
      throw error;
    }
  }
};
