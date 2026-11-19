import jwt from 'jsonwebtoken';
import User from '../models/User.js';

// Protect routes - verify JWT token
export const protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Access denied. No authentication token provided.'
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'vopro_default_secret_2026');
    const user = await User.findById(decoded.id).populate('company');

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'The user belonging to this token no longer exists.'
      });
    }

    if (user.status === 'Suspended') {
      return res.status(403).json({
        success: false,
        message: 'Account suspended. Please contact VoPro Customer Support.'
      });
    }

    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired token. Please log in again.'
    });
  }
};

// Grant access to specific roles
export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: User role '${req.user ? req.user.role : 'anonymous'}' is not authorized to access this resource.`
      });
    }
    next();
  };
};

// Enforce strict multi-tenant customer isolation
// Customer accounts can ONLY access resources belonging to their own company
export const enforceCompanyAccess = (req, res, next) => {
  const isVoProStaff = req.user.role === 'admin' || req.user.role === 'super_admin';
  if (isVoProStaff) {
    return next(); // VoPro staff can manage all customer companies
  }

  const userCompanyId = req.user.company ? (req.user.company._id || req.user.company).toString() : null;
  const requestedCompanyId = req.params.companyId || req.query.companyId || (req.body && req.body.companyId);

  if (!userCompanyId) {
    return res.status(403).json({
      success: false,
      message: 'Customer user is not assigned to any customer account.'
    });
  }

  // If a specific company is requested, verify match
  if (requestedCompanyId && requestedCompanyId !== userCompanyId) {
    return res.status(403).json({
      success: false,
      message: 'Security Violation: You are not authorized to view or access data for another company.'
    });
  }

  // Force company scope to current user's company
  req.targetCompanyId = userCompanyId;
  next();
};

// Strict check: strictly forbid customer roles from accessing internal-only endpoints
export const requireVoProStaff = (req, res, next) => {
  if (!req.user || (req.user.role !== 'admin' && req.user.role !== 'super_admin')) {
    return res.status(403).json({
      success: false,
      message: 'Access Restricted: This area contains internal VoPro proprietary account information and is strictly inaccessible to customer accounts.'
    });
  }
  next();
};
