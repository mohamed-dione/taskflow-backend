const User = require('../models/user.model');
const jwt = require('jsonwebtoken');

const getJwtSecret = () => {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET est absent de la configuration');
  }

  return process.env.JWT_SECRET;
};

const createToken = (user) => jwt.sign(
  { userId: user._id, role: user.role },
  getJwtSecret(),
  { expiresIn: '1d' }
);

const normalizeEmail = (email) =>
  typeof email === 'string' ? email.trim().toLowerCase() : '';

const validEmail = (email) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

// Inscription
exports.register = async (req, res) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const email = normalizeEmail(req.body.email);
    const password = req.body.password;

    if (!name || !email || !password) {
      return res.status(400).json({
        message: 'Tous les champs sont obligatoires'
      });
    }

    if (name.length < 2) {
      return res.status(400).json({
        message: 'Le nom doit contenir au moins 2 caractères'
      });
    }

    if (!validEmail(email)) {
      return res.status(400).json({
        message: 'Adresse e-mail invalide'
      });
    }

    if (typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({
        message: 'Le mot de passe doit contenir au moins 6 caractères'
      });
    }

    const existingUser = await User.findOne({ email });

    if (existingUser) {
      return res.status(409).json({
        message: 'Cette adresse e-mail est déjà utilisée'
      });
    }

    const user = await User.create({ name, email, password });
    const token = createToken(user);

    return res.status(201).json({
      message: 'Inscription réussie',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: 'Cette adresse e-mail est déjà utilisée'
      });
    }

    console.error('Erreur inscription :', error.message);
    return res.status(500).json({ message: 'Erreur serveur' });
  }
};

// Connexion
exports.login = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const password = req.body.password;

    if (!email || typeof password !== 'string' || !password) {
      return res.status(400).json({
        message: 'Adresse e-mail et mot de passe obligatoires'
      });
    }

    if (!validEmail(email)) {
      return res.status(400).json({ message: 'Adresse e-mail invalide' });
    }

    const user = await User.findOne({ email });

    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({
        message: 'Email ou mot de passe incorrect'
      });
    }

    const token = createToken(user);

    return res.status(200).json({
      message: 'Connexion réussie',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    console.error('Erreur connexion :', error.message);
    return res.status(500).json({ message: 'Erreur serveur' });
  }
};
