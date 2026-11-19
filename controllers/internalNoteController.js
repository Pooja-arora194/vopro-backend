import InternalNote from '../models/InternalNote.js';
import Company from '../models/Company.js';
import User from '../models/User.js';
import { logActivity } from '../utils/activityLogger.js';

// @desc    Get internal private notes (scoped by company or across accounts for authorized staff)
// @route   GET /api/internal-notes?companyId=xyz&category=Escalation&search=terms
// @access  Private (VoPro Admin Only - STRICT 403 for Customer)
export const getInternalNotes = async (req, res) => {
  try {
    // Back-end server-level check: strictly forbid customer accounts
    if (req.user.role !== 'admin' && req.user.role !== 'super_admin') {
      return res.status(403).json({
        success: false,
        message: 'Security Violation: Internal notes are strictly restricted to VoPro authorized personnel.'
      });
    }

    const { companyId, category, search } = req.query;
    const query = {};

    if (companyId && companyId !== 'All') {
      query.company = companyId;
    }

    if (category && category !== 'All') {
      query.category = category;
    }

    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { content: { $regex: search, $options: 'i' } },
        { authorName: { $regex: search, $options: 'i' } }
      ];
    }

    const notes = await InternalNote.find(query)
      .populate('company', 'companyName accountNumber')
      .populate('author', 'name email role')
      .populate('amendments.amendedBy', 'name email role')
      .sort({ pinned: -1, createdAt: -1 });

    // Attach primaryUserName for all companies
    const enrichedNotes = await Promise.all(notes.map(async (note) => {
      const obj = note.toObject();
      if (obj.company) {
        const u = await User.findOne({ company: obj.company._id, isPrimaryContact: true }).select('name').lean()
          || await User.findOne({ company: obj.company._id }).sort({ isPrimaryContact: -1, createdAt: 1 }).select('name').lean();
        obj.company.primaryUserName = u?.name || obj.company.billingContact?.name || obj.company.companyName || '';
      }
      return obj;
    }));

    res.status(200).json({
      success: true,
      count: enrichedNotes.length,
      notes: enrichedNotes
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve internal notes: ' + error.message
    });
  }
};

// @desc    Create new internal private note against a customer account
// @route   POST /api/internal-notes
// @access  Private (VoPro Admin Only)
export const createInternalNote = async (req, res) => {
  try {
    if (req.user.role !== 'admin' && req.user.role !== 'super_admin') {
      return res.status(403).json({
        success: false,
        message: 'Security Violation: Internal notes creation restricted to VoPro staff.'
      });
    }

    const { companyId, title, content, category, priority, pinned } = req.body;

    if (!companyId || !title || !content) {
      return res.status(400).json({
        success: false,
        message: 'Customer Account ID, note title, and content are required.'
      });
    }

    const company = await Company.findById(companyId);
    if (!company) {
      return res.status(404).json({
        success: false,
        message: 'Customer account not found.'
      });
    }

    const note = await InternalNote.create({
      company: companyId,
      author: req.user._id,
      authorName: req.user.name,
      category: category || 'General Account Update',
      priority: priority || 'Normal',
      title: title.trim(),
      content: content.trim(),
      pinned: !!pinned
    });

    // Log internal activity (visibleToCustomer: false - server enforced)
    await logActivity({
      companyId,
      actionType: 'INTERNAL_NOTE_ADDED',
      title: `Private Note Added: ${title.trim()}`,
      description: `${req.user.name} recorded a private internal note in category '${note.category}' (Priority: ${note.priority}).`,
      user: req.user,
      req,
      metadata: { noteId: note._id, category: note.category },
      visibleToCustomer: false // Server-level isolation: customer never sees this
    });

    const populated = await InternalNote.findById(note._id)
      .populate('company', 'companyName accountNumber primaryUserEmail')
      .populate('author', 'name email role');

    res.status(201).json({
      success: true,
      message: 'Internal private note recorded successfully.',
      note: populated
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to save internal note: ' + error.message
    });
  }
};

// @desc    Amend / update existing internal note (tracks chronological revision history)
// @route   PUT /api/internal-notes/:id
// @access  Private (VoPro Admin Only)
export const amendInternalNote = async (req, res) => {
  try {
    if (req.user.role !== 'admin' && req.user.role !== 'super_admin') {
      return res.status(403).json({
        success: false,
        message: 'Security Violation: Note amendments restricted to VoPro staff.'
      });
    }

    const { content, reason, priority, pinned, title, category } = req.body;
    const note = await InternalNote.findById(req.params.id);

    if (!note) {
      return res.status(404).json({ success: false, message: 'Internal note not found.' });
    }

    // Record previous version into amendments chronological array
    const hasContentChanged = content && content.trim() !== note.content.trim();
    if (hasContentChanged) {
      note.amendments.push({
        amendedBy: req.user._id,
        amendedByName: req.user.name,
        previousContent: note.content,
        amendedAt: new Date(),
        reason: reason?.trim() || 'Internal account update'
      });
      note.content = content.trim();
    }

    if (title && title.trim()) note.title = title.trim();
    if (category) note.category = category;
    if (priority) note.priority = priority;
    if (pinned !== undefined) note.pinned = pinned;

    await note.save();

    await logActivity({
      companyId: note.company,
      actionType: 'INTERNAL_NOTE_AMENDED',
      title: `Private Note Revised: ${note.title}`,
      description: `${req.user.name} amended private note. Revision archived with timestamp.`,
      user: req.user,
      req,
      metadata: { noteId: note._id, amendmentCount: note.amendments.length },
      visibleToCustomer: false // Server-level isolation
    });

    const populated = await InternalNote.findById(note._id)
      .populate('company', 'companyName accountNumber primaryUserEmail')
      .populate('author', 'name email role')
      .populate('amendments.amendedBy', 'name email role');

    res.status(200).json({
      success: true,
      message: 'Internal note amended successfully.',
      note: populated
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to amend internal note: ' + error.message
    });
  }
};

// @desc    Delete internal note (permanently)
// @route   DELETE /api/internal-notes/:id
// @access  Private (VoPro Admin Only)
export const deleteInternalNote = async (req, res) => {
  try {
    if (req.user.role !== 'admin' && req.user.role !== 'super_admin') {
      return res.status(403).json({
        success: false,
        message: 'Security Violation: Note deletion restricted to VoPro staff.'
      });
    }

    const note = await InternalNote.findById(req.params.id);
    if (!note) {
      return res.status(404).json({ success: false, message: 'Internal note not found.' });
    }

    const noteTitle = note.title;
    const companyId = note.company;

    await InternalNote.findByIdAndDelete(req.params.id);

    await logActivity({
      companyId,
      actionType: 'INTERNAL_NOTE_DELETED',
      title: `Private Note Deleted: ${noteTitle}`,
      description: `${req.user.name} permanently removed internal note: "${noteTitle}".`,
      user: req.user,
      req,
      metadata: { noteTitle },
      visibleToCustomer: false // Server-level isolation
    });

    res.status(200).json({
      success: true,
      message: `Internal note "${noteTitle}" has been permanently deleted.`
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to delete internal note: ' + error.message
    });
  }
};
