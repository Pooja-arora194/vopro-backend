import Company from '../models/Company.js';
import User from '../models/User.js';
import Document from '../models/Document.js';
import Invoice from '../models/Invoice.js';
import CustomerFile from '../models/CustomerFile.js';
import ActivityLog from '../models/ActivityLog.js';
import InternalNote from '../models/InternalNote.js';
import { logActivity } from '../utils/activityLogger.js';

// @desc    Get Admin Portal high-level metrics & stats
// @route   GET /api/admin/overview
export const getAdminOverview = async (req, res) => {
  try {
    const totalCompanies = await Company.countDocuments({ isDeleted: { $ne: true } });
    const activeCompanies = await Company.countDocuments({ accountStatus: 'Active', isDeleted: { $ne: true } });
    const totalUsers = await User.countDocuments();
    const totalCustomerUsers = await User.countDocuments({ role: { $in: ['customer_admin', 'customer_user'] } });
    const totalDocuments = await Document.countDocuments();
    const visibleDocuments = await Document.countDocuments({ visibleToCustomer: true });
    const hiddenDocuments = await Document.countDocuments({ visibleToCustomer: { $ne: true } });
    const totalFiles = await CustomerFile.countDocuments();
    const filesScanning = await CustomerFile.countDocuments({ scanStatus: 'Scanning' });
    const totalInvoices = await Invoice.countDocuments();
    const overdueInvoices = await Invoice.countDocuments({ status: 'Overdue' });
    const dueInvoices = await Invoice.countDocuments({ status: 'Due' });
    const countPaid = await Invoice.countDocuments({ status: 'Paid' });
    const totalNotes = await InternalNote.countDocuments();

    // Top 10 customers by total invoice amount
    const topCustomersRaw = await Invoice.aggregate([
      { $group: { _id: '$company', totalAmount: { $sum: '$amount' } } },
      { $sort: { totalAmount: -1 } },
      { $limit: 10 },
      { $lookup: { from: 'companies', localField: '_id', foreignField: '_id', as: 'company' } },
      { $unwind: '$company' },
      { $project: {
        companyId: '$_id',
        companyName: '$company.companyName',
        accountNumber: '$company.accountNumber',
        totalAmount: 1
      }}
    ]);

    // Attach primaryUserName for top customers
    const topCustomers = await Promise.all(topCustomersRaw.map(async (c) => {
      const u = await User.findOne({ company: c.companyId, isPrimaryContact: true }).select('name').lean()
        || await User.findOne({ company: c.companyId }).sort({ isPrimaryContact: -1, createdAt: 1 }).select('name').lean();
      return { ...c, primaryUserName: u?.name || '', companyName: u?.name || c.companyName || c.accountNumber };
    }));
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 2);
    sixMonthsAgo.setDate(1);
    sixMonthsAgo.setHours(0, 0, 0, 0);

    const monthlyInvoices = await Invoice.aggregate([
      { $match: { invoiceDate: { $gte: sixMonthsAgo } } },
      { $group: {
        _id: { $dateToString: { format: '%Y-%m', date: '$invoiceDate' } },
        total:   { $sum: '$amount' },
        paid:    { $sum: { $cond: [{ $eq: ['$status', 'Paid'] },    '$amount', 0] } },
        due:     { $sum: { $cond: [{ $eq: ['$status', 'Due'] },     '$amount', 0] } },
        overdue: { $sum: { $cond: [{ $eq: ['$status', 'Overdue'] }, '$amount', 0] } },
      }},
      { $sort: { _id: 1 } }
    ]);

    const recentActivity = await ActivityLog.find()
      .populate('company', 'companyName accountNumber')
      .sort({ createdAt: -1 })
      .limit(10);

    const recentUploads = await CustomerFile.find()
      .populate('company', 'companyName')
      .populate('uploadedBy', 'name email')
      .sort({ createdAt: -1 })
      .limit(6);

    const recentInvoices = await Invoice.find()
      .populate('company', 'companyName accountNumber')
      .sort({ createdAt: -1 })
      .limit(5);

    res.status(200).json({
      success: true,
      stats: {
        totalCompanies, activeCompanies, totalUsers, totalCustomerUsers,
        totalDocuments, visibleDocuments, hiddenDocuments, totalFiles, filesScanning,
        totalInvoices, dueInvoices, overdueInvoices, countPaid, totalNotes
      },
      monthlyInvoices,
      topCustomers,
      recentActivity,
      recentUploads,
      recentInvoices
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to generate admin overview: ' + error.message });
  }
};

// @desc    Get all customer companies list
// @route   GET /api/admin/companies
export const getAllCompanies = async (req, res) => {
  try {
    const companies = await Company.find({ isDeleted: { $ne: true } }).sort({ createdAt: -1 });

    const companyCards = await Promise.all(
      companies.map(async (comp) => {
        const contactCount  = await User.countDocuments({ company: comp._id });
        const documentCount = await Document.countDocuments({ company: comp._id });
        const invoiceCount  = await Invoice.countDocuments({ company: comp._id });
        const fileCount     = await CustomerFile.countDocuments({ company: comp._id });
        const noteCount     = await InternalNote.countDocuments({ company: comp._id });
        const overdueCount  = await Invoice.countDocuments({ company: comp._id, status: 'Overdue' });

        const compObj = comp.toObject();
        const primaryUser = await User.findOne({ company: comp._id, isPrimaryContact: true }).select('email phone name')
          || await User.findOne({ company: comp._id, role: { $in: ['customer_admin', 'customer_user'] } }).sort({ isPrimaryContact: -1, createdAt: 1 }).select('email phone name')
          || await User.findOne({ company: comp._id }).select('email phone name');

        return {
          ...compObj,
          primaryUserEmail: primaryUser?.email || '',
          primaryUserPhone: primaryUser?.phone || '',
          primaryUserName:  primaryUser?.name  || compObj.billingContact?.name || '',
          stats: { contactCount, documentCount, invoiceCount, fileCount, noteCount, hasOverdue: overdueCount > 0 }
        };
      })
    );

    res.status(200).json({ success: true, count: companyCards.length, companies: companyCards });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to retrieve companies: ' + error.message });
  }
};

// @desc    Create new customer account & initial admin contact
// @route   POST /api/admin/companies
export const createCompanyAccount = async (req, res) => {
  try {
    const {
      companyName, industry, gstin, vatNumber, phone, website, mainContactEmail, servicePlan,
      street, city, state, postalCode, country, accountStatus,
      monthlyAmount, billingDate, dueDate, creditPeriod,
      contactName, contactEmail, contactPhone, contactJobTitle,
      contactPassword, contactStatus
    } = req.body;

    if (!companyName || !companyName.trim()) {
      return res.status(400).json({ success: false, message: 'Company name is required.' });
    }

    if (contactEmail) {
      const existingUser = await User.findOne({ email: contactEmail.toLowerCase().trim() });
      if (existingUser) {
        return res.status(400).json({ success: false, message: 'A user account with this email address is already registered.' });
      }
    }

    const count = await Company.countDocuments();
    const accountNumber = `VP-CUST-${1000 + count + 1}`;

    const newCompany = await Company.create({
      companyName: companyName.trim(),
      accountNumber,
      industry: industry || '',
      gstin: gstin ? gstin.trim() : '',
      vatNumber: vatNumber ? vatNumber.trim() : '',
      phone: phone ? phone.trim() : '',
      website: website ? website.trim() : '',
      mainContactEmail: mainContactEmail ? mainContactEmail.trim() : '',
      mainContactSet: Boolean(phone || mainContactEmail),
      accountStatus: accountStatus || 'Active',
      servicePlan: servicePlan || '',
      address: {
        street: street ? street.trim() : '',
        city: city ? city.trim() : '',
        state: state ? state.trim() : '',
        postalCode: postalCode ? postalCode.trim() : '',
        country: country ? country.trim() : ''
      },
      billingContact: {
        name: '',
        email: '',
        phone: '',
        address: ''
      },
      billingSummary: {
        monthlyAmount: Number(monthlyAmount) || 0,
        billingDate: billingDate ? String(billingDate).trim() : '',
        dueDate: dueDate ? String(dueDate).trim() : '',
        creditPeriod: creditPeriod ? String(creditPeriod).trim() : ''
      },
      contactHistory: [{
        field: 'Account Created',
        oldValue: '(None)',
        newValue: `${companyName.trim()} (${accountNumber})`,
        changedBy: `${req.user.name} (Admin)`,
        changedAt: new Date(),
        changeType: 'ADD'
      }]
    });

    let newUser = null;
    if (contactEmail && contactName) {
      newUser = await User.create({
        name: contactName,
        email: contactEmail.toLowerCase().trim(),
        password: contactPassword || 'VoProWelcome2026!',
        role: 'customer_admin',
        company: newCompany._id,
        phone: contactPhone || phone || '',
        jobTitle: contactJobTitle || 'Managing Director',
        isPrimaryContact: true,
        isBillingContact: true,
        isAuthorizedSignatory: true,
        status: contactStatus || 'Active'
      });
      newUser.password = undefined;
    }

    await logActivity({
      companyId: newCompany._id,
      actionType: 'USER_CREATED',
      title: 'Customer Account Created',
      description: `VoPro Admin ${req.user.name} created company account for ${newCompany.companyName}.`,
      user: req.user, req, visibleToCustomer: true
    });

    res.status(201).json({
      success: true,
      message: 'Customer company account created successfully.',
      company: newCompany,
      primaryContact: newUser
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to create customer account: ' + error.message });
  }
};

// @desc    Update customer account status
// @route   PATCH /api/admin/companies/:id/status
export const updateCompanyStatus = async (req, res) => {
  try {
    const { status, servicePlan } = req.body;
    const company = await Company.findById(req.params.id);
    if (!company) return res.status(404).json({ success: false, message: 'Company not found.' });

    if (status) company.accountStatus = status;
    if (servicePlan) company.servicePlan = servicePlan;
    await company.save();

    await logActivity({
      companyId: company._id,
      actionType: 'CONTACT_INFO_CHANGED',
      title: 'Account Status/Plan Updated',
      description: `VoPro Admin ${req.user.name} updated account status to '${company.accountStatus}'.`,
      user: req.user, req, visibleToCustomer: true
    });

    res.status(200).json({ success: true, message: 'Account updated successfully.', company });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update company status: ' + error.message });
  }
};

// @desc    Get complete company profile for admin
// @route   GET /api/admin/companies/:id
export const getCompanyDetailsAdmin = async (req, res) => {
  try {
    const company = await Company.findById(req.params.id);
    if (!company) return res.status(404).json({ success: false, message: 'Customer company account not found.' });

    const contacts = await User.find({ company: company._id }).select('+adminSetPassword').sort({ isPrimaryContact: -1, createdAt: 1 });
    const documentCount = await Document.countDocuments({ company: company._id });
    const invoiceCount  = await Invoice.countDocuments({ company: company._id });
    const fileCount     = await CustomerFile.countDocuments({ company: company._id });
    const noteCount     = await InternalNote.countDocuments({ company: company._id });
    const recentActivity = await ActivityLog.find({ company: company._id }).sort({ createdAt: -1 }).limit(10);

    res.status(200).json({
      success: true, company, contacts,
      stats: { documentCount, invoiceCount, fileCount, noteCount },
      recentActivity
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to retrieve company details: ' + error.message });
  }
};

// @desc    Full update of company account information by Admin with audit trail
// @route   PUT /api/admin/companies/:id
export const updateCompanyAccountAdmin = async (req, res) => {
  try {
    const company = await Company.findById(req.params.id);
    if (!company) return res.status(404).json({ success: false, message: 'Customer company account not found.' });

    const {
      companyName, industry, registrationNumber, vatNumber, gstin, phone, website,
      accountStatus, servicePlan, renewalDate,
      street, city, state, postalCode, country,
      billingName, billingEmail, billingPhone, billingAddress,
      monthlyAmount, billingDate, dueDate, creditPeriod,
      accountManagerName, accountManagerEmail, accountManagerPhone,
      mainContactEmail
    } = req.body;

    if (companyName && companyName.trim() !== company.companyName) {
      const duplicate = await Company.findOne({ companyName: companyName.trim(), _id: { $ne: company._id } });
      if (duplicate) return res.status(400).json({ success: false, message: 'Another company account is already registered with this name.' });
    }

    const changes = [];
    const recordChange = (fieldLabel, currentVal, newVal) => {
      const cur = currentVal !== undefined && currentVal !== null ? String(currentVal).trim() : '';
      const nxt = newVal !== undefined && newVal !== null ? String(newVal).trim() : '';
      if (nxt !== cur) {
        changes.push({ field: fieldLabel, oldValue: cur || '(Empty)', newValue: nxt || '(Empty)', changedBy: `${req.user.name} (Admin)`, changedAt: new Date(), changeType: 'UPDATE' });
        return true;
      }
      return false;
    };

    if (companyName !== undefined && recordChange('Company Legal Name', company.companyName, companyName)) company.companyName = companyName.trim();
    if (industry !== undefined && recordChange('Industry', company.industry, industry)) company.industry = industry.trim();
    if (registrationNumber !== undefined && recordChange('Registration Number', company.registrationNumber, registrationNumber)) company.registrationNumber = registrationNumber.trim();
    if (vatNumber !== undefined && recordChange('VAT Number', company.vatNumber, vatNumber)) company.vatNumber = vatNumber.trim();
    if (gstin !== undefined && recordChange('GSTIN', company.gstin, gstin)) company.gstin = gstin.trim();
    if (phone !== undefined && recordChange('Phone Number', company.phone, phone)) company.phone = phone.trim();
    if (website !== undefined && recordChange('Website', company.website, website)) company.website = website.trim();
    if (mainContactEmail !== undefined && recordChange('Main Contact Email', company.mainContactEmail, mainContactEmail)) company.mainContactEmail = mainContactEmail.trim();
    if (phone || mainContactEmail) company.mainContactSet = true;
    if (accountStatus !== undefined && recordChange('Account Status', company.accountStatus, accountStatus)) company.accountStatus = accountStatus;
    if (servicePlan !== undefined && recordChange('Service Plan', company.servicePlan, servicePlan)) company.servicePlan = servicePlan.trim();

    if (renewalDate !== undefined) {
      const curDateStr = company.renewalDate ? new Date(company.renewalDate).toISOString().split('T')[0] : '';
      const newDateStr = renewalDate ? new Date(renewalDate).toISOString().split('T')[0] : '';
      if (curDateStr !== newDateStr) {
        changes.push({ field: 'Renewal Date', oldValue: curDateStr || '(Empty)', newValue: newDateStr || '(Empty)', changedBy: `${req.user.name} (Admin)`, changedAt: new Date(), changeType: 'UPDATE' });
        company.renewalDate = new Date(renewalDate);
      }
    }

    if (!company.address) company.address = {};
    if (street !== undefined && recordChange('Street Address', company.address.street, street)) company.address.street = street.trim();
    if (city !== undefined && recordChange('City', company.address.city, city)) company.address.city = city.trim();
    if (state !== undefined && recordChange('State/Province', company.address.state, state)) company.address.state = state.trim();
    if (postalCode !== undefined && recordChange('Postal Code', company.address.postalCode, postalCode)) company.address.postalCode = postalCode.trim();
    if (country !== undefined && recordChange('Country', company.address.country, country)) company.address.country = country.trim();

    if (!company.billingContact) company.billingContact = { name: '', email: '', phone: '', address: '' };
    if (billingName !== undefined && recordChange('Billing Contact Name', company.billingContact.name, billingName)) company.billingContact.name = billingName.trim();
    if (billingEmail !== undefined && recordChange('Billing Contact Email', company.billingContact.email, billingEmail)) company.billingContact.email = billingEmail.trim();
    if (billingPhone !== undefined && recordChange('Billing Contact Phone', company.billingContact.phone, billingPhone)) company.billingContact.phone = billingPhone.trim();
    if (billingAddress !== undefined && recordChange('Billing Contact Address', company.billingContact.address, billingAddress)) company.billingContact.address = billingAddress.trim();
    if (billingName || billingEmail || billingPhone || billingAddress) company.billingContactSet = true;

    const prevBilling = company.billingSummary || { monthlyAmount: 0, billingDate: '', dueDate: '', creditPeriod: '' };
    const nextBilling = {
      monthlyAmount: monthlyAmount !== undefined ? (Number(monthlyAmount) || 0) : (Number(prevBilling.monthlyAmount) || 0),
      billingDate: billingDate !== undefined ? String(billingDate).trim() : (prevBilling.billingDate || ''),
      dueDate: dueDate !== undefined ? String(dueDate).trim() : (prevBilling.dueDate || ''),
      creditPeriod: creditPeriod !== undefined ? String(creditPeriod).trim() : (prevBilling.creditPeriod || ''),
    };
    const billingChanged = [
      monthlyAmount !== undefined && recordChange('Billing per Month', prevBilling.monthlyAmount, nextBilling.monthlyAmount),
      billingDate !== undefined && recordChange('Billing Date', prevBilling.billingDate, nextBilling.billingDate),
      dueDate !== undefined && recordChange('Due Date', prevBilling.dueDate, nextBilling.dueDate),
      creditPeriod !== undefined && recordChange('Credit Period', prevBilling.creditPeriod, nextBilling.creditPeriod),
    ].some(Boolean);
    if (billingChanged) {
      company.set('billingSummary', nextBilling);
    }

    if (!company.accountManager) company.accountManager = { name: '', email: '', phone: '' };
    if (accountManagerName !== undefined && recordChange('Account Manager Name', company.accountManager.name, accountManagerName)) company.accountManager.name = accountManagerName.trim();
    if (accountManagerEmail !== undefined && recordChange('Account Manager Email', company.accountManager.email, accountManagerEmail)) company.accountManager.email = accountManagerEmail.trim();
    if (accountManagerPhone !== undefined && recordChange('Account Manager Phone', company.accountManager.phone, accountManagerPhone)) company.accountManager.phone = accountManagerPhone.trim();

    if (changes.length > 0) {
      if (!company.contactHistory) company.contactHistory = [];
      company.contactHistory.push(...changes);
      company.markModified('address');
      company.markModified('billingContact');
      company.markModified('billingSummary');
      company.markModified('accountManager');
      company.markModified('contactHistory');
      await company.save();
      await logActivity({
        companyId: company._id,
        actionType: 'CONTACT_INFO_CHANGED',
        title: 'Account Information Updated by VoPro Admin',
        description: `Admin ${req.user.name} updated ${changes.length} field(s): ${changes.map(c => c.field).join(', ')}.`,
        user: req.user, req, metadata: { changes }, visibleToCustomer: true
      });
    }

    const contacts = await User.find({ company: company._id }).select('+adminSetPassword').sort({ isPrimaryContact: -1, createdAt: 1 });

    res.status(200).json({
      success: true,
      message: changes.length > 0 ? `Account updated successfully (${changes.length} field(s) amended).` : 'No changes detected.',
      company, contacts
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update company account: ' + error.message });
  }
};

// @desc    Soft delete a customer company
// @route   DELETE /api/admin/companies/:id
export const softDeleteCompany = async (req, res) => {
  try {
    const company = await Company.findById(req.params.id);
    if (!company) return res.status(404).json({ success: false, message: 'Company not found.' });

    company.isDeleted = true;
    company.deletedAt = new Date();
    await company.save();

    await logActivity({
      companyId: company._id,
      actionType: 'CONTACT_INFO_CHANGED',
      title: 'Customer Account Deleted',
      description: `Admin ${req.user.name} deleted account ${company.companyName} (${company.accountNumber}).`,
      user: req.user, req, visibleToCustomer: false
    });

    res.status(200).json({ success: true, message: 'Customer account deleted successfully.' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to delete company: ' + error.message });
  }
};

// @desc    Update primary contact (user) of a company
// @route   PATCH /api/admin/companies/:id/primary-contact
export const updatePrimaryContact = async (req, res) => {
  try {
    const { name, email, phone, accountStatus, newPassword } = req.body;
    const user = await User.findOne({
      company: req.params.id,
      role: { $in: ['customer_admin', 'customer_user'] }
    });
    if (!user) return res.status(404).json({ success: false, message: 'Primary contact not found.' });

    if (name)  user.name  = name.trim();
    if (email) user.email = email.toLowerCase().trim();
    if (phone !== undefined) user.phone = phone.trim();
    if (newPassword && newPassword.trim().length >= 6) {
      user.password = newPassword.trim();
    }
    await user.save();

    if (accountStatus) {
      await Company.findByIdAndUpdate(req.params.id, { accountStatus });
    }

    const company = await Company.findById(req.params.id);
    res.status(200).json({ success: true, message: 'Contact updated.', company, user });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update contact: ' + error.message });
  }
};
