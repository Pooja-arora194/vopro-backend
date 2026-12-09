import Invoice from '../models/Invoice.js';
import Company from '../models/Company.js';
import User from '../models/User.js';
import { logActivity } from '../utils/activityLogger.js';

// @desc    Get invoices for a customer company or all companies (VoPro staff)
// @route   GET /api/invoices?companyId=xyz&status=Due
// @access  Private
export const getInvoices = async (req, res) => {
  try {
    const isVoProStaff = req.user.role === 'admin' || req.user.role === 'super_admin';
    const companyId = req.targetCompanyId || req.query.companyId;

    const query = {};
    if (companyId && companyId !== 'All') {
      query.company = companyId;
    } else if (!isVoProStaff) {
      query.company = req.user.company;
    }

    if (req.query.status && req.query.status !== 'All') {
      query.status = req.query.status;
    }

    if (req.query.search) {
      query.invoiceNumber = { $regex: req.query.search, $options: 'i' };
    }

    const invoices = await Invoice.find(query)
      .populate('company', 'companyName accountNumber billingContact phone email address')
      .populate('createdBy', 'name email role')
      .sort({ invoiceDate: -1, createdAt: -1 });

    // Attach primaryUserName for companies
    const companyIds = [...new Set(invoices.map(inv => inv.company?._id).filter(Boolean))];
    const primaryUsers = await User.find({
      company: { $in: companyIds }
    }).sort({ isPrimaryContact: -1, createdAt: 1 }).select('company name isPrimaryContact').lean();
    const primaryUserMap = {};
    primaryUsers.forEach(u => {
      if (!primaryUserMap[u.company.toString()]) primaryUserMap[u.company.toString()] = u.name;
    });

    const enrichedInvoices = invoices.map(inv => {
      const obj = inv.toObject();
      if (obj.company) {
        obj.company.primaryUserName = primaryUserMap[obj.company._id.toString()] || obj.company.billingContact?.name || obj.company.companyName || '';
      }
      return obj;
    });

    // Calculate invoice summary metrics
    const summary = {
      totalInvoiced: 0,
      totalPaid: 0,
      totalDue: 0,
      totalOverdue: 0,
      countDue: 0,
      countOverdue: 0,
      countPaid: 0,
      countTotal: invoices.length
    };

    invoices.forEach(inv => {
      summary.totalInvoiced += inv.amount || 0;
      if (inv.status === 'Paid') {
        summary.totalPaid += inv.amount || 0;
        summary.countPaid += 1;
      } else if (inv.status === 'Due') {
        summary.totalDue += inv.amount || 0;
        summary.countDue += 1;
      } else if (inv.status === 'Overdue') {
        summary.totalOverdue += inv.amount || 0;
        summary.countOverdue += 1;
      }
    });

    res.status(200).json({
      success: true,
      count: enrichedInvoices.length,
      summary,
      invoices: enrichedInvoices
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to fetch invoices: ' + error.message
    });
  }
};

// @desc    Get invoice detail
// @route   GET /api/invoices/:id
// @access  Private
export const getInvoiceById = async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id)
      .populate('company', 'companyName accountNumber billingContact phone email address')
      .populate('createdBy', 'name email role');

    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }

    const isVoProStaff = req.user.role === 'admin' || req.user.role === 'super_admin';
    const userCompanyId = req.user.company ? (req.user.company._id || req.user.company).toString() : null;

    if (!isVoProStaff && invoice.company && invoice.company._id.toString() !== userCompanyId) {
      return res.status(403).json({ success: false, message: 'Unauthorized access to invoice.' });
    }

    // Attach primaryUserName
    const invoiceObj = invoice.toObject();
    if (invoiceObj.company) {
      const primaryUser = await User.findOne({
        company: invoiceObj.company._id,
        isPrimaryContact: true
      }).select('name').lean() || await User.findOne({
        company: invoiceObj.company._id
      }).sort({ isPrimaryContact: -1, createdAt: 1 }).select('name').lean();
      invoiceObj.company.primaryUserName = primaryUser?.name || invoiceObj.company.billingContact?.name || invoiceObj.company.companyName || '';
    }

    res.status(200).json({
      success: true,
      invoice: invoiceObj
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve invoice details: ' + error.message
    });
  }
};

// @desc    Create new invoice (VoPro Admin only)
// @route   POST /api/invoices
// @access  Private (VoPro Admin only)
export const createInvoice = async (req, res) => {
  try {
    const {
      companyId,
      invoiceNumber,
      invoiceDate,
      dueDate,
      items,
      notes,
      currency,
      status,
      paymentMethod,
      paidAt
    } = req.body;

    if (!companyId || !dueDate || !items || !items.length) {
      return res.status(400).json({
        success: false,
        message: 'Customer company, due date, and at least one line item are required.'
      });
    }

    // Calculate subtotal, 20% standard VAT, total
    let subtotal = 0;
    const formattedItems = items.map(item => {
      const qty = Number(item.quantity) || 1;
      const unit = Number(item.unitPrice) || 0;
      const total = Math.round(qty * unit * 100) / 100;
      subtotal += total;
      return {
        description: item.description || 'Professional Telecom Services',
        quantity: qty,
        unitPrice: unit,
        total
      };
    });

    const tax = Math.round(subtotal * 0.20 * 100) / 100;
    const totalAmount = Math.round((subtotal + tax) * 100) / 100;

    const generatedInvNumber = (
      invoiceNumber?.trim() ||
      `INV-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`
    ).toUpperCase();

    const existingInvoice = await Invoice.findOne({ invoiceNumber: generatedInvNumber });
    if (existingInvoice) {
      return res.status(409).json({
        success: false,
        message: `Invoice number "${generatedInvNumber}" already exists. Please use a different invoice number.`
      });
    }

    const invStatus = status || 'Due';

    const invoice = await Invoice.create({
      invoiceNumber: generatedInvNumber,
      company: companyId,
      invoiceDate: invoiceDate || new Date(),
      dueDate,
      amount: totalAmount,
      subtotal,
      tax,
      currency: currency || 'GBP',
      status: invStatus,
      paidAt: invStatus === 'Paid' ? (paidAt || new Date()) : null,
      paymentMethod: paymentMethod || 'BACS / Direct Debit',
      items: formattedItems,
      notes: notes || 'Thank you for choosing VoPro Telecommunications. Payment due within 30 days.',
      createdBy: req.user._id
    });

    // Log account activity
    await logActivity({
      companyId,
      actionType: 'INVOICE_ADDED',
      title: `Invoice Generated: ${invoice.invoiceNumber}`,
      description: `VoPro finance team generated invoice ${invoice.invoiceNumber} for £${invoice.amount.toFixed(2)} due on ${new Date(invoice.dueDate).toLocaleDateString()}.`,
      user: req.user,
      req,
      metadata: { invoiceId: invoice._id, amount: invoice.amount },
      visibleToCustomer: true
    });

    const populatedInvoice = await Invoice.findById(invoice._id)
      .populate('company', 'companyName accountNumber billingContact phone email address')
      .populate('createdBy', 'name email role');

    res.status(201).json({
      success: true,
      message: 'Invoice created successfully.',
      invoice: populatedInvoice
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'An invoice with this invoice number already exists. Please use a different invoice number.'
      });
    }
    res.status(500).json({
      success: false,
      message: 'Failed to create invoice: ' + error.message
    });
  }
};

// @desc    Update invoice information (VoPro Admin only)
// @route   PUT /api/invoices/:id
// @access  Private (VoPro Admin only)
export const updateInvoice = async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found.' });
    }

    const {
      companyId,
      invoiceNumber,
      invoiceDate,
      dueDate,
      items,
      notes,
      currency,
      status,
      paymentMethod,
      paidAt
    } = req.body;

    if (companyId) invoice.company = companyId;
    if (invoiceNumber) {
      const normalizedNumber = invoiceNumber.trim().toUpperCase();
      const existingInvoice = await Invoice.findOne({
        invoiceNumber: normalizedNumber,
        _id: { $ne: invoice._id }
      });
      if (existingInvoice) {
        return res.status(409).json({
          success: false,
          message: `Invoice number "${normalizedNumber}" already exists. Please use a different invoice number.`
        });
      }
      invoice.invoiceNumber = normalizedNumber;
    }
    if (invoiceDate) invoice.invoiceDate = invoiceDate;
    if (dueDate) invoice.dueDate = dueDate;
    if (notes !== undefined) invoice.notes = notes;
    if (currency) invoice.currency = currency;
    if (paymentMethod) invoice.paymentMethod = paymentMethod;

    if (status) {
      const oldStatus = invoice.status;
      invoice.status = status;
      if (status === 'Paid') {
        invoice.paidAt = paidAt || invoice.paidAt || new Date();
      } else {
        invoice.paidAt = null;
      }
    }

    if (items && Array.isArray(items) && items.length > 0) {
      let subtotal = 0;
      const formattedItems = items.map(item => {
        const qty = Number(item.quantity) || 1;
        const unit = Number(item.unitPrice) || 0;
        const total = Math.round(qty * unit * 100) / 100;
        subtotal += total;
        return {
          description: item.description || 'Item description',
          quantity: qty,
          unitPrice: unit,
          total
        };
      });

      const tax = Math.round(subtotal * 0.20 * 100) / 100;
      const totalAmount = Math.round((subtotal + tax) * 100) / 100;

      invoice.items = formattedItems;
      invoice.subtotal = subtotal;
      invoice.tax = tax;
      invoice.amount = totalAmount;
    }

    await invoice.save();

    await logActivity({
      companyId: invoice.company,
      actionType: 'INVOICE_UPDATED',
      title: `Invoice Updated: ${invoice.invoiceNumber}`,
      description: `Invoice ${invoice.invoiceNumber} details updated by ${req.user.name}.`,
      user: req.user,
      req,
      metadata: { invoiceId: invoice._id, amount: invoice.amount, status: invoice.status },
      visibleToCustomer: true
    });

    const populatedInvoice = await Invoice.findById(invoice._id)
      .populate('company', 'companyName accountNumber billingContact phone email address')
      .populate('createdBy', 'name email role');

    res.status(200).json({
      success: true,
      message: 'Invoice updated successfully.',
      invoice: populatedInvoice
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'An invoice with this invoice number already exists. Please use a different invoice number.'
      });
    }
    res.status(500).json({
      success: false,
      message: 'Failed to update invoice: ' + error.message
    });
  }
};

// @desc    Update invoice status (e.g. Paid, Due, Overdue, Cancelled)
// @route   PATCH /api/invoices/:id/status
// @access  Private (VoPro Admin only)
export const updateInvoiceStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const validStatuses = ['Paid', 'Due', 'Overdue', 'Cancelled'];

    if (!validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status value.' });
    }

    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found.' });
    }

    const oldStatus = invoice.status;
    invoice.status = status;
    if (status === 'Paid') {
      invoice.paidAt = new Date();
    } else {
      invoice.paidAt = null;
    }

    await invoice.save();

    await logActivity({
      companyId: invoice.company,
      actionType: 'INVOICE_STATUS_UPDATED',
      title: `Invoice Status Updated: ${invoice.invoiceNumber}`,
      description: `Invoice ${invoice.invoiceNumber} status changed from '${oldStatus}' to '${status}' by ${req.user.name}.`,
      user: req.user,
      req,
      metadata: { invoiceId: invoice._id, oldStatus, newStatus: status },
      visibleToCustomer: true
    });

    res.status(200).json({
      success: true,
      message: `Invoice status updated to ${status}.`,
      invoice
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to update invoice status: ' + error.message
    });
  }
};

// @desc    Delete invoice (VoPro Admin only)
// @route   DELETE /api/invoices/:id
// @access  Private (VoPro Admin only)
export const deleteInvoice = async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found.' });
    }

    const invoiceNum = invoice.invoiceNumber;
    const companyId = invoice.company;

    await Invoice.findByIdAndDelete(req.params.id);

    await logActivity({
      companyId,
      actionType: 'INVOICE_DELETED',
      title: `Invoice Deleted: ${invoiceNum}`,
      description: `Invoice ${invoiceNum} was permanently removed by ${req.user.name}.`,
      user: req.user,
      req,
      metadata: { invoiceNumber: invoiceNum },
      visibleToCustomer: false
    });

    res.status(200).json({
      success: true,
      message: `Invoice ${invoiceNum} has been permanently deleted.`
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to delete invoice: ' + error.message
    });
  }
};
