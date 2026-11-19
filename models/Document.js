import mongoose from 'mongoose';

const DocumentSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Document title is required'],
    trim: true
  },
  company: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    required: true,
    index: true
  },
  category: {
    type: String,
    enum: ['Agreement', 'Amendment', 'SLA', 'Supporting', 'Compliance', 'Other'],
    default: 'Agreement'
  },
  fileName: {
    type: String,
    required: true
  },
  originalName: {
    type: String,
    required: true
  },
  fileUrl: {
    type: String,
    required: true
  },
  s3Key: {
    type: String,
    default: null  // S3 object key for pre-signed URL generation
  },
  storageType: {
    type: String,
    enum: ['s3', 'local'],
    default: 's3'
  },
  fileSize: {
    type: Number,
    default: 0
  },
  fileType: {
    type: String,
    default: 'application/pdf'
  },
  status: {
    type: String,
    enum: ['Active', 'Under Review', 'Signed', 'Superseded', 'Archived'],
    default: 'Active'
  },
  version: {
    type: String,
    default: '1.0'
  },
  description: {
    type: String,
    default: ''
  },
  effectiveDate: {
    type: Date,
    default: Date.now
  },
  expiryDate: {
    type: Date,
    default: null
  },
  visibleToCustomer: {
    type: Boolean,
    default: true
  },
  uploadedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

const Document = mongoose.model('Document', DocumentSchema);
export default Document;
