import mongoose from 'mongoose';

const NoteAmendmentSchema = new mongoose.Schema({
  amendedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  amendedByName: {
    type: String,
    required: true
  },
  previousContent: {
    type: String,
    required: true
  },
  amendedAt: {
    type: Date,
    default: Date.now
  },
  reason: {
    type: String,
    default: 'Internal revision'
  }
}, { _id: true });

const InternalNoteSchema = new mongoose.Schema({
  company: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    required: true,
    index: true
  },
  author: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  authorName: {
    type: String,
    required: true
  },
  category: {
    type: String,
    enum: [
      'General Account Update',
      'Credit & Billing Risk',
      'Technical Infrastructure',
      'Contract Negotiation',
      'Executive Meeting',
      'Escalation',
      'Commercial',
      'Compliance',
      'Billing',
      'General'
    ],
    default: 'General Account Update'
  },
  priority: {
    type: String,
    enum: ['Low', 'Normal', 'High', 'Urgent'],
    default: 'Normal'
  },
  title: {
    type: String,
    required: [true, 'Note title/subject is required'],
    trim: true
  },
  content: {
    type: String,
    required: [true, 'Note body content is required']
  },
  pinned: {
    type: Boolean,
    default: false
  },
  amendments: [NoteAmendmentSchema]
}, {
  timestamps: true
});

const InternalNote = mongoose.model('InternalNote', InternalNoteSchema);
export default InternalNote;
