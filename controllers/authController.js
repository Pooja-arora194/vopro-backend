import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import User from '../models/User.js';
import Company from '../models/Company.js';
import { logActivity } from '../utils/activityLogger.js';

// Helper to sign JWT token
const signToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET || 'vopro_default_secret_2026', {
    expiresIn: process.env.JWT_EXPIRE || '7d'
  });
};

// @desc    Login user (Customer or Admin)
// @route   POST /api/auth/login
// @access  Public
export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide both email address and password.'
      });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() })
      .select('+password')
      .populate('company');

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials. Please verify your email and password.'
      });
    }

    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials. Please verify your email and password.'
      });
    }

    if (user.status === 'Suspended') {
      return res.status(403).json({
        success: false,
        message: 'This account has been suspended. Please contact your VoPro Account Representative.'
      });
    }

    if (user.twoFactorEnabled) {
      const providedCode = (req.body.twoFactorCode || '').trim().toUpperCase();
      if (!providedCode) {
        return res.status(200).json({
          success: true,
          requires2FA: true,
          message: 'Two-factor authentication is enabled. Please enter your 2FA security code.'
        });
      }
      if (providedCode !== (user.twoFactorSecret || '').toUpperCase()) {
        return res.status(401).json({
          success: false,
          message: 'Invalid two-factor authentication code.'
        });
      }
    }

    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    // Generate JWT token
    const token = signToken(user._id);

    // If customer user, log activity
    if (user.company) {
      await logActivity({
        companyId: user.company._id || user.company,
        actionType: 'USER_LOGIN',
        title: 'Customer User Authenticated',
        description: `${user.name} logged in to the customer portal.`,
        user,
        req,
        visibleToCustomer: true
      });
    }

    // Strip password from response
    user.password = undefined;

    res.status(200).json({
      success: true,
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        jobTitle: user.jobTitle,
        company: user.company,
        twoFactorEnabled: user.twoFactorEnabled,
        isPrimaryContact: user.isPrimaryContact,
        isBillingContact: user.isBillingContact
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'Authentication service error occurred: ' + error.message
    });
  }
};

// @desc    Get current logged in user details
// @route   GET /api/auth/me
// @access  Private
export const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).populate('company');
    res.status(200).json({
      success: true,
      user
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve profile: ' + error.message
    });
  }
};

// @desc    Forgot Password - Request Reset Link
// @route   POST /api/auth/forgot-password
// @access  Public
export const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email: email ? email.toLowerCase().trim() : '' });

    if (!user) {
      // Return vague message for privacy
      return res.status(200).json({
        success: true,
        message: 'If an account exists with this email address, a password recovery link has been prepared.'
      });
    }

    // Generate reset token
    const resetToken = crypto.randomBytes(20).toString('hex');
    user.resetPasswordToken = crypto.createHash('sha256').update(resetToken).digest('hex');
    user.resetPasswordExpire = Date.now() + 60 * 60 * 1000; // 1 hour validity

    await user.save({ validateBeforeSave: false });

    const resetUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/reset-password/${resetToken}`;

    if (user.company) {
      await logActivity({
        companyId: user.company,
        actionType: 'PASSWORD_RESET_REQUESTED',
        title: 'Password Reset Initiated',
        description: `Password recovery token issued for user ${user.email}.`,
        user,
        req,
        visibleToCustomer: false
      });
    }

    res.status(200).json({
      success: true,
      message: 'A recovery link has been generated successfully.',
      demoResetUrl: resetUrl // Provided in response for easy demonstration
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Password reset service error: ' + error.message
    });
  }
};

// @desc    Reset Password with token
// @route   POST /api/auth/reset-password/:token
// @access  Public
export const resetPassword = async (req, res) => {
  try {
    const { token } = req.params;
    const { password } = req.body;

    if (!password || password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters in length.'
      });
    }

    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpire: { $gt: Date.now() }
    });

    if (!user) {
      return res.status(400).json({
        success: false,
        message: 'Password reset link is invalid or has expired.'
      });
    }

    user.password = password;
    user.resetPasswordToken = null;
    user.resetPasswordExpire = null;
    await user.save();

    res.status(200).json({
      success: true,
      message: 'Password updated successfully. You may now log in with your new password.'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to reset password: ' + error.message
    });
  }
};

// @desc    Toggle Two-Factor Authentication
// @route   PUT /api/auth/toggle-2fa
// @access  Private
export const toggle2FA = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    user.twoFactorEnabled = !user.twoFactorEnabled;

    if (user.twoFactorEnabled) {
      user.twoFactorSecret = 'VOPRO-' + crypto.randomBytes(4).toString('hex').toUpperCase();
    } else {
      user.twoFactorSecret = '';
    }

    await user.save({ validateBeforeSave: false });

    res.status(200).json({
      success: true,
      twoFactorEnabled: user.twoFactorEnabled,
      secret: user.twoFactorSecret,
      message: user.twoFactorEnabled
        ? 'Two-Factor Authentication has been enabled.'
        : 'Two-Factor Authentication has been disabled.'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to update 2FA configuration: ' + error.message
    });
  }
};

// @desc    Demo Quick Login (facilitates easy test switching between Admin and Customer roles)
// @route   POST /api/auth/demo-login
// @access  Public
export const demoLogin = async (req, res) => {
  try {
    const { roleType } = req.body; // 'admin', 'customer_apex', 'customer_nexus'
    let targetEmail = 'admin@vopro.co.uk';

    if (roleType === 'customer_apex') {
      targetEmail = 'john.davis@apexlogistics.co.uk';
    } else if (roleType === 'customer_nexus') {
      targetEmail = 'sarah.jenkins@nexushealth.co.uk';
    }

    const user = await User.findOne({ email: targetEmail }).populate('company');
    if (!user) {
      return res.status(404).json({
        success: false,
        message: `Demo user ${targetEmail} not found. Please run seed script.`
      });
    }

    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    const token = signToken(user._id);

    res.status(200).json({
      success: true,
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        jobTitle: user.jobTitle,
        company: user.company,
        twoFactorEnabled: user.twoFactorEnabled,
        isPrimaryContact: user.isPrimaryContact,
        isBillingContact: user.isBillingContact
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Demo login error: ' + error.message
    });
  }
};
