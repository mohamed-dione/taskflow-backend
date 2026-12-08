const mongoose = require('mongoose');

const connectDB = async () => {
  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI est absent de la configuration.');
  }

  await mongoose.connect(process.env.MONGO_URI, {
    dbName: 'taskflow',
    serverSelectionTimeoutMS: 10000
  });

  console.log('MongoDB connecté avec succès à la base taskflow');
};

module.exports = connectDB;
