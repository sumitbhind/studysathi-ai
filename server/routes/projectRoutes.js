const express = require('express');
const { protect } = require('../middlewares/authMiddleware');
const {
    createProject,
    getProjects,
    getProjectDetails,
    createTask,
    updateTaskStatus,
} = require('../controllers/projectController');

const router = express.Router();

router.use(protect);
router.post('/', createProject);
router.get('/', getProjects);
router.get('/:projectId', getProjectDetails);
router.post('/:projectId/tasks', createTask);
router.patch('/tasks/:taskId/status', updateTaskStatus);

module.exports = router;