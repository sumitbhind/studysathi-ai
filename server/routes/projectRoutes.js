const express = require('express');
const { protect } = require('../middlewares/authMiddleware');
const {
    createProject,
    getProjects,
    getProjectDetails,
    updateProject,
    deleteProject,
    createTask,
    updateTask,
    deleteTask,
    updateTaskStatus,
} = require('../controllers/projectController');

const router = express.Router();

router.use(protect);
router.post('/', createProject);
router.get('/', getProjects);
router.get('/:projectId', getProjectDetails);
router.patch('/:projectId', updateProject);
router.delete('/:projectId', deleteProject);
router.post('/:projectId/tasks', createTask);
router.patch('/tasks/:taskId', updateTask);
router.delete('/tasks/:taskId', deleteTask);
router.patch('/tasks/:taskId/status', updateTaskStatus);

module.exports = router;
