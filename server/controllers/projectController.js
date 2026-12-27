const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const getOwnedProject = (projectId, userId) => prisma.project.findFirst({
    where: { id: projectId, ownerId: userId },
});

exports.createProject = async (req, res) => {
    try {
        const { name, description, examDate } = req.body;
        if (!name?.trim()) return res.status(400).json({ message: 'Subject name is required' });
        const project = await prisma.project.create({
            data: {
                name: name.trim(),
                description,
                examDate: examDate ? new Date(examDate) : null,
                ownerId: req.user.id,
            },
        });
        res.status(201).json(project);
    } catch (error) {
        res.status(500).json({ message: 'Failed to create project', error: error.message });
    }
};

exports.updateProject = async (req, res) => {
    try {
        const { projectId } = req.params;
        const { name, description, examDate } = req.body;
        if (!name?.trim()) return res.status(400).json({ message: 'Subject name is required' });
        if (!(await getOwnedProject(projectId, req.user.id))) {
            return res.status(404).json({ message: 'Subject not found' });
        }

        const project = await prisma.project.update({
            where: { id: projectId },
            data: {
                name: name.trim(),
                description: description || null,
                examDate: examDate ? new Date(examDate) : null,
            },
        });
        res.json(project);
    } catch (error) {
        res.status(500).json({ message: 'Failed to update subject' });
    }
};

exports.deleteProject = async (req, res) => {
    try {
        const { projectId } = req.params;
        if (!(await getOwnedProject(projectId, req.user.id))) {
            return res.status(404).json({ message: 'Subject not found' });
        }
        await prisma.project.delete({ where: { id: projectId } });
        res.status(204).send();
    } catch (error) {
        res.status(500).json({ message: 'Failed to delete subject' });
    }
};

exports.getProjects = async (req, res) => {
    try {
        const projects = await prisma.project.findMany({
            where: { ownerId: req.user.id },
            include: { _count: { select: { tasks: true } } },
            orderBy: { createdAt: 'desc' },
        });
        res.json(projects);
    } catch (error) {
        res.status(500).json({ message: 'Failed to fetch projects' });
    }
};

exports.getProjectDetails = async (req, res) => {
    try {
        const { projectId } = req.params;
        const project = await prisma.project.findFirst({
            where: { id: projectId, ownerId: req.user.id },
            include: {
                tasks: { orderBy: { createdAt: 'desc' } },
            },
        });
        if (!project) return res.status(404).json({ message: 'Project not found' });
        res.json(project);
    } catch (error) {
        res.status(500).json({ message: 'Failed to fetch project details' });
    }
};

exports.createTask = async (req, res) => {
    try {
        const { projectId } = req.params;
        const { title, description, priority, storyPoints, dueDate } = req.body;
        if (!title?.trim()) return res.status(400).json({ message: 'Task title is required' });
        if (!(await getOwnedProject(projectId, req.user.id))) {
            return res.status(404).json({ message: 'Project not found' });
        }
        const task = await prisma.task.create({
            data: {
                title,
                description,
                priority: priority || 'MEDIUM',
                storyPoints: Number(storyPoints) || 1,
                dueDate: dueDate ? new Date(dueDate) : null,
                projectId,
            },
        });
        res.status(201).json(task);
    } catch (error) {
        res.status(500).json({ message: 'Failed to create task' });
    }
};

exports.updateTask = async (req, res) => {
    try {
        const { taskId } = req.params;
        const { title, description, priority, storyPoints, dueDate } = req.body;
        if (!title?.trim()) return res.status(400).json({ message: 'Study item title is required' });
        const task = await prisma.task.findFirst({
            where: { id: taskId, project: { ownerId: req.user.id } },
        });
        if (!task) return res.status(404).json({ message: 'Study item not found' });

        const updated = await prisma.task.update({
            where: { id: taskId },
            data: {
                title: title.trim(),
                description: description || null,
                priority: ['LOW', 'MEDIUM', 'HIGH'].includes(priority) ? priority : 'MEDIUM',
                storyPoints: Number(storyPoints) || 1,
                dueDate: dueDate ? new Date(dueDate) : null,
            },
        });
        res.json(updated);
    } catch (error) {
        res.status(500).json({ message: 'Failed to update study item' });
    }
};

exports.deleteTask = async (req, res) => {
    try {
        const { taskId } = req.params;
        const task = await prisma.task.findFirst({
            where: { id: taskId, project: { ownerId: req.user.id } },
        });
        if (!task) return res.status(404).json({ message: 'Study item not found' });
        await prisma.task.delete({ where: { id: taskId } });
        res.status(204).send();
    } catch (error) {
        res.status(500).json({ message: 'Failed to delete study item' });
    }
};

exports.updateTaskStatus = async (req, res) => {
    try {
        const { taskId } = req.params;
        const { status } = req.body;
        if (!['TODO', 'IN_PROGRESS', 'DONE'].includes(status)) {
            return res.status(400).json({ message: 'Invalid task status' });
        }
        const task = await prisma.task.findFirst({
            where: { id: taskId, project: { ownerId: req.user.id } },
        });
        if (!task) return res.status(404).json({ message: 'Task not found' });
        const updated = await prisma.task.update({
            where: { id: taskId },
            data: { status },
        });
        res.json(updated);
    } catch (error) {
        res.status(500).json({ message: 'Failed to update task status' });
    }
};
