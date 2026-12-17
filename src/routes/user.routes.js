const express = require('express');
const router = express.Router();

const userController = require('../controllers/user.controller');
const {
  verifyToken,
  verifyAdmin
} = require('../middlewars/auth.middleware');

// Toutes les routes nécessitent une authentification
router.use(verifyToken);

// Profil personnel : accessible à l'utilisateur connecté
router.get('/me', userController.getMe);
router.patch('/me', userController.updateMe);

// Routes réservées aux administrateurs
router.get('/', verifyAdmin, userController.getAllUsers);
router.get('/:id', verifyAdmin, userController.getUserById);
router.patch('/:id/role', verifyAdmin, userController.updateUserRole);
router.delete('/:id', verifyAdmin, userController.deleteUser);

module.exports = router;
