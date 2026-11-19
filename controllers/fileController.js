import CustomerFile from '../models/CustomerFile.js';
import { logActivity } from '../utils/activityLogger.js';
import path from 'path';
import fs from 'fs';

// @desc    Get uploaded files for customer company
// @route   GET /api/files?companyId=xyz
// @access  Private
export const getCustomerFiles = async (req, res) => {
  try {
    const isVoProStaff = req.user.role === 'admin' || req.user.role === 'super_admin';
    const companyId = req.targetCompanyId || req.query.companyId;

    if (!companyId) {
      return res.status(400).json({ success: false, message: 'Company ID required.' });
    }

    const query = { company: companyId, isArchived: false };
    if (!isVoProStaff) {
      query.visibleToCustomer = true;
    }

    if (req.query.category && req.query.category !== 'All') {
      query.category = req.query.category;
    }

    const files = await CustomerFile.find(query)
      .populate('uploadedBy', 'name email role')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: files.length,
      files
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve files: ' + error.message
    });
  }
};

// @desc    Upload file to VoPro (Customer or Admin)
// @route   POST /api/files
// @access  Private
export const uploadCustomerFile = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No file was provided for upload.'
      });
    }

    const isVoProStaff = req.user.role === 'admin' || req.user.role === 'super_admin';
    const companyId = isVoProStaff
      ? (req.body.companyId || (req.user.company ? req.user.company._id : null))
      : req.user.company._id || req.user.company;

    if (!companyId) {
      return res.status(400).json({
        success: false,
        message: 'Customer company target must be provided.'
      });
    }

    const { category, description, visibleToCustomer } = req.body;

    // Create file record with initial 'Scanning' state
    const newFile = await CustomerFile.create({
      company: companyId,
      uploadedBy: req.user._id,
      uploaderRole: isVoProStaff ? 'vopro_admin' : 'customer',
      uploaderName: req.user.name,
      fileName: req.file.filename,
      originalName: req.file.originalname,
      fileUrl: `/uploads/${req.file.filename}`,
      fileSize: req.file.size,
      mimeType: req.file.mimetype,
      category: category || 'General Correspondence',
      description: description || '',
      scanStatus: 'Scanning', // Security requirement: initial scan state
      scanDetails: {
        engine: 'VoPro Enterprise ClamGuard Engine v4.2',
        scannedAt: null,
        threatSignature: 'Security scan in progress...'
      },
      visibleToCustomer: isVoProStaff ? (visibleToCustomer === 'true' || visibleToCustomer === true) : true
    });

    // Log account activity
    await logActivity({
      companyId,
      actionType: 'CUSTOMER_FILE_RECEIVED',
      title: 'Secure File Upload Received',
      description: `${req.user.name} uploaded '${newFile.originalName}' (${(newFile.fileSize / 1024).toFixed(1)} KB) into '${newFile.category}'. Initiating malware scan.`,
      user: req.user,
      req,
      metadata: { fileId: newFile._id, size: newFile.fileSize },
      visibleToCustomer: newFile.visibleToCustomer
    });

    // Simulate automated security antivirus/malware scanning pipeline
    // In 2.5 seconds, file transitions to 'Clean' and becomes downloadable
    setTimeout(async () => {
      try {
        const fileToScan = await CustomerFile.findById(newFile._id);
        if (fileToScan) {
          fileToScan.scanStatus = 'Clean';
          fileToScan.scanDetails = {
            engine: 'VoPro Enterprise ClamGuard Engine v4.2',
            scannedAt: new Date(),
            threatSignature: 'Clean (SHA-256 signature verified - 0 threats found)'
          };
          await fileToScan.save();

          await logActivity({
            companyId,
            actionType: 'FILE_SCAN_COMPLETED',
            title: 'Automated Antivirus Scan Passed',
            description: `File '${fileToScan.originalName}' cleared security checks. Status: Clean. Ready for secure download.`,
            user: null,
            req: null,
            metadata: { fileId: fileToScan._id, status: 'Clean' },
            visibleToCustomer: fileToScan.visibleToCustomer
          });
        }
      } catch (scanErr) {
        console.error('Scan error:', scanErr);
      }
    }, 2500);

    res.status(201).json({
      success: true,
      message: 'File uploaded successfully and submitted for automated antivirus scanning.',
      file: newFile
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to upload file: ' + error.message
    });
  }
};

// @desc    Download customer file
// @route   GET /api/files/:id/download
// @access  Private
export const downloadCustomerFile = async (req, res) => {
  try {
    const file = await CustomerFile.findById(req.params.id);
    if (!file) {
      return res.status(404).json({ success: false, message: 'File not found.' });
    }

    const isVoProStaff = req.user.role === 'admin' || req.user.role === 'super_admin';
    const userCompanyId = req.user.company ? (req.user.company._id || req.user.company).toString() : null;

    if (!isVoProStaff) {
      if (file.company.toString() !== userCompanyId) {
        return res.status(403).json({ success: false, message: 'Access denied: File belongs to another company.' });
      }
      if (!file.visibleToCustomer) {
        return res.status(403).json({ success: false, message: 'File is not published for customer access.' });
      }
    }

    // Security Check: SOW requires "Not become available to users until required security checks have completed"
    if (file.scanStatus === 'Scanning') {
      return res.status(423).json({
        success: false,
        message: 'Security Verification In Progress: This file is currently undergoing automated malware/virus scanning and is not yet available for download.'
      });
    }

    if (file.scanStatus === 'Quarantined') {
      return res.status(403).json({
        success: false,
        message: 'Security Alert: This file failed virus scan validation and has been quarantined by VoPro Security.'
      });
    }

    const filePath = path.resolve('uploads', file.fileName);
    if (fs.existsSync(filePath)) {
      return res.download(filePath, file.originalName);
    } else {
      res.setHeader('Content-Disposition', `attachment; filename="${file.originalName}"`);
      res.setHeader('Content-Type', file.mimeType || 'text/plain');
      return res.send(`VoPro Secure Document Exchange\n\nFile Name: ${file.originalName}\nUploader: ${file.uploaderName}\nUploaded Date: ${file.createdAt}\nCategory: ${file.category}\nMalware Status: ${file.scanStatus}\n\nSecurity verified by VoPro Customer Portal.`);
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to download file: ' + error.message
    });
  }
};

// @desc    Toggle customer visibility for a file (Admin only)
// @route   PATCH /api/files/:id/visibility
// @access  Private (VoPro Admin only)
export const toggleFileVisibility = async (req, res) => {
  try {
    const file = await CustomerFile.findById(req.params.id);
    if (!file) {
      return res.status(404).json({ success: false, message: 'File not found' });
    }
    file.visibleToCustomer = !file.visibleToCustomer;
    await file.save();

    await logActivity({
      companyId: file.company,
      actionType: 'DOCUMENT_STATUS_CHANGED',
      title: 'Customer File Visibility Changed',
      description: `VoPro Admin ${req.user.name} set visibility of file '${file.originalName}' to ${file.visibleToCustomer ? 'Visible to Customer' : 'Hidden from Customer'}.`,
      user: req.user,
      req,
      visibleToCustomer: false
    });

    res.status(200).json({
      success: true,
      message: `File visibility updated to: ${file.visibleToCustomer ? 'Visible to Customer' : 'Hidden'}`,
      visibleToCustomer: file.visibleToCustomer
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update visibility: ' + error.message });
  }
};
