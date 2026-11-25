const express = require('express');
const router = express.Router();

const projectController = require('../controllers/project.controller');
const taskController = require('../controllers/task.controller');
const { verifyToken } = require('../middlewars/auth.middleware');

// Toutes les routes nécessitent une authentification
router.use(verifyToken);

// Création et consultation des projets
router.post('/', projectController.createProject);
router.get('/', projectController.getProjects);

// Gestion des tâches d'un projet
router.get('/:id/tasks', taskController.getTasksByProject);
router.post('/:id/tasks', taskController.createTaskForProject);

// Gestion des membres d'un projet
router.post('/:id/members', projectController.addProjectMember);
router.get('/:id/members', projectController.getProjectMembers);
router.delete('/:id/members/:userId', projectController.removeProjectMember);

// Modification et suppression des projets
router.patch('/:id', projectController.updateProject);
router.delete('/:id', projectController.deleteProject);

// Consultation d'un projet par son identifiant
router.get('/:id', projectController.getProjectById);

module.exports = router;
