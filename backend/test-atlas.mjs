import dns from 'dns';
import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();
dns.setServers(['8.8.8.8', '1.1.1.1', '8.8.4.4']);

const uri = process.env.MONGODB_URI || 'mongodb://shrishailmededar:shrishail12@ac-ih5k6ot-shard-00-00.jplmrvg.mongodb.net:27017,ac-ih5k6ot-shard-00-01.jplmrvg.mongodb.net:27017,ac-ih5k6ot-shard-00-02.jplmrvg.mongodb.net:27017/smartattendance?ssl=true&replicaSet=atlas-6dix99-shard-0&authSource=admin&appName=Cluster0';

console.log('Testing connection to:', uri.replace(/:([^:@]+)@/, ':****@'));

try {
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 15000,
    tls: true,
    tlsAllowInvalidCertificates: true,
    tlsAllowInvalidHostnames: true,
  });
  console.log('✅ CONNECTED SUCCESSFULLY! Host:', mongoose.connection.host);
  console.log('Database name:', mongoose.connection.name);
  const usersCount = await mongoose.connection.db.collection('users').countDocuments();
  console.log('Users in database:', usersCount);
  await mongoose.disconnect();
  process.exit(0);
} catch (e) {
  console.error('❌ CONNECTION ERROR:', e.message);
  process.exit(1);
}
