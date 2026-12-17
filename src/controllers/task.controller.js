const mongoose = require('mongoose');
const Task = require('../models/task.model');
const Project = require('../models/project.model');
const User = require('../models/user.model');

const STATUS = ['TODO', 'IN_PROGRESS', 'DONE'];
const PRIORITY = ['LOW', 'MEDIUM', 'HIGH'];
const FIELDS = ['title', 'description', 'status', 'priority', 'dueDate', 'assignedTo'];

const uid = (req) => String(req.user?.userId || req.user?.id || req.user?._id || req.userId || '');
const isAdmin = (req) =>
  String(req.user?.role || '').toUpperCase() === 'ADMIN';
const idOf = (v) => String(v && typeof v === 'object' && v._id ? v._id : v || '');
const memberIds = (p) => (p.members || []).map((m) => idOf(m.user || m));
const ownerId = (p) => idOf(p.owner || p.createdBy || p.manager || p.responsible);
const isInProject = (p, userId) => ownerId(p) === String(userId) || memberIds(p).includes(String(userId));
const canAccess = (p, req) => isAdmin(req) || isInProject(p, uid(req));
const pick = (b) => {
  const data = Object.fromEntries(
    FIELDS
      .filter((key) => b[key] !== undefined)
      .map((key) => [key, b[key]])
  );

  // Une valeur vide doit supprimer la date ou l'affectation.
  if (data.dueDate === '') data.dueDate = null;
  if (data.assignedTo === '') data.assignedTo = null;

  return data;
};

const fail = (res, e) => {
  if (e?.name === 'ValidationError' || e?.name === 'CastError') {
    return res.status(400).json({ message: e.message });
  }

  console.error('[TaskController]', e);

  return res.status(500).json({
    message: 'Une erreur interne est survenue'
  });
};

async function validate(b, project, partial) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) {
    return 'Données de tâche invalides';
  }

  if (!partial || b.title !== undefined) {
    if (
      typeof b.title !== 'string' ||
      b.title.trim().length < 2
    ) {
      return 'Le titre doit contenir au moins 2 caractères';
    }
  }

  if (b.description !== undefined && typeof b.description !== 'string') {
    return 'La description doit être une chaîne de caractères';
  }

  if (
    b.status !== undefined &&
    (typeof b.status !== 'string' || !STATUS.includes(b.status))
  ) {
    return 'Statut invalide (TODO, IN_PROGRESS ou DONE)';
  }

  if (
    b.priority !== undefined &&
    (typeof b.priority !== 'string' || !PRIORITY.includes(b.priority))
  ) {
    return 'Priorité invalide (LOW, MEDIUM ou HIGH)';
  }

  if (b.dueDate !== undefined && b.dueDate !== null && b.dueDate !== '') {
    const date = new Date(b.dueDate);

    if (Number.isNaN(date.getTime())) {
      return 'Date limite invalide';
    }
  }

  if (b.assignedTo !== undefined && b.assignedTo !== null && b.assignedTo !== '') {
    if (
      typeof b.assignedTo !== 'string' ||
      !mongoose.isValidObjectId(b.assignedTo)
    ) {
      return 'Identifiant du membre invalide';
    }

    const userExists = await User.exists({ _id: b.assignedTo });

    if (!userExists) {
      return 'Utilisateur assigné introuvable';
    }

    if (project && !isInProject(project, b.assignedTo)) {
      return 'La tâche ne peut être assignée qu’à un membre du projet';
    }
  }

  return null;
}

async function loadProject(req, res, projectId) {
  if (!mongoose.isValidObjectId(projectId)) { res.status(400).json({ message: 'Projet invalide ou manquant' }); return null; }
  const project = await Project.findById(projectId);
  if (!project) { res.status(404).json({ message: 'Projet non trouvé' }); return null; }
  if (!canAccess(project, req)) { res.status(403).json({ message: 'Accès refusé à ce projet' }); return null; }
  return project;
}

async function loadTask(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400).json({ message: 'Identifiant invalide' });
    return null;
  }

  const task = await Task.findById(req.params.id);

  if (!task) {
    res.status(404).json({ message: 'Tâche non trouvée' });
    return null;
  }

  if (!task.project) {
    res.status(404).json({ message: 'Projet associé à cette tâche introuvable' });
    return null;
  }

  const project = await Project.findById(task.project);

  if (!project) {
    res.status(404).json({ message: 'Projet associé à cette tâche introuvable' });
    return null;
  }

  if (!canAccess(project, req)) {
    res.status(403).json({ message: 'Accès refusé à ce projet' });
    return null;
  }

  return { task, project };
}

// Liste filtrée, recherchée, triée et paginée
async function list(req, res, base) {
  const { status, priority, assignedTo, search, sortBy, order } = req.query;

  if (status && !STATUS.includes(status)) {
    return res.status(400).json({ message: 'Filtre de statut invalide' });
  }

  if (priority && !PRIORITY.includes(priority)) {
    return res.status(400).json({ message: 'Filtre de priorité invalide' });
  }

  if (assignedTo && !mongoose.isValidObjectId(assignedTo)) {
    return res.status(400).json({ message: 'Identifiant du membre invalide' });
  }

  const pageValue = req.query.page === undefined ? 1 : Number(req.query.page);
  const limitValue = req.query.limit === undefined ? 10 : Number(req.query.limit);

  if (
    !Number.isSafeInteger(pageValue) || pageValue < 1 ||
    !Number.isSafeInteger(limitValue) || limitValue < 1
  ) {
    return res.status(400).json({ message: 'Paramètres de pagination invalides' });
  }

  const page = pageValue;
  const limit = Math.min(limitValue, 100);
  const query = { ...base };

  if (status) query.status = status;
  if (priority) query.priority = priority;
  if (assignedTo) query.assignedTo = assignedTo;

  if (search) {
    query.title = {
      $regex: String(search).slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
      $options: 'i'
    };
  }

  const field = ['createdAt', 'dueDate', 'priority', 'status', 'title'].includes(sortBy)
    ? sortBy
    : 'createdAt';

  const sort = { [field]: order === 'asc' ? 1 : -1 };

  const [tasks, total] = await Promise.all([
    Task.find(query)
      .populate('assignedTo', 'name email')
      .populate('project', 'name')
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit),
    Task.countDocuments(query)
  ]);

  const pages = Math.max(1, Math.ceil(total / limit));

  return res.status(200).json({
    tasks,
    total,
    page,
    limit,
    totalPages: pages,
    pagination: { total, page, limit, pages }
  });
}

async function create(req, res, projectId) {
  const project = await loadProject(req, res, projectId);
  if (!project) return;

  const body = req.body || {};
  const error = await validate(body, project, false);

  if (error) {
    return res.status(400).json({ message: error });
  }

  const created = await Task.create({
    ...pick(body),
    project: project._id
  });

  const task = await Task.findById(created._id)
    .populate('assignedTo', 'name email')
    .populate('project', 'name');

  return res.status(201).json({
    message: 'Tâche créée avec succès',
    task
  });
}

exports.createTask = async (req, res) => {
  try {
    const body = req.body || {};
    await create(
      req,
      res,
      req.params.projectId || req.params.id || body.project || body.projectId
    );
  } catch (e) {
    fail(res, e);
  }
};
exports.createTaskForProject = async (req, res) => {
  try {
    const body = req.body || {};
    await create(
      req,
      res,
      req.params.id || req.params.projectId || body.project || body.projectId
    );
  } catch (e) {
    fail(res, e);
  }
};

exports.getTasksByProject = async (req, res) => {
  try {
    const project = await loadProject(req, res, req.params.id || req.params.projectId || req.query.projectId);
    if (!project) return;
    return await list(req, res, { project: project._id });
  } catch (e) { fail(res, e); }
};

exports.getTasks = async (req, res) => {
  try {
    const base = {};
    const requestedProject = req.query.project;

    if (requestedProject && !mongoose.isValidObjectId(requestedProject)) {
      return res.status(400).json({ message: 'Identifiant de projet invalide' });
    }

    if (isAdmin(req)) {
      if (requestedProject) {
        const projectExists = await Project.exists({ _id: requestedProject });

        if (!projectExists) {
          return res.status(404).json({ message: 'Projet non trouvé' });
        }

        base.project = requestedProject;
      }
    } else {
      const userId = uid(req);

      if (!mongoose.isValidObjectId(userId)) {
        return res.status(401).json({ message: 'Utilisateur non authentifié' });
      }

      const projectFilter = {
        $or: [
          { owner: userId },
          { members: userId }
        ]
      };

      if (requestedProject) {
        const accessibleProject = await Project.exists({
          _id: requestedProject,
          ...projectFilter
        });

        if (!accessibleProject) {
          return res.status(403).json({ message: 'Accès refusé à ce projet' });
        }

        base.project = requestedProject;
      } else {
        const projectIds = await Project.distinct('_id', projectFilter);
        base.project = { $in: projectIds };
      }
    }

    return await list(req, res, base);
  } catch (e) {
    fail(res, e);
  }
};

exports.getTaskById = async (req, res) => {
  try {
    const found = await loadTask(req, res);
    if (!found) return;
    const task = await Task.findById(found.task._id).populate('assignedTo', 'name email').populate('project', 'name');
    return res.status(200).json(task);
  } catch (e) { fail(res, e); }
};

exports.updateTask = async (req, res) => {
  try {
    const found = await loadTask(req, res);
    if (!found) return;

    const body = req.body || {};

    if (!FIELDS.some((field) => body[field] !== undefined)) {
      return res.status(400).json({
        message: 'Aucune donnée valide à modifier'
      });
    }

    const error = await validate(body, found.project, true);

    if (error) {
      return res.status(400).json({ message: error });
    }

    const task = await Task.findByIdAndUpdate(
      found.task._id,
      pick(body),
      { new: true, runValidators: true }
    )
      .populate('assignedTo', 'name email')
      .populate('project', 'name');

    return res.status(200).json({
      message: 'Tâche mise à jour avec succès',
      task
    });
  } catch (e) {
    fail(res, e);
  }
};

exports.deleteTask = async (req, res) => {
  try {
    const found = await loadTask(req, res);
    if (!found) return;
    await Task.findByIdAndDelete(found.task._id);
    return res.status(200).json({ message: 'Tâche supprimée avec succès' });
  } catch (e) { fail(res, e); }
}
