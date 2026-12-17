const mongoose = require('mongoose');
const User = require('../models/user.model');
const Project = require('../models/project.model');
const Task = require('../models/task.model');

const currentUserId = (req) =>
  String(req.user?.userId || req.user?.id || req.user?._id || req.userId || '');

const validId = (id) => mongoose.isValidObjectId(id);

const handleError = (res, error) => {
  if (error.code === 11000) {
    return res.status(409).json({ message: 'Cette adresse e-mail est déjà utilisée' });
  }

  if (error.name === 'ValidationError' || error.name === 'CastError') {
    return res.status(400).json({ message: error.message });
  }

  console.error('Erreur utilisateur :', error.message);
  return res.status(500).json({ message: 'Erreur serveur' });
};

// [Admin] Lister les utilisateurs
exports.getAllUsers = async (req, res) => {
  try {
    const users = await User.find().select('-password');
    return res.status(200).json(users);
  } catch (error) {
    return handleError(res, error);
  }
};

// [Admin] Consulter un utilisateur
exports.getUserById = async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({ message: 'Identifiant utilisateur invalide' });
    }

    const user = await User.findById(req.params.id).select('-password');

    if (!user) {
      return res.status(404).json({ message: 'Utilisateur non trouvé' });
    }

    return res.status(200).json(user);
  } catch (error) {
    return handleError(res, error);
  }
};

// [Admin] Modifier le rôle
exports.updateUserRole = async (req, res) => {
  try {
    const { role } = req.body;

    if (!validId(req.params.id)) {
      return res.status(400).json({ message: 'Identifiant utilisateur invalide' });
    }

    if (!['USER', 'ADMIN'].includes(role)) {
      return res.status(400).json({ message: 'Rôle invalide' });
    }

    const target = await User.findById(req.params.id);

    if (!target) {
      return res.status(404).json({ message: 'Utilisateur non trouvé' });
    }

    if (target.role === 'ADMIN' && role !== 'ADMIN') {
      const adminCount = await User.countDocuments({ role: 'ADMIN' });

      if (adminCount <= 1) {
        return res.status(409).json({
          message: 'Impossible de rétrograder le dernier administrateur'
        });
      }
    }

    target.role = role;
    await target.save();

    const user = await User.findById(target._id).select('-password');

    return res.status(200).json({
      message: 'Rôle mis à jour avec succès',
      user
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// [Admin] Supprimer un utilisateur sans laisser de références orphelines
exports.deleteUser = async (req, res) => {
  try {
    const targetId = req.params.id;

    if (!validId(targetId)) {
      return res.status(400).json({ message: 'Identifiant utilisateur invalide' });
    }

    if (targetId === currentUserId(req)) {
      return res.status(409).json({
        message: 'Vous ne pouvez pas supprimer votre propre compte depuis cette route'
      });
    }

    const target = await User.findById(targetId);

    if (!target) {
      return res.status(404).json({ message: 'Utilisateur non trouvé' });
    }

    if (target.role === 'ADMIN') {
      const adminCount = await User.countDocuments({ role: 'ADMIN' });

      if (adminCount <= 1) {
        return res.status(409).json({
          message: 'Impossible de supprimer le dernier administrateur'
        });
      }
    }

    const [ownedProjects, memberProjects, assignedTasks] = await Promise.all([
      Project.countDocuments({ owner: target._id }),
      Project.countDocuments({ members: target._id }),
      Task.countDocuments({ assignedTo: target._id })
    ]);

    if (ownedProjects || memberProjects || assignedTasks) {
      return res.status(409).json({
        message: 'Suppression impossible : cet utilisateur est encore lié à des projets ou des tâches.',
        dependencies: {
          ownedProjects,
          memberProjects,
          assignedTasks
        }
      });
    }

    await User.findByIdAndDelete(target._id);

    return res.status(200).json({ message: 'Utilisateur supprimé avec succès' });
  } catch (error) {
    return handleError(res, error);
  }
};

// Profil de l'utilisateur connecté
exports.getMe = async (req, res) => {
  try {
    const id = currentUserId(req);

    if (!validId(id)) {
      return res.status(401).json({ message: 'Utilisateur non authentifié' });
    }

    const user = await User.findById(id).select('-password');

    if (!user) {
      return res.status(404).json({ message: 'Utilisateur introuvable' });
    }

    return res.status(200).json(user);
  } catch (error) {
    return handleError(res, error);
  }
};

// Modification du profil personnel
exports.updateMe = async (req, res) => {
  try {
    const id = currentUserId(req);

    if (!validId(id)) {
      return res.status(401).json({ message: 'Utilisateur non authentifié' });
    }

    const { name, email } = req.body;
    const updates = {};

    if (name !== undefined) {
      const cleanName = String(name).trim();

      if (cleanName.length < 2) {
        return res.status(400).json({
          message: 'Le nom doit contenir au moins 2 caractères'
        });
      }

      updates.name = cleanName;
    }

    if (email !== undefined) {
      const cleanEmail = String(email).trim().toLowerCase();

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return res.status(400).json({ message: 'Adresse e-mail invalide' });
      }

      const taken = await User.findOne({
        email: cleanEmail,
        _id: { $ne: id }
      });

      if (taken) {
        return res.status(409).json({
          message: 'Cette adresse e-mail est déjà utilisée'
        });
      }

      updates.email = cleanEmail;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: 'Aucune modification fournie' });
    }

    const user = await User.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true
    }).select('-password');

    if (!user) {
      return res.status(404).json({ message: 'Utilisateur introuvable' });
    }

    return res.status(200).json(user);
  } catch (error) {
    return handleError(res, error);
  }
};
