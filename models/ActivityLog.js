import mongoose from 'mongoose';

const ActivityLogSchema = new mongoose.Schema({
  company: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    required: true,
    index: true
  },
  actionType: {
    type: String,
    enum: [
      'DOCUMENT_UPLOADED',
      'DOCUMENT_STATUS_CHANGED',
      'DOCUMENT_DELETED',
      'CUSTOMER_FILE_RECEIVED',
      'FILE_SCAN_COMPLETED',
      'FILE_DELETED',
      'INVOICE_ADDED',
      'INVOICE_STATUS_UPDATED',
      'INVOICE_UPDATED',
      'INVOICE_DELETED',
      'CONTACT_INFO_CHANGED',
      'INTERNAL_NOTE_ADDED',
      'INTERNAL_NOTE_AMENDED',
      'INTERNAL_NOTE_DELETED',
      'USER_CREATED',
      'USER_UPDATED',
      'USER_LOGIN',
      'PASSWORD_RESET_REQUESTED',
      'SECURITY_ALERT'
    ],
    required: true
  },
  title: {
    type: String,
    required: true
  },
  description: {
    type: String,
    required: true
  },
  performedBy: {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    name: { type: String, required: true },
    email: { type: String, required: true },
    role: { type: String, required: true }
  },
  ipAddress: {
    type: String,
    default: '127.0.0.1'
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  visibleToCustomer: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

const ActivityLog = mongoose.model('ActivityLog', ActivityLogSchema);
export default ActivityLog;
