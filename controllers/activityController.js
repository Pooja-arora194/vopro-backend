import ActivityLog from '../models/ActivityLog.js';
import User from '../models/User.js';

// @desc    Get chronological activity history for a customer account or all accounts
// @route   GET /api/activities?companyId=xyz&actionType=INVOICE_ADDED&search=term
// @access  Private (Scoped to own company for customer; global/filterable for VoPro staff)
export const getActivityHistory = async (req, res) => {
  try {
    const isVoProStaff = req.user.role === 'admin' || req.user.role === 'super_admin';
    const companyId = req.targetCompanyId || req.query.companyId;

    if (!companyId && !isVoProStaff) {
      return res.status(400).json({ success: false, message: 'Company ID must be specified.' });
    }

    const query = {};

    if (companyId && companyId !== 'All') {
      query.company = companyId;
    } else if (!isVoProStaff) {
      query.company = req.user.company;
    }

    // Customers MUST only see their own activity (not admin/staff or other users' activity)
    if (!isVoProStaff) {
      query.visibleToCustomer = true;
      query['performedBy.userId'] = req.user._id;
    }

    if (req.query.actionType && req.query.actionType !== 'All') {
      query.actionType = req.query.actionType;
    }

    if (req.query.search) {
      query.$or = [
        { title: { $regex: req.query.search, $options: 'i' } },
        { description: { $regex: req.query.search, $options: 'i' } },
        { 'performedBy.name': { $regex: req.query.search, $options: 'i' } }
      ];
    }

    const activities = await ActivityLog.find(query)
      .populate('company', 'companyName accountNumber')
      .populate('performedBy.userId', 'name email role')
      .sort({ createdAt: -1 })
      .limit(200);

    const companyIds = [...new Set(activities.map(a => a.company?._id?.toString()).filter(Boolean))];
    const primaryUsers = await User.find({ company: { $in: companyIds } }).sort({ isPrimaryContact: -1, createdAt: 1 }).select('name company').lean();
    const primaryUserMap = {};
    primaryUsers.forEach(u => {
      if (!primaryUserMap[u.company.toString()]) primaryUserMap[u.company.toString()] = u.name;
    });

    const enrichedActivities = activities.map(a => {
      const obj = a.toObject();
      if (obj.company) {
        obj.company.primaryUserName = primaryUserMap[obj.company._id?.toString()] || obj.company.companyName;
      }
      return obj;
    });

    res.status(200).json({
      success: true,
      count: enrichedActivities.length,
      activities: enrichedActivities
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve activity history: ' + error.message
    });
  }
};
