const jwt = require('jsonwebtoken');

const verifyToken = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      message: 'Accès refusé. Token manquant ou invalide.'
    });
  }

  const secret = process.env.JWT_SECRET;

  if (!secret) {
    console.error('JWT_SECRET absent de la configuration');
    return res.status(500).json({
      message: 'Configuration d’authentification indisponible'
    });
  }

  const token = authHeader.slice(7).trim();

  if (!token) {
    return res.status(401).json({ message: 'Token manquant ou invalide.' });
  }

  try {
    req.user = jwt.verify(token, secret);
    return next();
  } catch (error) {
    console.error('Erreur de vérification JWT :', error.name);

    return res.status(401).json({
      message: 'Token expiré ou invalide.'
    });
  }
};

const verifyAdmin = (req, res, next) => {
  const role = String(req.user?.role || '').toUpperCase();

  if (role === 'ADMIN') {
    return next();
  }

  return res.status(403).json({
    message: 'Accès interdit. Rôle Administrateur requis.'
  });
};

module.exports = { verifyToken, verifyAdmin };
