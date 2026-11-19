import express from 'express';
import {
  getInternalNotes,
  createInternalNote,
  amendInternalNote,
  deleteInternalNote
} from '../controllers/internalNoteController.js';
import { protect, requireVoProStaff } from '../middleware/auth.js';

const router = express.Router();

// Strict server-side access control: only VoPro staff can touch internal notes
router.use(protect);
router.use(requireVoProStaff);

router.get('/', getInternalNotes);
router.post('/', createInternalNote);
router.put('/:id', amendInternalNote);
router.delete('/:id', deleteInternalNote);

export default router;
