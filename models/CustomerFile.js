import mongoose from 'mongoose';

const CustomerFileSchema = new mongoose.Schema({
  company: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    required: true,
    index: true
  },
  uploadedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  uploaderRole: {
    type: String,
    enum: ['customer', 'vopro_admin'],
    default: 'customer'
  },
  uploaderName: {
    type: String,
    required: true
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
  fileSize: {
    type: Number,
    required: true
  },
  mimeType: {
    type: String,
    required: true
  },
  category: {
    type: String,
    enum: ['Billing & Proof of Address', 'Identity / Compliance', 'SIP Trunking Config', 'Call Records', 'Contract Signed Copy', 'General Correspondence', 'Other'],
    default: 'General Correspondence'
  },
  description: {
    type: String,
    default: ''
  },
  scanStatus: {
    type: String,
    enum: ['Scanning', 'Clean', 'Quarantined'],
    default: 'Scanning'
  },
  scanDetails: {
    engine: { type: String, default: 'VoPro Cloud AV ClamGuard Engine v4.2' },
    scannedAt: { type: Date, default: null },
    threatSignature: { type: String, default: 'None detected' }
  },
  visibleToCustomer: {
    type: Boolean,
    default: true
  },
  isArchived: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true
});

const CustomerFile = mongoose.model('CustomerFile', CustomerFileSchema);
export default CustomerFile;
