import mongoose from 'mongoose';

const ContactHistorySchema = new mongoose.Schema({
  field: { type: String, required: true },
  oldValue: { type: String, default: '' },
  newValue: { type: String, default: '' },
  changedBy: { type: String, required: true }, // Name & Role of who made the change
  changedAt: { type: Date, default: Date.now },
  changeType: { type: String, enum: ['UPDATE', 'ADD', 'DELETE'], default: 'UPDATE' }
}, { _id: true });

const CompanySchema = new mongoose.Schema({
  companyName: {
    type: String,
    required: false,
    trim: true,
    default: '',
    unique: false
  },
  accountNumber: {
    type: String,
    required: true,
    unique: true,
    uppercase: true
  },
  industry: {
    type: String,
    default: 'Telecommunications & Cloud Services'
  },
  registrationNumber: {
    type: String,
    default: ''
  },
  vatNumber: {
    type: String,
    default: ''
  },
  gstin: {
    type: String,
    default: ''
  },
  phone: {
    type: String,
    default: ''
  },
  website: {
    type: String,
    default: ''
  },
  address: {
    street: { type: String, default: '' },
    city: { type: String, default: '' },
    state: { type: String, default: '' },
    postalCode: { type: String, default: '' },
    country: { type: String, default: 'United Kingdom' }
  },
  billingContact: {
    name: { type: String, default: '' },
    email: { type: String, default: '' },
    phone: { type: String, default: '' },
    address: { type: String, default: '' }
  },
  billingContactSet: {
    type: Boolean,
    default: false
  },
  billingSummary: {
    monthlyAmount: { type: Number, default: 0 },
    billingDate: { type: String, default: '' },
    dueDate: { type: String, default: '' },
    creditPeriod: { type: String, default: '' }
  },
  accountStatus: {
    type: String,
    enum: ['Active', 'Pending Verification', 'Suspended', 'Inactive'],
    default: 'Active'
  },
  servicePlan: {
    type: String,
    default: 'VoPro Enterprise VoIP & Unified Comms'
  },
  renewalDate: {
    type: Date,
    default: () => new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
  },
  accountManager: {
    name: { type: String, default: 'VoPro Enterprise Support' },
    email: { type: String, default: 'accounts@vopro.co.uk' },
    phone: { type: String, default: '+44 (0) 20 7946 0199' }
  },
  mainContactEmail: {
    type: String,
    default: ''
  },
  mainContactSet: {
    type: Boolean,
    default: false
  },
  contactHistory: [ContactHistorySchema],
  isDeleted: {
    type: Boolean,
    default: false
  },
  deletedAt: {
    type: Date,
    default: null
  }
}, {
  timestamps: true
});

const Company = mongoose.model('Company', CompanySchema);
export default Company;
