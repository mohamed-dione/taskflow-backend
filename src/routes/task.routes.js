const express = require('express');
const router = express.Router();

const { verifyToken } = require('../middlewars/auth.middleware');
const taskController = require('../controllers/task.controller');

router.use(verifyToken);

// Créer une tâche avec un projet fourni dans le corps
router.post('/', taskController.createTask);

// Consulter les tâches
router.get('/', taskController.getTasks);
router.get('/:id', taskController.getTaskById);

// Modifier une tâche
router.put('/:id', taskController.updateTask);
router.patch('/:id', taskController.updateTask);

// Supprimer une tâche
router.delete('/:id', taskController.deleteTask);

module.exports = router;
