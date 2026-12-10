require('dotenv').config({
  path: require('path').resolve(__dirname, '.env')
});

const app = require('./app');
const connectDB = require('./config/db');

const PORT = process.env.PORT || 10000;

const API_URL = process.env.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`;
const FRONTEND_URL = 'https://taskflow-front-pearl.vercel.app';

async function startServer() {
  try {
    await connectDB();

    const server = app.listen(PORT, () => {
      console.log(`🚀 TaskFlow API démarrée sur le port ${PORT}`);
      console.log(`🌐 API : ${API_URL}`);
      console.log(`📚 Documentation : /api-docs`);
      console.log(`🔌Port : ${PORT}`);
      console.log(`🌐 Frontend Vercel : ${FRONTEND_URL}`);
    });

    server.on('error', (error) => {
      console.error('❌ Erreur du serveur HTTP :', error.message);
      process.exitCode = 1;
    });
  } catch (error) {
    console.error('❌ Échec du démarrage :', error.message);
    process.exitCode = 1;
  }
}

startServer();
