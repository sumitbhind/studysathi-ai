const express = require('express');
const multer = require('multer');
const { protect } = require('../middlewares/authMiddleware');
const aiController = require('../controllers/aiController');

const router = express.Router();

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (file.mimetype === 'application/pdf') cb(null, true);
        else cb(new Error('Only PDF files are allowed!'), false);
    },
});

router.use(protect);
router.post('/:projectId/upload-doc', upload.single('file'), aiController.uploadProjectDoc);
router.post('/:projectId/ask', aiController.askProjectAssistant);
router.post('/:projectId/generate-tasks', aiController.generateAndSaveTasks);
router.post('/:projectId/study-tools', aiController.runStudyTool);

module.exports = router;
