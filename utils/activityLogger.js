import ActivityLog from '../models/ActivityLog.js';

/**
 * Log customer or administrative action for chronological account history
 */
export const logActivity = async ({
  companyId,
  actionType,
  title,
  description,
  user,
  req = null,
  metadata = {},
  visibleToCustomer = true
}) => {
  try {
    const ipAddress = req
      ? (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1')
      : '127.0.0.1';

    const actor = user ? {
      userId: user._id,
      name: user.name || 'System User',
      email: user.email || 'system@vopro.co.uk',
      role: user.role || 'system'
    } : {
      name: 'VoPro Automated Gateway',
      email: 'gateway@vopro.co.uk',
      role: 'system'
    };

    const entry = await ActivityLog.create({
      company: companyId,
      actionType,
      title,
      description,
      performedBy: actor,
      ipAddress,
      metadata,
      visibleToCustomer
    });

    return entry;
  } catch (error) {
    console.error(`[ActivityLogger Error] Failed to write audit log: ${error.message}`);
    return null;
  }
};
