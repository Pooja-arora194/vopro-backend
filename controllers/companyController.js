import Company from '../models/Company.js';
import User from '../models/User.js';
import { logActivity } from '../utils/activityLogger.js';

// @desc    Get company information and contacts
// @route   GET /api/companies/:companyId
// @access  Private (Scoped to own company for customers, any company for Admin)
export const getCompanyDetails = async (req, res) => {
  try {
    const companyId = req.targetCompanyId || req.params.companyId;

    const company = await Company.findById(companyId);
    if (!company) {
      return res.status(404).json({
        success: false,
        message: 'Company account record not found.'
      });
    }

    // Retrieve authorized contacts for this company
    const contacts = await User.find({ company: companyId })
      .select('-password')
      .sort({ isPrimaryContact: -1, createdAt: 1 });

    res.status(200).json({
      success: true,
      company,
      contacts
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve company details: ' + error.message
    });
  }
};

// @desc    Update permitted company & contact information
// @route   PUT /api/companies/:companyId/permitted-info
// @access  Private (Scoped to own company for customers)
export const updatePermittedInfo = async (req, res) => {
  try {
    const companyId = req.targetCompanyId || req.params.companyId;
    const company = await Company.findById(companyId);

    if (!company) {
      return res.status(404).json({
        success: false,
        message: 'Company account not found.'
      });
    }

    const {
      phone,
      mainContactEmail,
      website,
      street,
      city,
      state,
      postalCode,
      country,
      billingName,
      billingEmail,
      billingPhone,
      billingAddress
    } = req.body;

    const changes = [];

    // Helper to track and record field modifications
    const checkFieldChange = (fieldLabel, currentVal, newVal) => {
      if (newVal !== undefined && newVal !== null && newVal !== currentVal) {
        changes.push({
          field: fieldLabel,
          oldValue: currentVal || '(Empty)',
          newValue: newVal || '(Empty)',
          changedBy: `${req.user.name} (${req.user.role})`,
          changedAt: new Date(),
          changeType: 'UPDATE'
        });
        return true;
      }
      return false;
    };

    if (phone !== undefined && checkFieldChange('Telephone', company.phone, phone)) {
      company.phone = phone;
    }
    if (mainContactEmail !== undefined && checkFieldChange('Main Email', company.mainContactEmail, mainContactEmail)) {
      company.mainContactEmail = mainContactEmail;
    }
    if (website !== undefined && checkFieldChange('Website', company.website, website)) {
      company.website = website;
    }
    if (street !== undefined && checkFieldChange('Street Address', company.address.street, street)) {
      company.address.street = street;
    }
    if (city !== undefined && checkFieldChange('City', company.address.city, city)) {
      company.address.city = city;
    }
    if (state !== undefined && checkFieldChange('State/Province', company.address.state, state)) {
      company.address.state = state;
    }
    if (postalCode !== undefined && checkFieldChange('Postal Code', company.address.postalCode, postalCode)) {
      company.address.postalCode = postalCode;
    }
    if (country !== undefined && checkFieldChange('Country', company.address.country, country)) {
      company.address.country = country;
    }
    if (billingName !== undefined && checkFieldChange('Billing Contact Name', company.billingContact.name, billingName)) {
      company.billingContact.name = billingName;
    }
    if (billingEmail !== undefined && checkFieldChange('Billing Contact Email', company.billingContact.email, billingEmail)) {
      company.billingContact.email = billingEmail;
    }
    if (billingPhone !== undefined && checkFieldChange('Billing Contact Phone', company.billingContact.phone, billingPhone)) {
      company.billingContact.phone = billingPhone;
    }
    if (billingAddress !== undefined && checkFieldChange('Billing Contact Address', company.billingContact.address, billingAddress)) {
      company.billingContact.address = billingAddress;
    }

    if (changes.length > 0) {
      // Append changes to audit history
      if (!company.contactHistory) company.contactHistory = [];
      company.contactHistory.push(...changes);
      company.markModified('address');
      company.markModified('billingContact');
      company.markModified('contactHistory');
      await company.save();

      // Log to account activity history
      await logActivity({
        companyId,
        actionType: 'CONTACT_INFO_CHANGED',
        title: 'Account Information Updated',
        description: `${req.user.name} updated ${changes.length} account detail field(s): ${changes.map(c => c.field).join(', ')}.`,
        user: req.user,
        req,
        metadata: { changes },
        visibleToCustomer: true
      });
    }

    res.status(200).json({
      success: true,
      message: changes.length > 0
        ? 'Account information updated successfully. Change history recorded.'
        : 'No changes detected.',
      company
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to update account information: ' + error.message
    });
  }
};

// @desc    Add a new authorised contact to company
// @route   POST /api/companies/:companyId/contacts
// @access  Private (customer_admin or vopro staff)
export const addAuthorizedContact = async (req, res) => {
  try {
    const companyId = req.targetCompanyId || req.params.companyId;
    const { name, email, password, phone, mobile, jobTitle, position, department, isBillingContact, isPrimaryContact, isAuthorizedSignatory } = req.body;
    const resolvedPosition = (position !== undefined ? position : jobTitle) || '';

    if (!name || !email) {
      return res.status(400).json({
        success: false,
        message: 'Name and email are required for adding a contact.'
      });
    }

    if (password && password.trim() && password.trim().length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters.'
      });
    }

    const existingUser = await User.findOne({ email: email.toLowerCase().trim() });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'A user with this email address is already registered in the system.'
      });
    }

    const company = await Company.findById(companyId);
    if (!company) {
      return res.status(404).json({ success: false, message: 'Company not found' });
    }

    const resolvedPassword = password && password.trim() ? password.trim() : 'VoProUser2026!';

    const newContact = await User.create({
      name,
      email: email.toLowerCase().trim(),
      password: resolvedPassword,
      adminSetPassword: resolvedPassword,
      role: 'customer_user',
      company: companyId,
      phone: phone || '',
      mobile: mobile || '',
      jobTitle: resolvedPosition,
      department: department || '',
      isBillingContact: !!isBillingContact,
      isPrimaryContact: !!isPrimaryContact,
      isAuthorizedSignatory: !!isAuthorizedSignatory,
      status: 'Active'
    });

    // Record change in company audit
    if (!company.contactHistory) company.contactHistory = [];
    company.contactHistory.push({
      field: 'Authorized Contact',
      oldValue: '(None)',
      newValue: `${name} (${jobTitle || 'Contact'} - ${email})`,
      changedBy: `${req.user.name} (${req.user.role})`,
      changedAt: new Date(),
      changeType: 'ADD'
    });
    await company.save();

    await logActivity({
      companyId,
      actionType: 'USER_CREATED',
      title: 'New Authorized Contact Added',
      description: `${req.user.name} added ${name} (${jobTitle || 'Contact'}) as an authorized contact.`,
      user: req.user,
      req,
      visibleToCustomer: true
    });

    newContact.password = undefined;
    newContact.adminSetPassword = undefined;

    res.status(201).json({
      success: true,
      message: 'Authorized contact added successfully.',
      contact: newContact
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to add contact: ' + error.message
    });
  }
};

// @desc    Update contact details
// @route   PUT /api/companies/:companyId/contacts/:contactId
// @access  Private (customer_admin or vopro staff)
export const updateAuthorizedContact = async (req, res) => {
  try {
    const companyId = req.targetCompanyId || req.params.companyId;
    const { contactId } = req.params;
    const { name, email, password, phone, mobile, jobTitle, position, department, isBillingContact, isAuthorizedSignatory } = req.body;

    const contact = await User.findOne({ _id: contactId, company: companyId });
    if (!contact) {
      return res.status(404).json({
        success: false,
        message: 'Contact record not found in this company account.'
      });
    }

    if (email && email.toLowerCase().trim() !== contact.email) {
      const normalizedEmail = email.toLowerCase().trim();
      const duplicate = await User.findOne({ email: normalizedEmail, _id: { $ne: contact._id } });
      if (duplicate) {
        return res.status(400).json({
          success: false,
          message: 'Another user with this email address already exists.'
        });
      }
      contact.email = normalizedEmail;
    }

    if (password && password.trim()) {
      if (password.trim().length < 6) {
        return res.status(400).json({
          success: false,
          message: 'Password must be at least 6 characters.'
        });
      }
      contact.password = password.trim();
      contact.adminSetPassword = password.trim();
    }

    if (name) contact.name = name;
    if (phone !== undefined) contact.phone = phone;
    if (mobile !== undefined) contact.mobile = mobile;
    if (position !== undefined) contact.jobTitle = position;
    else if (jobTitle !== undefined) contact.jobTitle = jobTitle;
    if (department !== undefined) contact.department = department;
    if (isBillingContact !== undefined) contact.isBillingContact = isBillingContact;
    if (isAuthorizedSignatory !== undefined) contact.isAuthorizedSignatory = isAuthorizedSignatory;

    await contact.save({ validateBeforeSave: false });

    const company = await Company.findById(companyId);
    if (company) {
      if (!company.contactHistory) company.contactHistory = [];
      company.contactHistory.push({
        field: `Contact (${contact.name})`,
        oldValue: 'Previous Profile',
        newValue: `Updated details for ${contact.name}`,
        changedBy: `${req.user.name} (${req.user.role})`,
        changedAt: new Date(),
        changeType: 'UPDATE'
      });
      await company.save();
    }

    await logActivity({
      companyId,
      actionType: 'CONTACT_INFO_CHANGED',
      title: 'Contact Profile Updated',
      description: `${req.user.name} updated contact details for ${contact.name}.`,
      user: req.user,
      req,
      visibleToCustomer: true
    });

    contact.password = undefined;
    contact.adminSetPassword = undefined;

    res.status(200).json({
      success: true,
      message: 'Contact updated successfully.',
      contact
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to update contact: ' + error.message
    });
  }
};

// @desc    Delete an authorised contact
// @route   DELETE /api/companies/:companyId/contacts/:contactId
// @access  Private (customer_admin or vopro staff)
export const deleteAuthorizedContact = async (req, res) => {
  try {
    const companyId = req.targetCompanyId || req.params.companyId;
    const { contactId } = req.params;

    const contact = await User.findOne({ _id: contactId, company: companyId });
    if (!contact) {
      return res.status(404).json({ success: false, message: 'Contact not found.' });
    }

    if (contact.isPrimaryContact) {
      return res.status(400).json({ success: false, message: 'Primary contact cannot be deleted.' });
    }

    await User.findByIdAndDelete(contactId);

    const company = await Company.findById(companyId);
    if (company) {
      if (!Array.isArray(company.contactHistory)) company.contactHistory = [];
      company.contactHistory.push({
        field: 'Authorized Contact',
        oldValue: `${contact.name} (${contact.email})`,
        newValue: '(Removed)',
        changedBy: `${req.user.name} (${req.user.role})`,
        changedAt: new Date(),
        changeType: 'DELETE'
      });
      await company.save();
    }

    await logActivity({
      companyId,
      actionType: 'USER_UPDATED',
      title: 'Authorized Contact Removed',
      description: `${req.user.name} removed contact ${contact.name} (${contact.email}).`,
      user: req.user,
      req,
      visibleToCustomer: true
    });

    res.status(200).json({ success: true, message: 'Contact removed successfully.' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to remove contact: ' + error.message });
  }
};
