const axios = require('axios');
const FormData = require('form-data');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

const ensureOwnedProject = (projectId, userId) => prisma.project.findFirst({
    where: { id: projectId, ownerId: userId },
});

exports.uploadProjectDoc = async (req, res) => {
    try {
        const { projectId } = req.params;
        if (!req.file) return res.status(400).json({ message: 'Please upload a PDF file.' });

        const project = await ensureOwnedProject(projectId, req.user.id);
        if (!project) return res.status(404).json({ message: 'Project not found.' });

        const formData = new FormData();
        formData.append('projectId', projectId);
        formData.append('file', req.file.buffer, {
            filename: req.file.originalname,
            contentType: req.file.mimetype,
        });

        const aiResponse = await axios.post(`${AI_SERVICE_URL}/ingest`, formData, {
            headers: { ...formData.getHeaders() },
            maxBodyLength: Infinity,
        });

        return res.status(200).json({
            message: 'Document indexed successfully',
            data: aiResponse.data,
        });
    } catch (error) {
        console.error('RAG Ingestion Error:', error.response?.data || error.message);
        return res.status(500).json({ message: 'Failed to process document in AI service.' });
    }
};

exports.askProjectAssistant = async (req, res) => {
    try {
        const { projectId } = req.params;
        const { question } = req.body;
        if (!question) return res.status(400).json({ message: 'Question is required.' });
        if (!(await ensureOwnedProject(projectId, req.user.id))) {
            return res.status(404).json({ message: 'Project not found.' });
        }

        const aiResponse = await axios.post(`${AI_SERVICE_URL}/ask`, {
            projectId,
            question,
        });

        return res.status(200).json(aiResponse.data);
    } catch (error) {
        console.error('RAG Query Error:', error.response?.data || error.message);
        return res.status(500).json({ message: 'AI Assistant failed to respond.' });
    }
};

exports.generateAndSaveTasks = async (req, res) => {
    try {
        const { projectId } = req.params;
        const { featurePrompt } = req.body;
        if (!featurePrompt) return res.status(400).json({ message: 'Feature prompt is required.' });
        if (!(await ensureOwnedProject(projectId, req.user.id))) {
            return res.status(404).json({ message: 'Project not found.' });
        }

        const aiResponse = await axios.post(`${AI_SERVICE_URL}/generate-tasks`, {
            projectId,
            featurePrompt,
        });

        const generatedTasks = aiResponse.data.tasks || [];
        if (generatedTasks.length === 0) {
            return res.status(400).json({ message: 'No tasks could be generated.' });
        }

        const tasksToInsert = generatedTasks.map((task) => ({
            title: task.title,
            description: task.description,
            acceptanceCriteria: task.acceptanceCriteria || [],
            priority: ['LOW', 'MEDIUM', 'HIGH'].includes(task.priority?.toUpperCase())
                ? task.priority.toUpperCase()
                : 'MEDIUM',
            storyPoints: Number(task.storyPoints) || 1,
            isAiGenerated: true,
            projectId,
        }));

        await prisma.task.createMany({ data: tasksToInsert });

        const allTasks = await prisma.task.findMany({
            where: { projectId },
            orderBy: { createdAt: 'desc' },
        });

        return res.status(201).json({
            message: `${tasksToInsert.length} AI tasks generated and saved.`,
            tasks: allTasks,
        });
    } catch (error) {
        console.error('AI Task Generation Error:', error.response?.data || error.message);
        return res.status(500).json({ message: 'Failed to generate tasks.' });
    }
};

exports.runStudyTool = async (req, res) => {
    try {
        const { projectId } = req.params;
        const { action, topic } = req.body;
        if (!['summary', 'quiz', 'flashcards'].includes(action)) {
            return res.status(400).json({ message: 'Invalid study tool' });
        }
        if (!(await ensureOwnedProject(projectId, req.user.id))) {
            return res.status(404).json({ message: 'Subject not found.' });
        }
        const aiResponse = await axios.post(`${AI_SERVICE_URL}/study-tools`, { projectId, action, topic });
        return res.json(aiResponse.data);
    } catch (error) {
        console.error('Study Tool Error:', error.response?.data || error.message);
        return res.status(500).json({ message: 'Study tool failed to respond.' });
    }
};
