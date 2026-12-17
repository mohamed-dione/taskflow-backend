const mongoose = require('mongoose');
const Project = require('../models/project.model');
const Task = require('../models/task.model');
const User = require('../models/user.model');

const uid = (req) => String(
  req.user?.userId || req.user?.id || req.user?._id || req.userId || ''
);

const isAdmin = (req) =>
  String(req.user?.role || '').toUpperCase() === 'ADMIN';

const ownerId = (project) => String(
  project.owner?._id || project.owner || ''
);

const memberIds = (project) =>
  (project.members || []).map((member) =>
    String(member?._id || member)
  );

const canAccess = (project, req) =>
  isAdmin(req) ||
  ownerId(project) === uid(req) ||
  memberIds(project).includes(uid(req));

const canManage = (project, req) =>
  isAdmin(req) || ownerId(project) === uid(req);

const fail = (res, error) => {
  if (
    error.name === 'ValidationError' ||
    error.name === 'CastError'
  ) {
    return res.status(400).json({
      message: error.message
    });
  }

  console.error('[ProjectController]', error);

  return res.status(500).json({
    message: 'Une erreur interne est survenue'
  });
};

// Créer un projet
exports.createProject = async (req, res) => {
  try {
    const userId = uid(req);

    if (!userId || !mongoose.isValidObjectId(userId)) {
      return res.status(401).json({
        message: 'Utilisateur non identifié'
      });
    }

    const { name, description } = req.body || {};

    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({
        message: 'Le nom du projet est obligatoire et doit être un texte'
      });
    }

    if (
      description !== undefined &&
      description !== null &&
      typeof description !== 'string'
    ) {
      return res.status(400).json({
        message: 'La description du projet doit être un texte'
      });
    }

    const project = await Project.create({
      name: name.trim(),
      description,
      owner: userId,
      members: []
    });

    const result = await Project.findById(project._id)
      .populate('owner', 'name email')
      .populate('members', 'name email');

    return res.status(201).json({
      message: 'Projet créé avec succès',
      project: result
    });
  } catch (error) {
    return fail(res, error);
  }
};

// Liste des projets : recherche, filtres, tri et pagination
exports.getProjects = async (req, res) => {
  try {
    const userId = uid(req);

    if (!isAdmin(req) &&
        (!userId || !mongoose.isValidObjectId(userId))) {
      return res.status(401).json({
        message: 'Utilisateur non identifié'
      });
    }

    const pageValue =
      req.query.page === undefined ? 1 : Number(req.query.page);

    const limitValue =
      req.query.limit === undefined ? 8 : Number(req.query.limit);

    if (
      !Number.isSafeInteger(pageValue) ||
      pageValue < 1 ||
      !Number.isSafeInteger(limitValue) ||
      limitValue < 1
    ) {
      return res.status(400).json({
        message: 'Paramètres de pagination invalides'
      });
    }

    const page = pageValue;
    const limit = Math.min(limitValue, 100);

    const query = {};

    // Accès réservé aux projets de l'utilisateur
    if (!isAdmin(req)) {
      query.$or = [
        { owner: userId },
        { members: userId }
      ];
    }

    // Recherche par nom ou description
    if (req.query.search) {
      const search = String(req.query.search)
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

      query.$and = [
        {
          $or: [
            { name: { $regex: search, $options: 'i' } },
            { description: { $regex: search, $options: 'i' } }
          ]
        }
      ];
    }

    // Tri sécurisé
    const allowedFields = [
      'name',
      'createdAt',
      'updatedAt'
    ];

    const sortBy = allowedFields.includes(req.query.sortBy)
      ? req.query.sortBy
      : 'createdAt';

    const sortOrder = req.query.order === 'asc' ? 1 : -1;

    const [projects, total] = await Promise.all([
      Project.find(query)
        .populate('owner', 'name email')
        .populate('members', 'name email')
        .sort({ [sortBy]: sortOrder })
        .skip((page - 1) * limit)
        .limit(limit),

      Project.countDocuments(query)
    ]);

    const pages = Math.max(1, Math.ceil(total / limit));

    return res.status(200).json({
      projects,
      total,
      page,
      limit,
      totalPages: pages,
      pagination: {
        total,
        page,
        limit,
        pages
      }
    });
  } catch (error) {
    return fail(res, error);
  }
};

// Récupérer un projet
exports.getProjectById = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: 'Identifiant du projet invalide'
      });
    }

    const project = await Project.findById(req.params.id)
      .populate('owner', 'name email')
      .populate('members', 'name email');

    if (!project) {
      return res.status(404).json({
        message: 'Projet non trouvé'
      });
    }

    if (!canAccess(project, req)) {
      return res.status(403).json({
        message: 'Accès refusé à ce projet'
      });
    }

    return res.status(200).json(project);
  } catch (error) {
    return fail(res, error);
  }
};

// Modifier un projet
exports.updateProject = async (req, res) => {
  try {
    const { name, description } = req.body || {};

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: 'Identifiant du projet invalide'
      });
    }

    const project = await Project.findById(req.params.id);

    if (!project) {
      return res.status(404).json({
        message: 'Projet non trouvé'
      });
    }

    if (!canManage(project, req)) {
      return res.status(403).json({
        message: 'Seul le propriétaire ou un administrateur peut modifier ce projet'
      });
    }

    if (name !== undefined) {
      if (typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({
          message: 'Le nom du projet est obligatoire et doit être un texte'
        });
      }
      project.name = name.trim();
    }

    if (
      description !== undefined &&
      description !== null &&
      typeof description !== 'string'
    ) {
      return res.status(400).json({
        message: 'La description du projet doit être un texte'
      });
    }

    if (description !== undefined) {
      project.description = description;
    }

    await project.save();

    await project.populate('owner', 'name email');
    await project.populate('members', 'name email');

    return res.status(200).json({
      message: 'Projet mis à jour avec succès',
      project
    });
  } catch (error) {
    return fail(res, error);
  }
};

// Supprimer un projet et ses tâches
exports.deleteProject = async (req, res) => {
  let session;

  try {
    session = await mongoose.startSession();
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: 'Identifiant du projet invalide'
      });
    }

    let notFound = false;
    let forbidden = false;

    await session.withTransaction(async () => {
      const project = await Project.findById(req.params.id)
        .session(session);

      if (!project) {
        notFound = true;
        return;
      }

      if (!canManage(project, req)) {
        forbidden = true;
        return;
      }

      await Task.deleteMany(
        { project: project._id },
        { session }
      );

      await Project.deleteOne(
        { _id: project._id },
        { session }
      );
    });

    if (notFound) {
      return res.status(404).json({
        message: 'Projet non trouvé'
      });
    }

    if (forbidden) {
      return res.status(403).json({
        message: 'Suppression non autorisée'
      });
    }

    return res.status(200).json({
      message: 'Projet et ses tâches supprimés avec succès'
    });
  } catch (error) {
    return fail(res, error);
  } finally {
    if (session) {
      await session.endSession();
    }
  }
};

// Ajouter un membre par identifiant MongoDB ou adresse e-mail
exports.addProjectMember = async (req, res) => {
  try {
    const { userId, email } = req.body || {};
    const identifier = String(userId || email || '').trim();

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: 'Identifiant du projet invalide'
      });
    }

    if (!identifier) {
      return res.status(400).json({
        message: 'Veuillez fournir un identifiant ou un e-mail'
      });
    }

    const project = await Project.findById(req.params.id);

    if (!project) {
      return res.status(404).json({
        message: 'Projet non trouvé'
      });
    }

    if (!canManage(project, req)) {
      return res.status(403).json({
        message: 'Seul le propriétaire ou un administrateur peut ajouter un membre'
      });
    }

    const user = mongoose.isValidObjectId(identifier)
      ? await User.findById(identifier)
      : await User.findOne({
          email: identifier.toLowerCase()
        });

    if (!user) {
      return res.status(404).json({
        message: 'Utilisateur introuvable'
      });
    }

    if (ownerId(project) === String(user._id)) {
      return res.status(400).json({
        message: 'Le propriétaire est déjà associé au projet'
      });
    }

    const alreadyMember = memberIds(project).includes(
      String(user._id)
    );

    if (alreadyMember) {
      return res.status(409).json({
        message: 'Cet utilisateur est déjà membre du projet'
      });
    }

    project.members.addToSet(user._id);
    await project.save();

    await project.populate('owner', 'name email');
    await project.populate('members', 'name email');

    return res.status(200).json({
      message: 'Membre ajouté avec succès',
      project
    });

  } catch (error) {
    return fail(res, error);
  }
};


// Récupérer le propriétaire et tous les membres sans doublons
exports.getProjectMembers = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: 'Identifiant du projet invalide'
      });
    }

    const project = await Project.findById(req.params.id)
      .populate('owner', 'name email')
      .populate('members', 'name email');

    if (!project) {
      return res.status(404).json({
        message: 'Projet non trouvé'
      });
    }

    if (!canAccess(project, req)) {
      return res.status(403).json({
        message: 'Accès refusé à ce projet'
      });
    }

    const members = [
      project.owner,
      ...project.members
    ].filter(Boolean);

    const uniqueMembers = [
      ...new Map(
        members.map(member => [
          String(member._id),
          member
        ])
      ).values()
    ];

    return res.status(200).json(uniqueMembers);
  } catch (error) {
    return fail(res, error);
  }
};

// Retirer un membre
exports.removeProjectMember = async (req, res) => {
  try {
    const { id, userId } = req.params;

    if (
      !mongoose.isValidObjectId(id) ||
      !mongoose.isValidObjectId(userId)
    ) {
      return res.status(400).json({
        message: 'Identifiant invalide'
      });
    }

    const project = await Project.findById(id);

    if (!project) {
      return res.status(404).json({
        message: 'Projet non trouvé'
      });
    }

    if (!canManage(project, req)) {
      return res.status(403).json({
        message: 'Action non autorisée'
      });
    }

    if (ownerId(project) === String(userId)) {
      return res.status(400).json({
        message: 'Impossible de retirer le propriétaire'
      });
    }

    project.members.pull(userId);
    await project.save();

    const updated = await Project.findById(id)
      .populate('owner', 'name email')
      .populate('members', 'name email');

    return res.status(200).json({
      message: 'Membre retiré avec succès',
      project: updated
    });
  } catch (error) {
    return fail(res, error);
  }
};

