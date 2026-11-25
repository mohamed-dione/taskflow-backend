const mongoose = require('mongoose');
const Project = require('../models/project.model');
const Task = require('../models/task.model');

exports.getStats = async (req, res) => {
  try {
    const rawUserId =
      req.user?.userId ||
      req.user?.id ||
      req.user?._id;

    const isAdmin =
      String(req.user?.role || '').toUpperCase() === 'ADMIN';

    if (!isAdmin && !mongoose.Types.ObjectId.isValid(String(rawUserId || ''))) {
      return res.status(401).json({
        message: 'Identifiant utilisateur absent ou invalide.'
      });
    }

    const userId = isAdmin
      ? null
      : new mongoose.Types.ObjectId(String(rawUserId));

    // Recherche des projets accessibles à l'utilisateur
    const projectFilter = isAdmin
      ? {}
      : {
          $or: [
            { owner: userId },
            { members: userId }
          ]
        };

    const projects = await Project.find(projectFilter).lean();

    const projectIds = projects.map(project => project._id);

    // Recherche des tâches liées aux projets
    const tasks = projectIds.length
      ? await Task.find({
          project: { $in: projectIds }
        })
          .sort({ createdAt: -1 })
          .lean()
      : [];

    const byStatus = {
      TODO: 0,
      IN_PROGRESS: 0,
      DONE: 0
    };

    const byPriority = {
      LOW: 0,
      MEDIUM: 0,
      HIGH: 0
    };

    for (const task of tasks) {
      const status = String(task.status || '').toUpperCase();
      const priority = String(task.priority || '').toUpperCase();

      if (Object.prototype.hasOwnProperty.call(byStatus, status)) {
        byStatus[status]++;
      }

      if (Object.prototype.hasOwnProperty.call(byPriority, priority)) {
        byPriority[priority]++;
      }
    }

    const totalTasks = tasks.length;
    const now = new Date();

    const overdue = tasks.filter(task =>
      task.dueDate &&
      new Date(task.dueDate) < now &&
      String(task.status).toUpperCase() !== 'DONE'
    ).length;

    const completionRate = totalTasks
      ? Math.round((byStatus.DONE / totalTasks) * 100)
      : 0;

    const projectNames = new Map(
      projects.map(project => [
        String(project._id),
        project.name
      ])
    );

    const recentTasks = tasks.slice(0, 5).map(task => ({
      ...task,
      projectName: projectNames.get(String(task.project)) || ''
    }));

    const byProject = projects.map(project => {
      const projectTasks = tasks.filter(
        task => String(task.project) === String(project._id)
      );

      return {
        _id: project._id,
        name: project.name,
        total: projectTasks.length,
        done: projectTasks.filter(
          task => String(task.status).toUpperCase() === 'DONE'
        ).length
      };
    });

    return res.status(200).json({
      totalProjects: projects.length,
      projects: projects.length,
      totalTasks,
      tasks: totalTasks,
      total: totalTasks,
      doneTasks: byStatus.DONE,
      done: byStatus.DONE,
      inProgressTasks: byStatus.IN_PROGRESS,
      inProgress: byStatus.IN_PROGRESS,
      todoTasks: byStatus.TODO,
      overdueTasks: overdue,
      overdue,
      completionRate,
      byStatus,
      tasksByStatus: byStatus,
      byPriority,
      recentTasks,
      byProject,
      data: {
        totalProjects: projects.length,
        totalTasks,
        byStatus,
        byPriority,
        overdue,
        completionRate,
        recentTasks,
        byProject
      }
    });
  } catch (error) {
    console.error('Erreur dashboard statistiques :', error);

    return res.status(500).json({
      message: 'Erreur serveur',
      error: error.message
    });
  }
};
