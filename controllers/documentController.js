import Document from '../models/Document.js';
import User from '../models/User.js';
import { logActivity } from '../utils/activityLogger.js';
import { generatePresignedUrl, deleteFromS3 } from '../utils/s3Helpers.js';
import path from 'path';
import fs from 'fs';

// ─── GET DOCUMENTS ────────────────────────────────────────────────────────────
export const getDocuments = async (req, res) => {
  try {
    const isVoProStaff = req.user.role === 'admin' || req.user.role === 'super_admin';
    const companyId = req.targetCompanyId || req.query.companyId;

    if (!companyId && !isVoProStaff) {
      return res.status(400).json({ success: false, message: 'Company ID must be specified.' });
    }

    const query = {};
    if (companyId) query.company = companyId;
    if (!isVoProStaff) query.visibleToCustomer = true;
    if (req.query.category && req.query.category !== 'All') query.category = req.query.category;
    if (req.query.status  && req.query.status  !== 'All') query.status   = req.query.status;
    if (req.query.search) query.title = { $regex: req.query.search, $options: 'i' };

    const documents = await Document.find(query)
      .populate('company',    'companyName accountNumber')
      .populate('uploadedBy', 'name email role')
      .sort({ createdAt: -1 });

    // Attach primary user name for each unique company
    const companyIds = [...new Set(documents.map(d => d.company?._id?.toString()).filter(Boolean))];
    const primaryUsers = await User.find({
      company: { $in: companyIds }
    }).sort({ isPrimaryContact: -1, createdAt: 1 }).select('name company isPrimaryContact').lean();

    const primaryUserMap = {};
    primaryUsers.forEach(u => {
      if (!primaryUserMap[u.company.toString()]) {
        primaryUserMap[u.company.toString()] = u.name;
      }
    });

    const docsWithName = documents.map(doc => {
      const obj = doc.toObject();
      if (obj.company) {
        obj.company.primaryUserName = primaryUserMap[obj.company._id?.toString()] || obj.company.companyName;
      }
      return obj;
    });

    res.status(200).json({ success: true, count: docsWithName.length, documents: docsWithName });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch documents: ' + error.message });
  }
};

// ─── UPLOAD DOCUMENT (S3) ─────────────────────────────────────────────────────
export const uploadDocument = async (req, res) => {
  try {
    const { title, companyId, category, status, version, description, visibleToCustomer } = req.body;

    if (!title || !companyId) {
      return res.status(400).json({ success: false, message: 'Title and target Company are required.' });
    }

    let fileName     = 'no-file';
    let originalName = 'No File';
    let fileSize     = 0;
    let fileType     = 'application/pdf';
    let fileUrl      = '';
    let s3Key        = null;
    let storageType  = 's3';

    if (req.file) {
      if (req.file.key) {
        // ✅ S3 upload via multer-s3
        s3Key        = req.file.key;
        fileName     = req.file.key;
        originalName = req.file.originalname;
        fileSize     = req.file.size;
        fileType     = req.file.mimetype;
        fileUrl      = req.file.location; // S3 URL (private, not usable directly)
        storageType  = 's3';
      } else {
        // Fallback: local upload
        fileName     = req.file.filename;
        originalName = req.file.originalname;
        fileSize     = req.file.size;
        fileType     = req.file.mimetype;
        fileUrl      = `/uploads/${req.file.filename}`;
        storageType  = 'local';
      }
    }

    const doc = await Document.create({
      title,
      company:           companyId,
      category:          category   || 'Agreement',
      fileName,
      originalName,
      fileUrl,
      s3Key,
      storageType,
      fileSize,
      fileType,
      status:            status     || 'Active',
      version:           version    || '1.0',
      description:       description || '',
      visibleToCustomer: visibleToCustomer === 'true' || visibleToCustomer === true,
      uploadedBy:        req.user._id,
    });

    await logActivity({
      companyId,
      actionType:  'DOCUMENT_UPLOADED',
      title:       `Document Uploaded: ${title}`,
      description: `${req.user.name} uploaded '${title}' (${category || 'Agreement'}, v${version || '1.0'}). Storage: ${storageType.toUpperCase()}. Visible to customer: ${doc.visibleToCustomer ? 'Yes' : 'No'}.`,
      user:        req.user,
      req,
      metadata:    { documentId: doc._id, version: doc.version, storageType },
      visibleToCustomer: doc.visibleToCustomer,
    });

    res.status(201).json({ success: true, message: 'Document uploaded successfully.', document: doc });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to upload document: ' + error.message });
  }
};

// ─── PRESIGNED DOWNLOAD URL ───────────────────────────────────────────────────
export const downloadDocument = async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });

    const isVoProStaff  = req.user.role === 'admin' || req.user.role === 'super_admin';
    const userCompanyId = req.user.company ? (req.user.company._id || req.user.company).toString() : null;

    // Permission check
    if (!isVoProStaff) {
      if (doc.company.toString() !== userCompanyId) {
        return res.status(403).json({ success: false, message: 'Unauthorized.' });
      }
      if (!doc.visibleToCustomer) {
        return res.status(403).json({ success: false, message: 'Document not published for customer access.' });
      }
    }

    // S3 — generate pre-signed URL (15 min expiry)
    const key = doc.s3Key || (doc.fileUrl && doc.fileUrl.includes('amazonaws.com/') ? doc.fileUrl.split('amazonaws.com/')[1] : null);
    if (key) {
      const presignedUrl = await generatePresignedUrl(key, 900);

      // Log access
      await logActivity({
        companyId:   doc.company,
        actionType:  'DOCUMENT_UPLOADED',
        title:       `Document Accessed: ${doc.title}`,
        description: `${req.user.name} generated a secure download link for '${doc.title}'.`,
        user:        req.user,
        req,
        visibleToCustomer: false,
      });

      return res.status(200).json({ success: true, presignedUrl, expiresIn: 900 });
    }

    // Local fallback
    const filePath = path.resolve('uploads', doc.fileName);
    if (fs.existsSync(filePath)) {
      return res.download(filePath, doc.originalName);
    }

    res.status(404).json({ success: false, message: 'File not found on server.' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to generate download link: ' + error.message });
  }
};

// ─── TOGGLE VISIBILITY ────────────────────────────────────────────────────────
export const toggleVisibility = async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });

    doc.visibleToCustomer = !doc.visibleToCustomer;
    await doc.save();

    await logActivity({
      companyId:   doc.company,
      actionType:  'DOCUMENT_STATUS_CHANGED',
      title:       'Document Visibility Updated',
      description: `${req.user.name} set '${doc.title}' to ${doc.visibleToCustomer ? 'Visible' : 'Hidden'}.`,
      user:        req.user,
      req,
      visibleToCustomer: false,
    });

    res.status(200).json({ success: true, visibleToCustomer: doc.visibleToCustomer });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update visibility: ' + error.message });
  }
};

// ─── UPDATE DOCUMENT METADATA ─────────────────────────────────────────────────
export const updateDocument = async (req, res) => {
  try {
    const { title, category, status, version, description, visibleToCustomer } = req.body;
    const doc = await Document.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });

    if (title       !== undefined) doc.title       = title.trim();
    if (category    !== undefined) doc.category    = category;
    if (status      !== undefined) doc.status      = status;
    if (version     !== undefined) doc.version     = version;
    if (description !== undefined) doc.description = description;
    if (visibleToCustomer !== undefined) {
      doc.visibleToCustomer = visibleToCustomer === 'true' || visibleToCustomer === true;
    }

    // ── Replace file if a new one was uploaded ──
    if (req.file) {
      // Delete old file from S3 if exists
      if (doc.s3Key) {
        try { await deleteFromS3(doc.s3Key); } catch (e) { console.warn('Old file delete failed:', e.message); }
      }

      if (req.file.key) {
        // S3 upload
        doc.s3Key        = req.file.key;
        doc.fileName     = req.file.key;
        doc.originalName = req.file.originalname;
        doc.fileSize     = req.file.size;
        doc.fileType     = req.file.mimetype;
        doc.fileUrl      = req.file.location || '';
      } else if (req.file.path) {
        // Local upload
        doc.fileName     = req.file.filename;
        doc.originalName = req.file.originalname;
        doc.fileSize     = req.file.size;
        doc.fileType     = req.file.mimetype;
        doc.fileUrl      = `/uploads/${req.file.filename}`;
      }
    }

    await doc.save();

    await logActivity({
      companyId:   doc.company,
      actionType:  'DOCUMENT_STATUS_CHANGED',
      title:       `Document Updated: ${doc.title}`,
      description: `${req.user.name} updated metadata for '${doc.title}'.`,
      user:        req.user,
      req,
      visibleToCustomer: doc.visibleToCustomer,
    });

    const updated = await Document.findById(doc._id)
      .populate('company',    'companyName accountNumber primaryUserName')
      .populate('uploadedBy', 'name email role');

    res.status(200).json({ success: true, message: 'Document updated.', document: updated });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update document: ' + error.message });
  }
};

// ─── DELETE DOCUMENT ──────────────────────────────────────────────────────────
export const deleteDocument = async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });

    // Delete from S3 or local
    if (doc.storageType === 's3' && doc.s3Key) {
      await deleteFromS3(doc.s3Key);
    } else if (doc.fileName) {
      const filePath = path.resolve('uploads', doc.fileName);
      if (fs.existsSync(filePath)) {
        try { fs.unlinkSync(filePath); } catch (e) { console.error('Local delete error:', e); }
      }
    }

    await Document.findByIdAndDelete(req.params.id);

    await logActivity({
      companyId:   doc.company,
      actionType:  'DOCUMENT_STATUS_CHANGED',
      title:       `Document Deleted: ${doc.title}`,
      description: `${req.user.name} permanently deleted '${doc.title}'.`,
      user:        req.user,
      req,
      visibleToCustomer: false,
    });

    res.status(200).json({ success: true, message: 'Document permanently deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to delete document: ' + error.message });
  }
};
